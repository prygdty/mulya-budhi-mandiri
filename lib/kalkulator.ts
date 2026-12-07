export const ATURAN_KOPERASI = {
  SIMPANAN_POKOK: 10000,
  SIMPANAN_WAJIB_BULANAN: 5000,
  BUNGA_SUKARELA_BULANAN: 0.005, // 0.5% per bulan
  PERSEN_AMBIL_SIMPANAN_SAAT_PINJAM: 0.02, // 2% diambil dari saldo simpanannya
}

export const OPSI_TENOR_PINJAMAN = [
  // 1 Bulan
  { id: '1-2.5', tenor: 1, bunga: 2.5, label: '1 Bulan - Jasa 2,5% / bln' },
  { id: '1-2.0', tenor: 1, bunga: 2.0, label: '1 Bulan Khusus - Jasa 2% / bln' },
  // 2 Bulan
  { id: '2-2.5', tenor: 2, bunga: 2.5, label: '2 Bulan - Jasa 2,5% / bln' },
  { id: '2-2.0', tenor: 2, bunga: 2.0, label: '2 Bulan Khusus - Jasa 2% / bln' },
  // 3 Bulan
  { id: '3-2.5', tenor: 3, bunga: 2.5, label: '3 Bulan - Jasa 2,5% / bln' },
  { id: '3-2.0', tenor: 3, bunga: 2.0, label: '3 Bulan Khusus - Jasa 2% / bln' },
  // 5 Bulan
  { id: '5-2.5', tenor: 5, bunga: 2.5, label: '5 Bulan - Jasa 2,5% / bln' },
  { id: '5-2.0', tenor: 5, bunga: 2.0, label: '5 Bulan Khusus - Jasa 2% / bln' },
  // 6 Bulan
  { id: '6-2.5', tenor: 6, bunga: 2.5, label: '6 Bulan - Jasa 2,5% / bln' },
  { id: '6-2.0', tenor: 6, bunga: 2.0, label: '6 Bulan Khusus - Jasa 2% / bln' },
  // 8 Bulan
  { id: '8-2.5', tenor: 8, bunga: 2.5, label: '8 Bulan - Jasa 2,5% / bln' },
  { id: '8-2.0', tenor: 8, bunga: 2.0, label: '8 Bulan Khusus - Jasa 2% / bln' },
  // 9 Bulan
  { id: '9-2.5', tenor: 9, bunga: 2.5, label: '9 Bulan - Jasa 2,5% / bln' },
  { id: '9-2.0', tenor: 9, bunga: 2.0, label: '9 Bulan Khusus - Jasa 2% / bln' },
  // 10 Bulan
  { id: '10-2.5', tenor: 10, bunga: 2.5, label: '10 Bulan - Jasa 2,5% / bln' },
  { id: '10-2.0', tenor: 10, bunga: 2.0, label: '10 Bulan Khusus - Jasa 2% / bln' },
  // 11 Bulan
  { id: '11-2.5', tenor: 11, bunga: 2.5, label: '11 Bulan - Jasa 2,5% / bln' },
  { id: '11-2.0', tenor: 11, bunga: 2.0, label: '11 Bulan Khusus - Jasa 2% / bln' },
  // 12 Bulan
  { id: '12-2.5', tenor: 12, bunga: 2.5, label: '12 Bulan - Jasa 2,5% / bln' },
  { id: '12-2.0', tenor: 12, bunga: 2.0, label: '12 Bulan Khusus - Jasa 2% / bln' },
  // 13 Bulan
  { id: '13-2.5', tenor: 13, bunga: 2.5, label: '13 Bulan - Jasa 2,5% / bln' },
  { id: '13-2.0', tenor: 13, bunga: 2.0, label: '13 Bulan Khusus - Jasa 2% / bln' },
  // 14 Bulan
  { id: '14-2.5', tenor: 14, bunga: 2.5, label: '14 Bulan - Jasa 2,5% / bln' },
  { id: '14-2.0', tenor: 14, bunga: 2.0, label: '14 Bulan Khusus - Jasa 2% / bln' },
  // 15 Bulan
  { id: '15-2.5', tenor: 15, bunga: 2.5, label: '15 Bulan - Jasa 2,5% / bln' },
  { id: '15-2.0', tenor: 15, bunga: 2.0, label: '15 Bulan Khusus - Jasa 2% / bln' },
  // 16 Bulan
  { id: '16-2.5', tenor: 16, bunga: 2.5, label: '16 Bulan - Jasa 2,5% / bln' },
  { id: '16-2.0', tenor: 16, bunga: 2.0, label: '16 Bulan Khusus - Jasa 2% / bln' },
  // 17 Bulan
  { id: '17-2.5', tenor: 17, bunga: 2.5, label: '17 Bulan - Jasa 2,5% / bln' },
  { id: '17-2.0', tenor: 17, bunga: 2.0, label: '17 Bulan Khusus - Jasa 2% / bln' },
  // 18 Bulan
  { id: '18-2.5', tenor: 18, bunga: 2.5, label: '18 Bulan - Jasa 2,5% / bln' },
  { id: '18-2.0', tenor: 18, bunga: 2.0, label: '18 Bulan Khusus - Jasa 2% / bln' },
  // 19 Bulan
  { id: '19-2.5', tenor: 19, bunga: 2.5, label: '19 Bulan - Jasa 2,5% / bln' },
  { id: '19-2.0', tenor: 19, bunga: 2.0, label: '19 Bulan Khusus - Jasa 2% / bln' },
  // 20 Bulan
  { id: '20-2.5', tenor: 20, bunga: 2.5, label: '20 Bulan - Jasa 2,5% / bln' },
  { id: '20-2.0', tenor: 20, bunga: 2.0, label: '20 Bulan Khusus - Jasa 2% / bln' },
  // 22 Bulan
  { id: '22-2.5', tenor: 22, bunga: 2.5, label: '22 Bulan - Jasa 2,5% / bln' },
  { id: '22-2.0', tenor: 22, bunga: 2.0, label: '22 Bulan Khusus - Jasa 2% / bln' },
  // 24 Bulan
  { id: '24-2.5', tenor: 24, bunga: 2.5, label: '24 Bulan - Jasa 2,5% / bln' },
  { id: '24-2.0', tenor: 24, bunga: 2.0, label: '24 Bulan Khusus - Jasa 2% / bln' },
  // 30 Bulan
  { id: '30-2.5', tenor: 30, bunga: 2.5, label: '30 Bulan - Jasa 2,5% / bln' },
  { id: '30-2.0', tenor: 30, bunga: 2.0, label: '30 Bulan Khusus - Jasa 2% / bln' },
]

export function hitungPinjaman(
  jumlahPinjaman: number,
  tenorBulan: number,
  bungaPersen: number,
  saldoSimpananAnggota: number = 0
) {
  const bungaDesimal = bungaPersen / 100

  // Mengambil 2% dari saldo simpanan anggota untuk pinjamannya sendiri
  const ambil2PersenDariSimpanan = Math.round(
    saldoSimpananAnggota * ATURAN_KOPERASI.PERSEN_AMBIL_SIMPANAN_SAAT_PINJAM
  )
  const sisaSaldoSimpanan = Math.max(0, saldoSimpananAnggota - ambil2PersenDariSimpanan)

  // Estimasi angsuran bulanan (Pokok dan Jasa dipisah)
  const angsuranPokokBulanan = Math.round(jumlahPinjaman / tenorBulan)
  const jasaBulanan = Math.round(jumlahPinjaman * bungaDesimal)
  const estimasiTotalBulanan = angsuranPokokBulanan + jasaBulanan

  return {
    jumlahPinjaman,
    tenorBulan,
    bungaPersen,
    ambil2PersenDariSimpanan,
    sisaSaldoSimpanan,
    angsuranPokokBulanan,
    jasaBulanan,
    estimasiTotalBulanan,
    estimasiTotalJasaJikaPenuh: jasaBulanan * tenorBulan,
  }
}