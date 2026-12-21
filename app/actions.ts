'use server'

import { prisma } from '@/lib/prisma'
import { ATURAN_KOPERASI } from '@/lib/kalkulator'

// ======================================================
// HELPER INTERNAL: HITUNG ULANG SALDO & STATUS PINJAMAN
// ======================================================
async function sinkronStatusPinjamanAnggota(anggotaId: string) {
  const masihAktif = await prisma.pinjaman.count({
    where: { anggotaId, status: 'Aktif' },
  })
  await prisma.anggota.update({
    where: { id: anggotaId },
    data: { statusPinjaman: masihAktif > 0 ? 'Aktif' : 'Tidak Ada' },
    select: { id: true },
  })
}

async function hitungUlangSaldoSimpanan(anggotaId: string) {
  const semuaMutasi = await prisma.bukuTabungan.findMany({
    where: { anggotaId },
    orderBy: [{ tgl: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      sandi: true,
      keterangan: true,
      debet: true,
      kredit: true,
      saldo: true,
    },
  })

  let totalPokok = 0
  let totalWajib = 0
  let totalSukarela = 0
  const ops: any[] = []

  for (const row of semuaMutasi) {
    if (row.sandi === 'ANGSURAN') {
      const saldoBerjalan = totalPokok + totalWajib + totalSukarela
      if (row.saldo !== saldoBerjalan) {
        ops.push(
          prisma.bukuTabungan.update({
            where: { id: row.id },
            data: { saldo: saldoBerjalan },
            select: { id: true },
          })
        )
      }
      continue
    }

    const match = row.keterangan?.match(
      /\(Pokok:(\d+)\|Wajib:(\d+)\|Sukarela:(\d+)\|Lain:(\d+)\)/
    )
    let cP = 0
    let cW = 0
    let cS = 0

    if (match) {
      cP = Number(match[1])
      cW = Number(match[2])
      cS = Number(match[3]) + Number(match[4])
    } else if (row.sandi === 'AWAL' || row.keterangan?.includes('Setoran Awal')) {
      cP = ATURAN_KOPERASI.SIMPANAN_POKOK
      cW = ATURAN_KOPERASI.SIMPANAN_WAJIB_BULANAN
      cS = Math.max(0, row.kredit - (cP + cW))
    } else if (
      row.sandi === 'WAJIB' ||
      (row.keterangan?.includes('Wajib') && !row.keterangan?.includes('2%'))
    ) {
      cW = row.kredit || row.debet
    } else {
      cS = row.kredit > 0 ? row.kredit : row.debet
    }

    if (row.debet > 0) {
      totalPokok -= cP
      totalWajib -= cW
      totalSukarela -= cS
    } else {
      totalPokok += cP
      totalWajib += cW
      totalSukarela += cS
    }

    const saldoBerjalan = totalPokok + totalWajib + totalSukarela
    if (row.saldo !== saldoBerjalan) {
      ops.push(
        prisma.bukuTabungan.update({
          where: { id: row.id },
          data: { saldo: saldoBerjalan },
          select: { id: true },
        })
      )
    }
  }

  ops.push(
    prisma.anggota.update({
      where: { id: anggotaId },
      data: {
        simpananPokok: totalPokok,
        simpananWajib: totalWajib,
        simpananSukarela: totalSukarela,
      },
      select: { id: true },
    })
  )

  await prisma.$transaction(ops)
}

async function hitungUlangPinjaman(pinjamanId: string) {
  const pinjaman = await prisma.pinjaman.findUnique({
    where: { id: pinjamanId },
    select: {
      id: true,
      anggotaId: true,
      jumlahPinjaman: true,
      riwayatAngsuran: {
        orderBy: [{ tglBayar: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          bayarPokok: true,
          bayarJasa: true,
          sisaPokok: true,
        },
      },
    },
  })
  if (!pinjaman) return

  let sisaPokokBerjalan = pinjaman.jumlahPinjaman
  let totalJasa = 0
  const ops: any[] = []

  for (const ang of pinjaman.riwayatAngsuran) {
    sisaPokokBerjalan = Math.max(0, sisaPokokBerjalan - ang.bayarPokok)
    totalJasa += ang.bayarJasa
    if (ang.sisaPokok !== sisaPokokBerjalan) {
      ops.push(
        prisma.pembayaranAngsuran.update({
          where: { id: ang.id },
          data: { sisaPokok: sisaPokokBerjalan },
          select: { id: true },
        })
      )
    }
  }

  const statusBaru = sisaPokokBerjalan === 0 ? 'Lunas' : 'Aktif'
  ops.push(
    prisma.pinjaman.update({
      where: { id: pinjamanId },
      data: {
        sisaPinjaman: sisaPokokBerjalan,
        jasaTerbayar: totalJasa,
        status: statusBaru,
      },
      select: { id: true },
    })
  )

  await prisma.$transaction(ops)
  await sinkronStatusPinjamanAnggota(pinjaman.anggotaId)
}

// ======================================================
// 1. ANGGOTA (1 ROUND-TRIP CEPAT TANPA CEK BERULANG)
// ======================================================
export async function tambahAnggota(formData: FormData) {
  const noAnggota = (formData.get('noAnggota') as string)?.trim()
  const namaLengkap = (formData.get('namaLengkap') as string)?.trim()
  const noKtp = (formData.get('noKtp') as string)?.trim()
  const alamat = (formData.get('alamat') as string)?.trim()
  const resort = (formData.get('resort') as string)?.trim()
  const sukarelaAwal = Number(formData.get('simpananSukarela') || 0)

  const saldoAwal =
    ATURAN_KOPERASI.SIMPANAN_POKOK +
    ATURAN_KOPERASI.SIMPANAN_WAJIB_BULANAN +
    sukarelaAwal

  try {
    await prisma.anggota.create({
      data: {
        noAnggota,
        namaLengkap,
        noKtp,
        alamat,
        resort,
        statusAnggota: 'Aktif',
        simpananPokok: ATURAN_KOPERASI.SIMPANAN_POKOK,
        simpananWajib: ATURAN_KOPERASI.SIMPANAN_WAJIB_BULANAN,
        simpananSukarela: sukarelaAwal,
        bukuTabungan: {
          create: {
            sandi: 'AWAL',
            debet: 0,
            kredit: saldoAwal,
            saldo: saldoAwal,
            keterangan: `Setoran Awal Anggota (Pokok:${ATURAN_KOPERASI.SIMPANAN_POKOK}|Wajib:${ATURAN_KOPERASI.SIMPANAN_WAJIB_BULANAN}|Sukarela:${sukarelaAwal}|Lain:0)`,
          },
        },
      },
      select: { id: true },
    })

    return { success: true }
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const target = Array.isArray(err?.meta?.target)
        ? err.meta.target.join(',')
        : String(err?.meta?.target || '')
      if (target.includes('noKtp')) {
        return { error: `GAGAL! NIK KTP "${noKtp}" sudah terdaftar di sistem.` }
      }
      return {
        error: `GAGAL! Nomor Anggota "${noAnggota}" sudah terdaftar di "${resort}". Silakan gunakan nomor urut lain untuk resort ini.`,
      }
    }
    return { error: 'Gagal mendaftarkan anggota: ' + (err?.message || 'Error sistem') }
  }
}

export async function ubahStatusAnggota(formData: FormData) {
  const anggotaId = formData.get('anggotaId') as string
  const statusBaru = formData.get('statusBaru') as string

  await prisma.anggota.update({
    where: { id: anggotaId },
    data: { statusAnggota: statusBaru },
    select: { id: true },
  })

  return { success: true }
}

export async function hapusAnggotaPermanen(formData: FormData) {
  const anggotaId = formData.get('anggotaId') as string
  await prisma.anggota.delete({
    where: { id: anggotaId },
    select: { id: true },
  })
  return { success: true }
}

export async function editAnggotaLengkap(formData: FormData) {
  const id = formData.get('anggotaId') as string
  const noAnggota = (formData.get('noAnggota') as string)?.trim()
  const namaLengkap = (formData.get('namaLengkap') as string)?.trim()
  const noKtp = (formData.get('noKtp') as string)?.trim()
  const alamat = (formData.get('alamat') as string)?.trim()
  const resort = (formData.get('resort') as string)?.trim()

  try {
    await prisma.anggota.update({
      where: { id },
      data: { noAnggota, namaLengkap, noKtp, alamat, resort },
      select: { id: true },
    })
    return { success: true }
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const target = Array.isArray(err?.meta?.target)
        ? err.meta.target.join(',')
        : String(err?.meta?.target || '')
      if (target.includes('noKtp')) {
        return { error: `KTP "${noKtp}" sudah dipakai orang lain.` }
      }
      return {
        error: `Nomor Anggota "${noAnggota}" sudah dipakai orang lain di "${resort}".`,
      }
    }
    return { error: 'Gagal merubah data: ' + err.message }
  }
}

// ======================================================
// 2. SIMPANAN & JASA SUKARELA 0,5%
// ======================================================
export async function transaksiSimpanan(formData: FormData) {
  const anggotaId = formData.get('anggotaId') as string
  const jenis = formData.get('jenis') as
    | 'WAJIB'
    | 'SUKARELA_SETOR'
    | 'SUKARELA_TARIK'
    | 'LAIN_LAIN'
  const nominal = Number(formData.get('nominal'))
  const catatanTambahan = (formData.get('catatan') as string) || ''
  const tglInput = formData.get('tglTransaksi') as string
  const tglTransaksi = tglInput ? new Date(tglInput) : new Date()

  const anggota = await prisma.anggota.findUnique({
    where: { id: anggotaId },
    select: {
      id: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
    },
  })
  if (!anggota) throw new Error('Anggota tidak ditemukan')

  const totalSaldoSaatIni =
    anggota.simpananPokok + anggota.simpananWajib + anggota.simpananSukarela

  if (jenis === 'WAJIB') {
    const saldoBaru = totalSaldoSaatIni + nominal
    await prisma.$transaction([
      prisma.anggota.update({
        where: { id: anggotaId },
        data: { simpananWajib: { increment: nominal } },
        select: { id: true },
      }),
      prisma.bukuTabungan.create({
        data: {
          anggotaId,
          tgl: tglTransaksi,
          sandi: 'WAJIB',
          debet: 0,
          kredit: nominal,
          saldo: saldoBaru,
          keterangan: `Setoran Simpanan Wajib ${catatanTambahan} (Pokok:0|Wajib:${nominal}|Sukarela:0|Lain:0)`.trim(),
        },
        select: { id: true },
      }),
    ])
  } else if (jenis === 'SUKARELA_SETOR') {
    const saldoBaru = totalSaldoSaatIni + nominal
    await prisma.$transaction([
      prisma.anggota.update({
        where: { id: anggotaId },
        data: { simpananSukarela: { increment: nominal } },
        select: { id: true },
      }),
      prisma.bukuTabungan.create({
        data: {
          anggotaId,
          tgl: tglTransaksi,
          sandi: 'SUKARELA_PLUS',
          debet: 0,
          kredit: nominal,
          saldo: saldoBaru,
          keterangan: `Setoran Simpanan Sukarela ${catatanTambahan} (Pokok:0|Wajib:0|Sukarela:${nominal}|Lain:0)`.trim(),
        },
        select: { id: true },
      }),
    ])
  } else if (jenis === 'LAIN_LAIN') {
    const saldoBaru = totalSaldoSaatIni + nominal
    await prisma.$transaction([
      prisma.anggota.update({
        where: { id: anggotaId },
        data: { simpananSukarela: { increment: nominal } },
        select: { id: true },
      }),
      prisma.bukuTabungan.create({
        data: {
          anggotaId,
          tgl: tglTransaksi,
          sandi: 'LAIN_PLUS',
          debet: 0,
          kredit: nominal,
          saldo: saldoBaru,
          keterangan: `Setoran Simpanan Lain-lain ${catatanTambahan} (Pokok:0|Wajib:0|Sukarela:0|Lain:${nominal})`.trim(),
        },
        select: { id: true },
      }),
    ])
  } else if (jenis === 'SUKARELA_TARIK') {
    if (anggota.simpananSukarela < nominal) {
      throw new Error('Saldo Simpanan Sukarela tidak mencukupi!')
    }
    const saldoBaru = totalSaldoSaatIni - nominal
    await prisma.$transaction([
      prisma.anggota.update({
        where: { id: anggotaId },
        data: { simpananSukarela: { decrement: nominal } },
        select: { id: true },
      }),
      prisma.bukuTabungan.create({
        data: {
          anggotaId,
          tgl: tglTransaksi,
          sandi: 'SUKARELA_MINUS',
          debet: nominal,
          kredit: 0,
          saldo: saldoBaru,
          keterangan: `Penarikan Simpanan Sukarela ${catatanTambahan} (Pokok:0|Wajib:0|Sukarela:${nominal}|Lain:0)`.trim(),
        },
        select: { id: true },
      }),
    ])
  }

  return { success: true }
}

export async function prosesBungaSukarelaBulanan() {
  const daftarAnggota = await prisma.anggota.findMany({
    where: { simpananSukarela: { gt: 0 }, statusAnggota: 'Aktif' },
    select: {
      id: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
    },
  })

  const BATCH_SIZE = 25
  for (let i = 0; i < daftarAnggota.length; i += BATCH_SIZE) {
    const chunk = daftarAnggota.slice(i, i + BATCH_SIZE)
    await Promise.all(
      chunk.map((agt) => {
        const bunga = Math.round(
          agt.simpananSukarela * ATURAN_KOPERASI.BUNGA_SUKARELA_BULANAN
        )
        if (bunga <= 0) return Promise.resolve()

        const saldoLama =
          agt.simpananPokok + agt.simpananWajib + agt.simpananSukarela
        const saldoBaru = saldoLama + bunga

        return prisma.$transaction([
          prisma.anggota.update({
            where: { id: agt.id },
            data: { simpananSukarela: { increment: bunga } },
            select: { id: true },
          }),
          prisma.bukuTabungan.create({
            data: {
              anggotaId: agt.id,
              sandi: 'JASA_05',
              debet: 0,
              kredit: bunga,
              saldo: saldoBaru,
              keterangan: `Jasa Simpanan 0,5% (Pokok:0|Wajib:0|Sukarela:${bunga}|Lain:0)`,
            },
            select: { id: true },
          }),
        ])
      })
    )
  }

  return { success: true }
}

export async function tambahJasaSatuAnggota(formData: FormData) {
  const anggotaId = formData.get('anggotaId') as string
  const anggota = await prisma.anggota.findUnique({
    where: { id: anggotaId },
    select: {
      id: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
    },
  })

  if (!anggota || anggota.simpananSukarela <= 0) return

  const bunga = Math.round(
    anggota.simpananSukarela * ATURAN_KOPERASI.BUNGA_SUKARELA_BULANAN
  )
  if (bunga <= 0) return

  const saldoLama =
    anggota.simpananPokok + anggota.simpananWajib + anggota.simpananSukarela
  const saldoBaru = saldoLama + bunga

  await prisma.$transaction([
    prisma.anggota.update({
      where: { id: anggota.id },
      data: { simpananSukarela: { increment: bunga } },
      select: { id: true },
    }),
    prisma.bukuTabungan.create({
      data: {
        anggotaId: anggota.id,
        sandi: 'JASA_05',
        debet: 0,
        kredit: bunga,
        saldo: saldoBaru,
        keterangan: `Jasa Simpanan 0,5% (Manual) (Pokok:0|Wajib:0|Sukarela:${bunga}|Lain:0)`,
      },
      select: { id: true },
    }),
  ])

  return { success: true }
}

export async function hapusJasaSatuAnggota(formData: FormData) {
  const anggotaId = formData.get('anggotaId') as string

  const transaksiJasaTerakhir = await prisma.bukuTabungan.findFirst({
    where: { anggotaId, sandi: 'JASA_05' },
    orderBy: { tgl: 'desc' },
    select: { id: true },
  })
  if (!transaksiJasaTerakhir) return

  await prisma.bukuTabungan.delete({
    where: { id: transaksiJasaTerakhir.id },
    select: { id: true },
  })

  await hitungUlangSaldoSimpanan(anggotaId)
  return { success: true }
}

export async function hapusRiwayatSimpanan(formData: FormData) {
  const bukuTabunganId = formData.get('bukuTabunganId') as string
  const anggotaId = formData.get('anggotaId') as string

  const mutasiYgDihapus = await prisma.bukuTabungan.findUnique({
    where: { id: bukuTabunganId },
    select: { id: true },
  })
  if (!mutasiYgDihapus) return

  await prisma.bukuTabungan.delete({
    where: { id: bukuTabunganId },
    select: { id: true },
  })

  await hitungUlangSaldoSimpanan(anggotaId)
  return { success: true }
}

export async function editMutasiTabungan(formData: FormData) {
  const mutasiId = formData.get('mutasiId') as string
  const anggotaId = formData.get('anggotaId') as string
  const tglBaru = new Date(formData.get('tglBaru') as string)
  const uraianBaru = (formData.get('uraianBaru') as string)?.trim() || ''
  const kreditBaru = Number(formData.get('kreditBaru') || 0)
  const debetBaru = Number(formData.get('debetBaru') || 0)

  const lama = await prisma.bukuTabungan.findUnique({
    where: { id: mutasiId },
    select: { sandi: true },
  })

  const nominalAktif = kreditBaru > 0 ? kreditBaru : debetBaru
  let ketFinal = uraianBaru
  if (!uraianBaru.includes('(Pokok:')) {
    if (lama?.sandi === 'AWAL') {
      const p = ATURAN_KOPERASI.SIMPANAN_POKOK
      const w = ATURAN_KOPERASI.SIMPANAN_WAJIB_BULANAN
      const s = Math.max(0, kreditBaru - (p + w))
      ketFinal = `${uraianBaru} (Pokok:${p}|Wajib:${w}|Sukarela:${s}|Lain:0)`
    } else if (lama?.sandi === 'WAJIB') {
      ketFinal = `${uraianBaru} (Pokok:0|Wajib:${nominalAktif}|Sukarela:0|Lain:0)`
    } else if (lama?.sandi === 'LAIN_PLUS') {
      ketFinal = `${uraianBaru} (Pokok:0|Wajib:0|Sukarela:0|Lain:${nominalAktif})`
    } else {
      ketFinal = `${uraianBaru} (Pokok:0|Wajib:0|Sukarela:${nominalAktif}|Lain:0)`
    }
  }

  await prisma.bukuTabungan.update({
    where: { id: mutasiId },
    data: {
      tgl: tglBaru,
      keterangan: ketFinal,
      kredit: kreditBaru,
      debet: debetBaru,
    },
    select: { id: true },
  })

  await hitungUlangSaldoSimpanan(anggotaId)
  return { success: true }
}

// ======================================================
// 3. PINJAMAN & ANGSURAN (CEPAT + PENA MERAH + JASA LUNAS)
// ======================================================
export async function ajukanPinjaman(formData: FormData) {
  try {
    const anggotaId = formData.get('anggotaId') as string
    const jumlahPinjaman = Number(formData.get('jumlahPinjaman'))
    const paketTenor = formData.get('paketTenor') as string
    const [tenorStr, bungaStr] = paketTenor.split('-')
    const tenorBulan = Number(tenorStr)
    const bungaPersen = Number(bungaStr)

    const tglPencairanInput = formData.get('tglPencairan') as string
    const tglPencairan = tglPencairanInput ? new Date(tglPencairanInput) : new Date()

    if (!anggotaId) {
      return { error: 'Gagal: Silakan pilih anggota terlebih dahulu.' }
    }

    await prisma.$transaction([
      prisma.pinjaman.create({
        data: {
          anggotaId,
          jumlahPinjaman,
          tenorBulan,
          bungaPersen,
          setoranSimpanan2Persen: 0,
          sisaPinjaman: jumlahPinjaman,
          jasaTerbayar: 0,
          tglPencairan,
          status: 'Aktif',
        },
        select: { id: true },
      }),
      prisma.anggota.update({
        where: { id: anggotaId },
        data: { statusPinjaman: 'Aktif' },
        select: { id: true },
      }),
    ])

    return { success: true }
  } catch (err: any) {
    console.error(err)
    return { error: 'Terjadi kesalahan sistem saat menyimpan pinjaman: ' + err.message }
  }
}

export async function bayarAngsuran(formData: FormData) {
  const pinjamanId = formData.get('pinjamanId') as string
  const isDanaTalangan = formData.get('isDanaTalangan') === 'true'
  // Dana talangan HANYA boleh masuk ke Jasa, Pokok dikunci 0
  const bayarPokok = isDanaTalangan ? 0 : Number(formData.get('bayarPokok') || 0)
  const bayarJasa = Number(formData.get('bayarJasa') || 0)
  const tglBayarInput = formData.get('tglBayar') as string
  const tglBayar = tglBayarInput ? new Date(tglBayarInput) : new Date()

  if (isDanaTalangan && bayarJasa <= 0) {
    return {
      error: 'Dana talangan khusus untuk jasa. Nominal jasa harus lebih dari Rp 0.',
    }
  }

  const pinjaman = await prisma.pinjaman.findUnique({
    where: { id: pinjamanId },
    select: {
      id: true,
      jumlahPinjaman: true,
      tenorBulan: true,
      bungaPersen: true,
      sisaPinjaman: true,
      jasaTerbayar: true,
      anggota: {
        select: {
          id: true,
          simpananPokok: true,
          simpananWajib: true,
          simpananSukarela: true,
        },
      },
    },
  })
  if (!pinjaman) return { error: 'Data pinjaman tidak ditemukan.' }

  const sisaPokokBaru = Math.max(0, pinjaman.sisaPinjaman - bayarPokok)
  const statusBaru = sisaPokokBaru === 0 ? 'Lunas' : 'Aktif'
  const totalDibayarKaliIni = bayarPokok + bayarJasa

  const targetTotalJasa =
    Math.round(pinjaman.jumlahPinjaman * (pinjaman.bungaPersen / 100)) *
    pinjaman.tenorBulan
  const jasaTerbayarBaru = pinjaman.jasaTerbayar + bayarJasa
  const jasaSudahLunas =
    statusBaru === 'Lunas' ||
    (targetTotalJasa > 0 && jasaTerbayarBaru >= targetTotalJasa)

  const agt = pinjaman.anggota
  const saldoTabunganTetap =
    agt.simpananPokok + agt.simpananWajib + agt.simpananSukarela

  const labelKeterangan = isDanaTalangan
    ? 'Dana Talangan Jasa (Pena Merah)'
    : statusBaru === 'Lunas'
    ? 'LUNAS (Bunga Putus - Jasa bulan sisa tidak dihitung)'
    : 'Angsuran Rutin'

  await prisma.$transaction([
    prisma.pinjaman.update({
      where: { id: pinjamanId },
      data: {
        sisaPinjaman: sisaPokokBaru,
        jasaTerbayar: { increment: bayarJasa },
        status: statusBaru,
      },
      select: { id: true },
    }),
    prisma.pembayaranAngsuran.create({
      data: {
        pinjamanId,
        tglBayar,
        bayarPokok,
        bayarJasa,
        sisaPokok: sisaPokokBaru,
        isDanaTalangan,
        talanganLunas: false,
        keterangan: labelKeterangan,
      },
      select: { id: true },
    }),
    prisma.bukuTabungan.create({
      data: {
        anggotaId: agt.id,
        tgl: tglBayar,
        sandi: 'ANGSURAN',
        debet: 0,
        kredit: 0,
        saldo: saldoTabunganTetap,
        keterangan: `Bayar Angsuran${isDanaTalangan ? ' [Talangan Jasa]' : ''} Rp${totalDibayarKaliIni.toLocaleString('id-ID')} (Pokok: Rp${bayarPokok.toLocaleString('id-ID')}, Jasa: Rp${bayarJasa.toLocaleString('id-ID')}) | Sisa Pokok: Rp${sisaPokokBaru.toLocaleString('id-ID')}`,
      },
      select: { id: true },
    }),
  ])

  // Hanya sinkron ulang status anggota jika pinjaman barusan lunas (hemat 2 round-trip)
  if (statusBaru === 'Lunas') {
    await sinkronStatusPinjamanAnggota(agt.id)
  }

  return { success: true, jasaSudahLunas, statusBaru }
}

export async function hapusRiwayatPinjaman(formData: FormData) {
  try {
    const pinjamanId = formData.get('pinjamanId') as string
    const pinjaman = await prisma.pinjaman.findUnique({
      where: { id: pinjamanId },
      select: { id: true, anggotaId: true },
    })

    if (pinjaman) {
      await prisma.pinjaman.delete({
        where: { id: pinjamanId },
        select: { id: true },
      })
      await sinkronStatusPinjamanAnggota(pinjaman.anggotaId)
    }

    return { success: true }
  } catch (error: any) {
    console.error('Gagal menghapus pinjaman:', error)
    return { error: 'Gagal menghapus pinjaman: ' + error.message }
  }
}

export async function hapusRiwayatAngsuran(formData: FormData) {
  const angsuranId = formData.get('angsuranId') as string
  const pinjamanId = formData.get('pinjamanId') as string

  const angsuran = await prisma.pembayaranAngsuran.findUnique({
    where: { id: angsuranId },
    select: { id: true },
  })
  if (!angsuran) return

  await prisma.pembayaranAngsuran.delete({
    where: { id: angsuranId },
    select: { id: true },
  })
  await hitungUlangPinjaman(pinjamanId)
  return { success: true }
}

export async function editPinjamanLengkap(formData: FormData) {
  const pinjamanId = formData.get('pinjamanId') as string
  const tglBaru = new Date(formData.get('tglBaru') as string)
  const pokokAwalBaru = Number(formData.get('pokokAwalBaru'))
  const [tenorStr, bungaStr] = (formData.get('paketTenor')?.toString() || '12-2.5').split('-')
  const tenorBaru = Number(tenorStr)
  const bungaPersenBaru = Number(bungaStr)

  try {
    await prisma.pinjaman.update({
      where: { id: pinjamanId },
      data: {
        tglPencairan: tglBaru,
        jumlahPinjaman: pokokAwalBaru,
        tenorBulan: tenorBaru,
        bungaPersen: bungaPersenBaru,
      },
      select: { id: true },
    })

    await hitungUlangPinjaman(pinjamanId)
    return { success: true }
  } catch (err: any) {
    return { error: err.message }
  }
}

export async function editAngsuranLengkap(formData: FormData) {
  const angsuranId = formData.get('angsuranId') as string
  const pinjamanId = formData.get('pinjamanId') as string
  const tglBaru = new Date(formData.get('tglBaru') as string)

  const existing = await prisma.pembayaranAngsuran.findUnique({
    where: { id: angsuranId },
    select: { isDanaTalangan: true },
  })

  const pokokBaru = existing?.isDanaTalangan
    ? 0
    : Number(formData.get('pokokBaru') || 0)
  const jasaBaru = Number(formData.get('jasaBaru') || 0)

  await prisma.pembayaranAngsuran.update({
    where: { id: angsuranId },
    data: { tglBayar: tglBaru, bayarPokok: pokokBaru, bayarJasa: jasaBaru },
    select: { id: true },
  })

  await hitungUlangPinjaman(pinjamanId)
  return { success: true }
}