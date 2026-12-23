export type KodeStatusTenor = 'HIJAU' | 'KUNING' | 'MERAH' | 'LUNAS' | 'TIDAK_VALID'

export type InfoStatusTenor = {
  kode: KodeStatusTenor
  label: string
  keterangan: string
  sisaPinjaman: number
  tglJatuhTempo: Date | null
  tglBatasMerah: Date | null
  selisihHari: number
  rowClass: string
  badgeClass: string
}

export function tambahBulanAman(tgl: Date | string, jumlahBulan: number): Date {
  const d = new Date(tgl)
  const hasil = new Date(d.getFullYear(), d.getMonth() + jumlahBulan, 1)
  const hariTerakhir = new Date(hasil.getFullYear(), hasil.getMonth() + 1, 0).getDate()
  hasil.setDate(Math.min(d.getDate(), hariTerakhir))
  hasil.setHours(0, 0, 0, 0)
  return hasil
}

export function selisihHariLokal(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((utcA - utcB) / 86_400_000)
}

export function formatDurasiHari(jumlahHari: number): string {
  const abs = Math.abs(jumlahHari)
  if (abs >= 365) {
    const thn = Math.floor(abs / 365)
    const sisaBln = Math.floor((abs % 365) / 30)
    return sisaBln > 0 ? `${thn} thn ${sisaBln} bln` : `${thn} thn`
  }
  if (abs >= 30) {
    const bln = Math.floor(abs / 30)
    const sisaHr = abs % 30
    return sisaHr > 0 ? `${bln} bln ${sisaHr} hr` : `${bln} bln`
  }
  return `${abs} hr`
}

export function cekStatusTenorPinjaman(p: any, referensiHari?: Date): InfoStatusTenor {
  const sisaPinjaman = Number(p?.sisaPinjaman ?? p?.sisaPokok ?? 0)
  const statusStr = String(p?.status || '').toUpperCase()

  if (statusStr === 'LUNAS' || sisaPinjaman <= 0) {
    return {
      kode: 'LUNAS',
      label: 'Lunas',
      keterangan: 'Pinjaman selesai',
      sisaPinjaman: 0,
      tglJatuhTempo: null,
      tglBatasMerah: null,
      selisihHari: 0,
      rowClass: 'bg-slate-50/80 opacity-80 border-l-4 border-l-slate-300',
      badgeClass: 'bg-slate-100 text-slate-600 border border-slate-300',
    }
  }

  const tglCair = new Date(p?.tglPencairan)
  if (Number.isNaN(tglCair.getTime())) {
    return {
      kode: 'TIDAK_VALID',
      label: 'Cek Tgl',
      keterangan: 'Tanggal tidak valid',
      sisaPinjaman,
      tglJatuhTempo: null,
      tglBatasMerah: null,
      selisihHari: 0,
      rowClass: 'bg-white border-l-4 border-l-slate-200',
      badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
    }
  }

  const tenor = Math.max(0, Number(p?.tenorBulan) || 0)
  const tglJatuhTempo = tambahBulanAman(tglCair, tenor)
  const tglBatasMerah = tambahBulanAman(tglCair, tenor + 12)

  const acuan = referensiHari ? new Date(referensiHari) : new Date()
  acuan.setHours(0, 0, 0, 0)

  const sisaHari = selisihHariLokal(tglJatuhTempo, acuan)
  const selisihMerah = selisihHariLokal(tglBatasMerah, acuan)

  // HIJAU: masih berjalan di bawah / dalam masa tenor
  if (sisaHari >= 0) {
    return {
      kode: 'HIJAU',
      label: 'Dalam Tenor',
      keterangan: sisaHari === 0 ? 'JT hari ini' : `Sisa ${formatDurasiHari(sisaHari)}`,
      sisaPinjaman,
      tglJatuhTempo,
      tglBatasMerah,
      selisihHari: sisaHari,
      rowClass: 'bg-emerald-50/90 hover:bg-emerald-100/80 border-l-4 border-l-emerald-500',
      badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    }
  }

  // KUNING: sudah keluar tenor, belum lewat 1 tahun dari akhir tenor
  if (selisihMerah >= 0) {
    return {
      kode: 'KUNING',
      label: 'Keluar Tenor',
      keterangan: `Lewat ${formatDurasiHari(Math.abs(sisaHari))}`,
      sisaPinjaman,
      tglJatuhTempo,
      tglBatasMerah,
      selisihHari: sisaHari,
      rowClass: 'bg-amber-50 hover:bg-amber-100/80 border-l-4 border-l-amber-500',
      badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300',
    }
  }

  // MERAH: sudah lebih dari 1 tahun melewati akhir tenor (Macet)
  return {
    kode: 'MERAH',
    label: 'Macet (> 1 Thn)',
    keterangan: `Lewat ${formatDurasiHari(Math.abs(sisaHari))}`,
    sisaPinjaman,
    tglJatuhTempo,
    tglBatasMerah,
    selisihHari: sisaHari,
    rowClass: 'bg-rose-50 hover:bg-rose-100/80 border-l-4 border-l-rose-600',
    badgeClass: 'bg-rose-100 text-rose-800 border border-rose-300',
  }
}

export function formatTanggalPendek(tgl: Date | null): string {
  if (!tgl || Number.isNaN(tgl.getTime())) return '-'
  return tgl.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}