'use server'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { cekStatusTenorPinjaman } from '@/lib/statusTenor'

const DEFAULT_RESORTS = [
  'Resort 1', 'Resort 2', 'Resort 3', 'Resort 4', 'Resort 5',
  'Resort 6', 'Resort 7', 'Resort 8', 'Resort 9', 'Resort 10',
]

// Natural sort angka di PostgreSQL: 01, 1, 2, 3, ..., 9, 10, 12, 23, 34
const ORDER_NO_ANGGOTA_SQL = Prisma.sql`
  CASE WHEN regexp_replace(a."noAnggota", '[^0-9]', '', 'g') = '' THEN 1 ELSE 0 END ASC,
  LENGTH(LTRIM(regexp_replace(a."noAnggota", '[^0-9]', '', 'g'), '0')) ASC,
  LTRIM(regexp_replace(a."noAnggota", '[^0-9]', '', 'g'), '0') ASC,
  a."noAnggota" ASC,
  LENGTH(LTRIM(regexp_replace(a."resort", '[^0-9]', '', 'g'), '0')) ASC,
  LTRIM(regexp_replace(a."resort", '[^0-9]', '', 'g'), '0') ASC,
  a."id" ASC
`

function compareNatural(a: string, b: string) {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

function urutkanSesuaiIds<T extends { id: string }>(rows: T[], ids: string[]): T[] {
  const map = new Map(rows.map((r) => [r.id, r]))
  const hasil: T[] = []
  for (const id of ids) {
    const item = map.get(id)
    if (item) hasil.push(item)
  }
  return hasil
}

function getBatasBulanWIB(bulanTahun: string) {
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(bulanTahun)
  const key = valid
    ? bulanTahun
    : new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
      }).format(new Date())

  const [tahun, bulan] = key.split('-').map(Number)
  const thnNext = bulan === 12 ? tahun + 1 : tahun
  const blnNext = bulan === 12 ? 1 : bulan + 1

  return {
    bulanKey: key,
    mulai: new Date(`${key}-01T00:00:00+07:00`),
    akhir: new Date(
      `${thnNext}-${String(blnNext).padStart(2, '0')}-01T00:00:00+07:00`
    ),
  }
}

// ======================================================
// 1. RINGKASAN AWAL UNTUK app/page.tsx (SUPER RINGAN ~1 KB)
// ======================================================
export async function getInitialDashboardData() {
  const [
    totalAnggotaAktifCount,
    aggSimpanan,
    groupedPinjamanAktif,
    aggJasaMasuk,
    resortRows,
  ] = await Promise.all([
    prisma.anggota.count({ where: { statusAnggota: { not: 'Keluar' } } }),
    prisma.anggota.aggregate({
      where: { statusAnggota: { not: 'Keluar' } },
      _sum: {
        simpananPokok: true,
        simpananWajib: true,
        simpananSukarela: true,
      },
    }),
    prisma.pinjaman.groupBy({
      by: ['bungaPersen'],
      where: { status: 'Aktif' },
      _count: { id: true },
      _sum: { sisaPinjaman: true, jumlahPinjaman: true },
    }),
    prisma.pinjaman.aggregate({
      _sum: { jasaTerbayar: true },
    }),
    prisma.anggota.findMany({
      distinct: ['resort'],
      select: { resort: true },
    }),
  ])

  const totalSimpananPokok = Number(aggSimpanan._sum.simpananPokok ?? 0)
  const totalSimpananWajib = Number(aggSimpanan._sum.simpananWajib ?? 0)
  const totalSimpananSukarela = Number(aggSimpanan._sum.simpananSukarela ?? 0)

  let jumlahPinjamanAktif = 0
  let totalSisaPokokPiutangGlobal = 0
  let totalJasaBerjalanBulanIniGlobal = 0

  for (const g of groupedPinjamanAktif) {
    jumlahPinjamanAktif += g._count.id
    totalSisaPokokPiutangGlobal += Number(g._sum.sisaPinjaman ?? 0)
    totalJasaBerjalanBulanIniGlobal += Math.round(
      Number(g._sum.jumlahPinjaman ?? 0) * (Number(g.bungaPersen) / 100)
    )
  }

  const daftarResort = Array.from(
    new Set([
      ...DEFAULT_RESORTS,
      ...resortRows.map((r) => r.resort).filter((r): r is string => Boolean(r)),
    ])
  ).sort(compareNatural)

  return {
    summary: {
      totalAnggotaAktifCount,
      totalSimpananPokok,
      totalSimpananWajib,
      totalSimpananSukarela,
      totalSeluruhSimpanan:
        totalSimpananPokok + totalSimpananWajib + totalSimpananSukarela,
      jumlahPinjamanAktif,
      totalSisaPokokPiutangGlobal,
      totalJasaBerjalanBulanIniGlobal,
      totalJasaSudahMasukGlobal: Number(aggJasaMasuk._sum.jasaTerbayar ?? 0),
    },
    daftarResort,
  }
}

export type DashboardSummary = Awaited<
  ReturnType<typeof getInitialDashboardData>
>['summary']

// ======================================================
// 2. TAB ANGGOTA: RINGKASAN PER RESORT & TABEL PAGINASI
// ======================================================
export async function getRingkasanResortServer() {
  const [groupAnggota, pinjamanSemua] = await Promise.all([
    prisma.anggota.groupBy({
      by: ['resort'],
      where: { statusAnggota: 'Aktif' },
      _count: { id: true },
      _sum: {
        simpananPokok: true,
        simpananWajib: true,
        simpananSukarela: true,
      },
    }),
    prisma.pinjaman.findMany({
      where: { anggota: { statusAnggota: 'Aktif' } },
      select: {
        status: true,
        sisaPinjaman: true,
        jumlahPinjaman: true,
        bungaPersen: true,
        tenorBulan: true,
        anggota: { select: { resort: true } },
      },
    }),
  ])

  const pinjMap = new Map<
    string,
    {
      totalPeminjam: number
      totalSisaPokok: number
      targetJasa: number
      tagihanJasaBln: number
    }
  >()

  for (const p of pinjamanSemua) {
    const r = p.anggota.resort || 'Tanpa Resort'
    if (!pinjMap.has(r)) {
      pinjMap.set(r, {
        totalPeminjam: 0,
        totalSisaPokok: 0,
        targetJasa: 0,
        tagihanJasaBln: 0,
      })
    }
    const item = pinjMap.get(r)!
    const jasaBln = Math.round(
      Number(p.jumlahPinjaman) * (Number(p.bungaPersen) / 100)
    )
    item.targetJasa += jasaBln * Number(p.tenorBulan)
    if (p.status === 'Aktif') {
      item.totalPeminjam += 1
      item.totalSisaPokok += Number(p.sisaPinjaman)
      item.tagihanJasaBln += jasaBln
    }
  }

  return groupAnggota
    .map((g) => {
      const rName = g.resort || 'Tanpa Resort'
      const pInfo = pinjMap.get(rName) ?? {
        totalPeminjam: 0,
        totalSisaPokok: 0,
        targetJasa: 0,
        tagihanJasaBln: 0,
      }
      return {
        resortName: rName,
        jumlahAnggota: g._count.id,
        totalSimpanan:
          Number(g._sum.simpananPokok ?? 0) +
          Number(g._sum.simpananWajib ?? 0) +
          Number(g._sum.simpananSukarela ?? 0),
        ...pInfo,
      }
    })
    .filter((r) => r.jumlahAnggota > 0)
    .sort((a, b) => compareNatural(a.resortName, b.resortName))
}

export async function getAnggotaPaginated({
  page = 1,
  perPage = 50,
  status = 'Aktif',
  resort = '',
  bulan = '',
  search = '',
  sort = 'noAnggota',
}: {
  page?: number
  perPage?: number
  status?: 'Aktif' | 'Keluar'
  resort?: string
  bulan?: string
  search?: string
  sort?: 'noAnggota' | 'terbaru'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    statusAnggota: status === 'Keluar' ? 'Keluar' : { not: 'Keluar' },
    ...(resort ? { resort } : {}),
    ...(kw
      ? {
          OR: [
            { namaLengkap: { contains: kw, mode: 'insensitive' } },
            { noAnggota: { contains: kw, mode: 'insensitive' } },
            { noKtp: { contains: kw, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null
  if (batasBulan) {
    where.tglBergabung = { gte: batasBulan.mulai, lt: batasBulan.akhir }
  }

  const anggotaSelect = {
    id: true,
    noAnggota: true,
    namaLengkap: true,
    noKtp: true,
    alamat: true,
    resort: true,
    statusAnggota: true,
    simpananPokok: true,
    simpananWajib: true,
    simpananSukarela: true,
    tglBergabung: true,
    pinjaman: {
      select: {
        status: true,
        sisaPinjaman: true,
        jasaTerbayar: true,
        jumlahPinjaman: true,
        bungaPersen: true,
      },
    },
  } satisfies Prisma.AnggotaSelect

  const fetchRows = async () => {
    if (sort === 'terbaru') {
      return prisma.anggota.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBergabung: 'desc' }, { noAnggota: 'desc' }],
        select: anggotaSelect,
      })
    }

    const conds: Prisma.Sql[] = [
      status === 'Keluar'
        ? Prisma.sql`a."statusAnggota" = 'Keluar'`
        : Prisma.sql`a."statusAnggota" <> 'Keluar'`,
    ]
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like} OR a."noKtp" ILIKE ${like})`
      )
    }
    if (batasBulan) {
      conds.push(
        Prisma.sql`a."tglBergabung" >= ${batasBulan.mulai} AND a."tglBergabung" < ${batasBulan.akhir}`
      )
    }

    const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT a."id"
      FROM "Anggota" a
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.anggota.findMany({
      where: { id: { in: ids } },
      select: anggotaSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total] = await Promise.all([
    fetchRows(),
    prisma.anggota.count({ where }),
  ])

  return {
    rows: rows.map((a) => ({
      ...a,
      tglBergabung: a.tglBergabung.toISOString(),
    })),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

// ======================================================
// 3. TAB PINJAMAN: HUTANG (NATURAL SORT + GROUPBY CEPAT)
// ======================================================
export async function getPinjamanPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  bulan = '',
  search = '',
  sort = 'terbaru',
  filterStatus = 'SEMUA',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  search?: string
  sort?: 'terbaru' | 'terlama' | 'noAnggota'
  filterStatus?: 'SEMUA' | 'Aktif' | 'Lunas'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const {
    bulanKey: bulanSekarangKey,
    mulai: mulaiBulanIni,
    akhir: akhirBulanIni,
  } = getBatasBulanWIB('')

  const where: any = {
    ...(filterStatus !== 'SEMUA' ? { status: filterStatus } : {}),
    anggota: {
      ...(resort ? { resort } : {}),
      ...(kw
        ? {
            OR: [
              { namaLengkap: { contains: kw, mode: 'insensitive' } },
              { noAnggota: { contains: kw, mode: 'insensitive' } },
              { resort: { contains: kw, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
  }

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null
  if (batasBulan) {
    where.tglPencairan = { gte: batasBulan.mulai, lt: batasBulan.akhir }
  }

  const pinjamanSelect = {
    id: true,
    tglPencairan: true,
    jumlahPinjaman: true,
    tenorBulan: true,
    bungaPersen: true,
    sisaPinjaman: true,
    jasaTerbayar: true,
    status: true,
    anggota: {
      select: {
        noAnggota: true,
        namaLengkap: true,
        alamat: true,
        resort: true,
      },
    },
    riwayatAngsuran: {
      where: {
        sudahTtd: true,
        ttdPada: { gte: mulaiBulanIni, lt: akhirBulanIni },
      },
      select: { id: true },
      take: 1,
    },
  } satisfies Prisma.PinjamanSelect

  const fetchRows = async () => {
    if (sort !== 'noAnggota') {
      return prisma.pinjaman.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglPencairan: sort === 'terlama' ? 'asc' : 'desc' }],
        select: pinjamanSelect,
      })
    }

    const conds: Prisma.Sql[] = []
    if (filterStatus !== 'SEMUA') {
      conds.push(Prisma.sql`p."status" = ${filterStatus}`)
    }
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like} OR a."resort" ILIKE ${like})`
      )
    }
    if (batasBulan) {
      conds.push(
        Prisma.sql`p."tglPencairan" >= ${batasBulan.mulai} AND p."tglPencairan" < ${batasBulan.akhir}`
      )
    }

    const whereSql =
      conds.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
        : Prisma.empty

    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT p."id"
      FROM "Pinjaman" p
      JOIN "Anggota" a ON a."id" = p."anggotaId"
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}, p."tglPencairan" DESC
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.pinjaman.findMany({
      where: { id: { in: ids } },
      select: pinjamanSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total, groupedSummary] = await Promise.all([
    fetchRows(),
    prisma.pinjaman.count({ where }),
    prisma.pinjaman.groupBy({
      by: ['bungaPersen', 'tenorBulan', 'status'],
      where,
      _count: { id: true },
      _sum: { jumlahPinjaman: true, sisaPinjaman: true },
    }),
  ])

  const totals = groupedSummary.reduce(
    (acc, g) => {
      const sumPokok = Number(g._sum.jumlahPinjaman ?? 0)
      const sumSisa = Number(g._sum.sisaPinjaman ?? 0)
      const jasaBlnGroup = Math.round(sumPokok * (Number(g.bungaPersen) / 100))
      acc.pokokAwal += sumPokok
      acc.jasaBulanan += jasaBlnGroup
      acc.totalJasaEstimasi += jasaBlnGroup * Number(g.tenorBulan)
      acc.sisaPokok += sumSisa
      if (g.status === 'Aktif') acc.aktifCount += g._count.id
      return acc
    },
    {
      pokokAwal: 0,
      totalJasaEstimasi: 0,
      jasaBulanan: 0,
      sisaPokok: 0,
      aktifCount: 0,
    }
  )

  return {
    bulanSekarangKey,
    rows: rows.map((p) => ({
      id: p.id,
      tglPencairan: p.tglPencairan.toISOString(),
      jumlahPinjaman: p.jumlahPinjaman,
      tenorBulan: p.tenorBulan,
      bungaPersen: p.bungaPersen,
      sisaPinjaman: p.sisaPinjaman,
      jasaTerbayar: p.jasaTerbayar,
      status: p.status,
      namaAnggota: p.anggota.namaLengkap,
      noAnggota: p.anggota.noAnggota,
      alamatAnggota: p.anggota.alamat,
      resortAnggota: p.anggota.resort,
      sudahDiperbaruiBulanIni: p.riwayatAngsuran.length > 0,
    })),
    total,
    totals,
    page: safePage,
    perPage: safePerPage,
  }
}

export async function getRiwayatAngsuranPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  bulan = '',
  search = '',
  sort = 'terbaru',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  search?: string
  sort?: 'terbaru' | 'terlama' | 'noAnggota'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    pinjaman: {
      anggota: {
        ...(resort ? { resort } : {}),
        ...(kw
          ? {
              OR: [
                { namaLengkap: { contains: kw, mode: 'insensitive' } },
                { noAnggota: { contains: kw, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    },
  }

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null
  if (batasBulan) {
    where.tglBayar = { gte: batasBulan.mulai, lt: batasBulan.akhir }
  }

  const angsuranSelect = {
    id: true,
    tglBayar: true,
    bayarPokok: true,
    bayarJasa: true,
    sisaPokok: true,
    isDanaTalangan: true,
    talanganLunas: true,
    pinjaman: {
      select: {
        anggota: {
          select: { noAnggota: true, namaLengkap: true, resort: true },
        },
      },
    },
  } satisfies Prisma.PembayaranAngsuranSelect

  const fetchRows = async () => {
    if (sort !== 'noAnggota') {
      return prisma.pembayaranAngsuran.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBayar: sort === 'terlama' ? 'asc' : 'desc' }],
        select: angsuranSelect,
      })
    }

    const conds: Prisma.Sql[] = []
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
      )
    }
    if (batasBulan) {
      conds.push(
        Prisma.sql`pa."tglBayar" >= ${batasBulan.mulai} AND pa."tglBayar" < ${batasBulan.akhir}`
      )
    }

    const whereSql =
      conds.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
        : Prisma.empty

    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT pa."id"
      FROM "PembayaranAngsuran" pa
      JOIN "Pinjaman" p ON p."id" = pa."pinjamanId"
      JOIN "Anggota" a ON a."id" = p."anggotaId"
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}, pa."tglBayar" DESC
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.pembayaranAngsuran.findMany({
      where: { id: { in: ids } },
      select: angsuranSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total] = await Promise.all([
    fetchRows(),
    prisma.pembayaranAngsuran.count({ where }),
  ])

  return {
    rows: rows.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: r.bayarPokok,
      bayarJasa: r.bayarJasa,
      sisaPokok: r.sisaPokok,
      isDanaTalangan: Boolean(r.isDanaTalangan),
      talanganLunas: Boolean(r.talanganLunas),
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaAnggota: r.pinjaman.anggota.namaLengkap,
      resortAnggota: r.pinjaman.anggota.resort,
    })),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

export async function getKartuAngsuranDetail(pinjamanId: string) {
  const rows = await prisma.pembayaranAngsuran.findMany({
    where: { pinjamanId },
    orderBy: [{ tglBayar: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      tglBayar: true,
      bayarPokok: true,
      bayarJasa: true,
      sisaPokok: true,
      sudahTtd: true,
      ttdPada: true,
      isDanaTalangan: true,
      talanganLunas: true,
    },
  })

  return rows.map((r) => ({
    ...r,
    tglBayar: r.tglBayar.toISOString(),
    sudahTtd: Boolean(r.sudahTtd),
    ttdPada: r.ttdPada ? r.ttdPada.toISOString() : null,
    isDanaTalangan: Boolean(r.isDanaTalangan),
    talanganLunas: Boolean(r.talanganLunas),
  }))
}

export async function toggleTtdAngsuran(angsuranId: string, sudahTtd: boolean) {
  const updated = await prisma.pembayaranAngsuran.update({
    where: { id: angsuranId },
    data: {
      sudahTtd,
      ttdPada: sudahTtd ? new Date() : null,
    },
    select: { id: true, sudahTtd: true, ttdPada: true },
  })

  return {
    id: updated.id,
    sudahTtd: Boolean(updated.sudahTtd),
    ttdPada: updated.ttdPada ? updated.ttdPada.toISOString() : null,
  }
}

export async function toggleTalanganLunas(
  angsuranId: string,
  talanganLunas: boolean
) {
  const updated = await prisma.pembayaranAngsuran.update({
    where: { id: angsuranId },
    data: { talanganLunas },
    select: { id: true, talanganLunas: true },
  })
  return { id: updated.id, talanganLunas: Boolean(updated.talanganLunas) }
}

// ======================================================
// 4. DROPDOWN PENCARIAN RINGAN (URUT ANGKA 01, 1, 2, 3..10)
// ======================================================
export async function cariAnggotaDropdown(
  resort = '',
  search = '',
  hanyaAktif = true
) {
  const kw = search.trim()
  const limit = resort ? 150 : 80
  const conds: Prisma.Sql[] = []

  if (hanyaAktif) conds.push(Prisma.sql`a."statusAnggota" <> 'Keluar'`)
  if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
  if (kw) {
    const like = `%${kw}%`
    conds.push(
      Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
    )
  }

  const whereSql =
    conds.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
      : Prisma.empty

  const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a."id"
    FROM "Anggota" a
    ${whereSql}
    ORDER BY ${ORDER_NO_ANGGOTA_SQL}
    LIMIT ${limit}
  `
  const ids = idRows.map((r) => r.id)
  if (ids.length === 0) return []

  const fetched = await prisma.anggota.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      noAnggota: true,
      namaLengkap: true,
      resort: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
    },
  })

  return urutkanSesuaiIds(fetched, ids)
}

export async function cariPinjamanAktifDropdown(resort = '', search = '') {
  const kw = search.trim()
  const limit = resort ? 150 : 80
  const conds: Prisma.Sql[] = [Prisma.sql`p."status" = 'Aktif'`]

  if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
  if (kw) {
    const like = `%${kw}%`
    conds.push(
      Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
    )
  }

  const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`

  const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT p."id"
    FROM "Pinjaman" p
    JOIN "Anggota" a ON a."id" = p."anggotaId"
    ${whereSql}
    ORDER BY ${ORDER_NO_ANGGOTA_SQL}, p."tglPencairan" DESC
    LIMIT ${limit}
  `
  const ids = idRows.map((r) => r.id)
  if (ids.length === 0) return []

  const fetched = await prisma.pinjaman.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      jumlahPinjaman: true,
      tenorBulan: true,
      bungaPersen: true,
      sisaPinjaman: true,
      jasaTerbayar: true,
      anggota: {
        select: { noAnggota: true, namaLengkap: true, resort: true },
      },
    },
  })

  return urutkanSesuaiIds(fetched, ids).map((p) => ({
    id: p.id,
    jumlahPinjaman: p.jumlahPinjaman,
    tenorBulan: p.tenorBulan,
    bungaPersen: p.bungaPersen,
    sisaPinjaman: p.sisaPinjaman,
    jasaTerbayar: p.jasaTerbayar,
    noAnggota: p.anggota.noAnggota,
    namaAnggota: p.anggota.namaLengkap,
    resortAnggota: p.anggota.resort,
  }))
}

// ======================================================
// 5. BUKU SIMPANAN (1 ANGGOTA) & TABEL JASA 0,5%
// ======================================================
export async function getBukuTabunganSatuAnggota(
  anggotaId: string,
  bulan = '',
  sort: 'terlama' | 'terbaru' = 'terlama'
) {
  const anggota = await prisma.anggota.findUnique({
    where: { id: anggotaId },
    select: {
      id: true,
      noAnggota: true,
      namaLengkap: true,
      alamat: true,
      resort: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
      pinjaman: {
        where: { status: 'Aktif' },
        select: { sisaPinjaman: true },
      },
    },
  })
  if (!anggota) return null

  const whereMutasi: any = { anggotaId }
  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    whereMutasi.tgl = { gte: mulai, lt: akhir }
  }

  const [mutasi, urutan] = await Promise.all([
    prisma.bukuTabungan.findMany({
      where: whereMutasi,
      orderBy: { tgl: sort === 'terbaru' ? 'desc' : 'asc' },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
        saldo: true,
      },
    }),
    prisma.anggota.count({
      where: { noAnggota: { lte: anggota.noAnggota } },
    }),
  ])

  return {
    ...anggota,
    indexUrut: urutan,
    bukuTabungan: mutasi.map((m) => ({
      ...m,
      tgl: m.tgl.toISOString(),
    })),
  }
}

export async function getTabelJasa05Paginated({
  page = 1,
  perPage = 30,
  resort = '',
  bulan = '',
  search = '',
  sort = 'noAnggota',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  search?: string
  sort?: 'noAnggota' | 'terbaru'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 50)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    statusAnggota: { not: 'Keluar' },
    ...(resort ? { resort } : {}),
    ...(kw
      ? {
          OR: [
            { namaLengkap: { contains: kw, mode: 'insensitive' } },
            { noAnggota: { contains: kw, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const mutasiWhere: any = {}
  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    mutasiWhere.tgl = { gte: mulai, lt: akhir }
  }

  const jasaSelect = {
    id: true,
    noAnggota: true,
    namaLengkap: true,
    alamat: true,
    resort: true,
    simpananPokok: true,
    simpananWajib: true,
    simpananSukarela: true,
    bukuTabungan: {
      where: mutasiWhere,
      orderBy: { tgl: 'asc' as const },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
      },
    },
  } satisfies Prisma.AnggotaSelect

  const fetchRows = async () => {
    if (sort === 'terbaru') {
      return prisma.anggota.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBergabung: 'desc' }],
        select: jasaSelect,
      })
    }

    const conds: Prisma.Sql[] = [Prisma.sql`a."statusAnggota" <> 'Keluar'`]
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
      )
    }

    const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT a."id"
      FROM "Anggota" a
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.anggota.findMany({
      where: { id: { in: ids } },
      select: jasaSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total] = await Promise.all([
    fetchRows(),
    prisma.anggota.count({ where }),
  ])

  return {
    rows: rows.map((a) => ({
      ...a,
      bukuTabungan: a.bukuTabungan.map((m) => ({
        ...m,
        tgl: m.tgl.toISOString(),
      })),
    })),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

// ======================================================
// 6. KALENDER ARUS KAS (1 BULAN) & LAPORAN HARIAN (1 BULAN)
// ======================================================
export async function getKalenderArusKasBulan(bulanTahun: string, resort = '') {
  const { bulanKey, mulai, akhir } = getBatasBulanWIB(bulanTahun)
  const filterAnggota = resort ? { resort } : {}

  const [mutasiTabungan, pencairan, angsuran] = await Promise.all([
    prisma.bukuTabungan.findMany({
      where: { tgl: { gte: mulai, lt: akhir }, anggota: filterAnggota },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
        anggota: { select: { noAnggota: true, namaLengkap: true, resort: true } },
      },
    }),
    prisma.pinjaman.findMany({
      where: { tglPencairan: { gte: mulai, lt: akhir }, anggota: filterAnggota },
      select: {
        id: true,
        tglPencairan: true,
        jumlahPinjaman: true,
        tenorBulan: true,
        bungaPersen: true,
        anggota: { select: { noAnggota: true, namaLengkap: true, resort: true } },
      },
    }),
    prisma.pembayaranAngsuran.findMany({
      where: {
        tglBayar: { gte: mulai, lt: akhir },
        pinjaman: { anggota: filterAnggota },
      },
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        isDanaTalangan: true,
        pinjaman: {
          select: {
            anggota: {
              select: { noAnggota: true, namaLengkap: true, resort: true },
            },
          },
        },
      },
    }),
  ])

  return {
    bulanKey,
    mutasiTabungan: mutasiTabungan.map((m) => ({
      id: m.id,
      tgl: m.tgl.toISOString(),
      sandi: String(m.sandi ?? ''),
      keterangan: String(m.keterangan ?? ''),
      debet: Number(m.debet ?? 0),
      kredit: Number(m.kredit ?? 0),
      noAnggota: m.anggota.noAnggota,
      namaLengkap: m.anggota.namaLengkap,
      resort: m.anggota.resort,
    })),
    pencairan: pencairan.map((p) => ({
      id: p.id,
      tglPencairan: p.tglPencairan.toISOString(),
      jumlahPinjaman: Number(p.jumlahPinjaman ?? 0),
      tenorBulan: p.tenorBulan,
      bungaPersen: p.bungaPersen,
      noAnggota: p.anggota.noAnggota,
      namaLengkap: p.anggota.namaLengkap,
      resort: p.anggota.resort,
    })),
    angsuran: angsuran.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: Number(r.bayarPokok ?? 0),
      bayarJasa: Number(r.bayarJasa ?? 0),
      sisaPokok: Number(r.sisaPokok ?? 0),
      isDanaTalangan: Boolean(r.isDanaTalangan),
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaLengkap: r.pinjaman.anggota.namaLengkap,
      resort: r.pinjaman.anggota.resort,
    })),
  }
}

export async function getLaporanHarianBulan(bulanTahun: string, resort = '') {
  const { bulanKey, mulai, akhir } = getBatasBulanWIB(bulanTahun)
  const filterAnggota = resort ? { resort } : {}

  const [angsuran, pinjamanAktifLite] = await Promise.all([
    prisma.pembayaranAngsuran.findMany({
      where: {
        tglBayar: { gte: mulai, lt: akhir },
        pinjaman: { anggota: filterAnggota },
      },
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        isDanaTalangan: true,
        pinjaman: {
          select: {
            tglPencairan: true,
            tenorBulan: true,
            sisaPinjaman: true,
            status: true,
            anggota: {
              select: { noAnggota: true, namaLengkap: true, resort: true },
            },
          },
        },
      },
    }),
    prisma.pinjaman.findMany({
      where: { status: 'Aktif', anggota: filterAnggota },
      select: {
        tglPencairan: true,
        tenorBulan: true,
        sisaPinjaman: true,
        status: true,
        anggota: { select: { resort: true } },
      },
    }),
  ])

  const now = new Date()
  const ringkasanTenor = {
    hijau: { jumlah: 0, sisaPokok: 0 },
    kuning: { jumlah: 0, sisaPokok: 0 },
    merah: { jumlah: 0, sisaPokok: 0 },
  }
  const tenorPerResort: Record<
    string,
    { hijau: number; kuning: number; merah: number }
  > = {}

  for (const p of pinjamanAktifLite) {
    const st = cekStatusTenorPinjaman(p, now)
    const rName = p.anggota.resort || 'Tanpa Resort'
    if (!tenorPerResort[rName]) {
      tenorPerResort[rName] = { hijau: 0, kuning: 0, merah: 0 }
    }

    if (st.kode === 'HIJAU') {
      ringkasanTenor.hijau.jumlah += 1
      ringkasanTenor.hijau.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].hijau += 1
    } else if (st.kode === 'KUNING') {
      ringkasanTenor.kuning.jumlah += 1
      ringkasanTenor.kuning.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].kuning += 1
    } else if (st.kode === 'MERAH') {
      ringkasanTenor.merah.jumlah += 1
      ringkasanTenor.merah.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].merah += 1
    }
  }

  return {
    bulanKey,
    ringkasanTenor,
    tenorPerResort,
    angsuran: angsuran.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: Number(r.bayarPokok ?? 0),
      bayarJasa: Number(r.bayarJasa ?? 0),
      sisaPokok: Number(r.sisaPokok ?? 0),
      isDanaTalangan: Boolean(r.isDanaTalangan),
      tglPencairan: r.pinjaman.tglPencairan.toISOString(),
      tenorBulan: r.pinjaman.tenorBulan,
      sisaPinjaman: Number(r.pinjaman.sisaPinjaman ?? 0),
      statusPinjaman: r.pinjaman.status,
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaLengkap: r.pinjaman.anggota.namaLengkap,
      resort: r.pinjaman.anggota.resort,
    })),
  }
}

// ======================================================
// 7. BUKU TALANGAN JASA (KHUSUS PENA MERAH)
// ======================================================
export async function getBukuTalanganPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  statusTalangan = 'BELUM',
  bulan = '',
  search = '',
}: {
  page?: number
  perPage?: number
  resort?: string
  statusTalangan?: 'SEMUA' | 'BELUM' | 'LUNAS'
  bulan?: string
  search?: string
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const kw = search.trim()

  const where: any = {
    isDanaTalangan: true,
    ...(statusTalangan === 'BELUM'
      ? { talanganLunas: false }
      : statusTalangan === 'LUNAS'
      ? { talanganLunas: true }
      : {}),
    pinjaman: {
      anggota: {
        ...(resort ? { resort } : {}),
        ...(kw
          ? {
              OR: [
                { namaLengkap: { contains: kw, mode: 'insensitive' } },
                { noAnggota: { contains: kw, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    },
  }

  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    where.tglBayar = { gte: mulai, lt: akhir }
  }

  const filterGlobalResort = resort
    ? { pinjaman: { anggota: { resort } } }
    : {}

  const [rows, total, aggBelum, aggSudah] = await Promise.all([
    prisma.pembayaranAngsuran.findMany({
      where,
      skip: (safePage - 1) * safePerPage,
      take: safePerPage,
      orderBy: [{ talanganLunas: 'asc' }, { tglBayar: 'desc' }],
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        talanganLunas: true,
        pinjaman: {
          select: {
            id: true,
            jumlahPinjaman: true,
            tenorBulan: true,
            bungaPersen: true,
            sisaPinjaman: true,
            jasaTerbayar: true,
            status: true,
            tglPencairan: true,
            anggota: {
              select: {
                noAnggota: true,
                namaLengkap: true,
                alamat: true,
                resort: true,
              },
            },
          },
        },
      },
    }),
    prisma.pembayaranAngsuran.count({ where }),
    prisma.pembayaranAngsuran.aggregate({
      where: { isDanaTalangan: true, talanganLunas: false, ...filterGlobalResort },
      _count: { id: true },
      _sum: { bayarJasa: true },
    }),
    prisma.pembayaranAngsuran.aggregate({
      where: { isDanaTalangan: true, talanganLunas: true, ...filterGlobalResort },
      _count: { id: true },
      _sum: { bayarJasa: true },
    }),
  ])

  return {
    rows: rows.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: r.bayarPokok,
      bayarJasa: r.bayarJasa,
      totalTalangan: r.bayarJasa,
      sisaPokok: r.sisaPokok,
      talanganLunas: Boolean(r.talanganLunas),
      pinjamanId: r.pinjaman.id,
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaAnggota: r.pinjaman.anggota.namaLengkap,
      alamatAnggota: r.pinjaman.anggota.alamat,
      resortAnggota: r.pinjaman.anggota.resort,
      pinjaman: {
        id: r.pinjaman.id,
        tglPencairan: r.pinjaman.tglPencairan.toISOString(),
        jumlahPinjaman: r.pinjaman.jumlahPinjaman,
        tenorBulan: r.pinjaman.tenorBulan,
        bungaPersen: r.pinjaman.bungaPersen,
        sisaPinjaman: r.pinjaman.sisaPinjaman,
        jasaTerbayar: r.pinjaman.jasaTerbayar,
        status: r.pinjaman.status,
        namaAnggota: r.pinjaman.anggota.namaLengkap,
        noAnggota: r.pinjaman.anggota.noAnggota,
        alamatAnggota: r.pinjaman.anggota.alamat,
        resortAnggota: r.pinjaman.anggota.resort,
      },
    })),
    total,
    page: safePage,
    perPage: safePerPage,
    ringkasan: {
      jumlahBelum: aggBelum._count.id,
      totalBelum: Number(aggBelum._sum.bayarJasa ?? 0),
      jumlahSudah: aggSudah._count.id,
      totalSudah: Number(aggSudah._sum.bayarJasa ?? 0),
    },
  }
}

// ======================================================
// 8. EXPORT CSV ON-DEMAND (HANYA DIPANGGIL SAAT DIKLIK)
// ======================================================
export async function getExportSemuaAnggotaCSVData() {
  const rows = await prisma.anggota.findMany({
    select: {
      noAnggota: true,
      namaLengkap: true,
      noKtp: true,
      alamat: true,
      resort: true,
      statusAnggota: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
      pinjaman: {
        select: { status: true, sisaPinjaman: true, jasaTerbayar: true },
      },
    },
  })

  return rows.sort((a, b) => compareNatural(a.noAnggota, b.noAnggota))
}