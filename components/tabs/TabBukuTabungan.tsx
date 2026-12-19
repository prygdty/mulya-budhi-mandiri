'use client'

import React, { useState, useEffect } from 'react'
import {
  Search,
  ArrowUpDown,
  Download,
  Printer,
  Receipt,
  Edit2,
  Trash2,
  Loader2,
} from 'lucide-react'
import { editMutasiTabungan, hapusRiwayatSimpanan } from '@/app/actions'
import { cariAnggotaDropdown, getBukuTabunganSatuAnggota } from '@/app/actions-query'
import {
  parseRincianSimpanan,
  type KuitansiData,
} from '@/components/shared/KoperasiHelpers'

export default function TabBukuTabungan({
  role,
  daftarResort,
  initialAnggotaId,
  showToast,
  onOpenKuitansi,
}: {
  role: 'ADMIN' | 'KETUA' | null
  daftarResort: string[]
  initialAnggotaId: string
  showToast: (msg: string, type?: 'success' | 'error') => void
  onOpenKuitansi: (data: KuitansiData) => void
}) {
  const [resortBukuForm, setResortBukuForm] = useState('')
  const [searchBukuQuery, setSearchBukuQuery] = useState('')
  const [opsiAnggota, setOpsiAnggota] = useState<any[]>([])
  const [selectedAnggotaId, setSelectedAnggotaId] = useState(initialAnggotaId)

  const [filterBulanBuku, setFilterBulanBuku] = useState('')
  const [sortBuku, setSortBuku] = useState<'terlama' | 'terbaru'>('terlama')
  const [refreshTick, setRefreshTick] = useState(0)

  const [bukuData, setBukuData] = useState<
    Awaited<ReturnType<typeof getBukuTabunganSatuAnggota>>
  >(null)
  const [loadingBuku, setLoadingBuku] = useState(false)
  const [isPending, setIsPending] = useState(false)

  const [editMutasiModal, setEditMutasiModal] = useState<{
    id: string
    tgl: string
    ket: string
    kredit: number
    debet: number
    anggotaId: string
  } | null>(null)

  useEffect(() => {
    if (initialAnggotaId) setSelectedAnggotaId(initialAnggotaId)
  }, [initialAnggotaId])

  // Dropdown anggota (max 60 baris, debounce 250ms)
  useEffect(() => {
    const t = setTimeout(() => {
      cariAnggotaDropdown(resortBukuForm, searchBukuQuery, false).then((rows) => {
        setOpsiAnggota(rows)
        if (!selectedAnggotaId && !initialAnggotaId && rows.length > 0) {
          setSelectedAnggotaId(rows[0].id)
        }
      })
    }, 250)
    return () => clearTimeout(t)
  }, [resortBukuForm, searchBukuQuery, selectedAnggotaId, initialAnggotaId])

  // Fetch mutasi HANYA untuk 1 anggota terpilih
  useEffect(() => {
    if (!selectedAnggotaId) {
      setBukuData(null)
      return
    }
    let aktif = true
    setLoadingBuku(true)
    getBukuTabunganSatuAnggota(selectedAnggotaId, filterBulanBuku, sortBuku)
      .then((res) => {
        if (aktif) setBukuData(res)
      })
      .finally(() => {
        if (aktif) setLoadingBuku(false)
      })
    return () => {
      aktif = false
    }
  }, [selectedAnggotaId, filterBulanBuku, sortBuku, refreshTick])

  const exportSatuAnggotaCSV = () => {
    if (!bukuData) return
    const totalSimpanan =
      bukuData.simpananPokok + bukuData.simpananWajib + bukuData.simpananSukarela
    const sisaPokok = bukuData.pinjaman.reduce((sum, p) => sum + p.sisaPinjaman, 0)

    const headerBuku = [
      'BUKU - SIMPANAN ANGGOTA KOPERASI MULYA BUDI MANDIRI',
      '',
      '',
      '',
      '',
      '',
      '',
      `Nomor Anggota:,${bukuData.noAnggota}`,
    ]
    const infoAnggota = [
      `Nama:,${bukuData.namaLengkap}`,
      `Alamat:,${bukuData.alamat}`,
      `Total Simpanan:,${totalSimpanan}`,
      `Sisa Pokok Pinjaman:,${sisaPokok}`,
      '',
      'Tgl.,Nomor Bukti,Uraian,+/-,,Simpanan Pokok,Simpanan Wajib,Simpanan Sukarela,Simpanan Lain-lain,JUMLAH SIMPANAN,Keterangan paraf Petugas',
    ]
    const mutasiRows = bukuData.bukuTabungan.map((row, idx) => {
      const r = parseRincianSimpanan(row)
      const tanda = row.debet > 0 ? '-' : '+'
      const tglStr = new Date(row.tgl).toLocaleDateString('id-ID')
      const noBukti = `BKT-${String(idx + 1).padStart(3, '0')}`
      return `${tglStr},${noBukti},"${r.uraian}",${tanda},,${r.pokok},${r.wajib},${r.sukarela},${r.lain},${row.saldo},Sah / Paraf`
    })
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [...headerBuku, ...infoAnggota, ...mutasiRows].join('\n')
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csvContent))
    link.setAttribute(
      'download',
      `Buku_Simpanan_${bukuData.noAnggota}_${bukuData.namaLengkap}.csv`
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`CSV Buku Simpanan ${bukuData.namaLengkap} diunduh.`, 'success')
  }

  return (
    <div className="space-y-6">
      {/* BAR PILIH ANGGOTA & FILTER */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap justify-between items-center gap-4 print:hidden">
        <div className="flex flex-col gap-1 w-full md:w-auto">
          <label className="text-xs font-bold text-emerald-700">Filter Resort</label>
          <select
            value={resortBukuForm}
            onChange={(e) => {
              setResortBukuForm(e.target.value)
              setSelectedAnggotaId('')
            }}
            className="w-full md:w-44 border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
          >
            <option value="">-- Semua Resort --</option>
            {daftarResort.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 w-full md:w-auto flex-grow">
          <label className="text-xs font-bold text-slate-700">Pilih Anggota:</label>
          <div className="flex gap-2 w-full">
            <div className="relative w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Cari Nama/No..."
                value={searchBukuQuery}
                onChange={(e) => setSearchBukuQuery(e.target.value)}
                className="pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-full"
              />
            </div>
            <select
              value={selectedAnggotaId}
              onChange={(e) => setSelectedAnggotaId(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm flex-grow"
            >
              <option value="">-- Pilih Anggota --</option>
              {bukuData && !opsiAnggota.some((o) => o.id === bukuData.id) && (
                <option value={bukuData.id}>
                  {bukuData.noAnggota} - {bukuData.namaLengkap} ({bukuData.resort})
                </option>
              )}
              {opsiAnggota.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.noAnggota} - {a.namaLengkap} ({a.resort})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortBuku}
              onChange={(e) => setSortBuku(e.target.value as 'terlama' | 'terbaru')}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="terlama">Urut Waktu (Lama - Baru)</option>
              <option value="terbaru">Baru Saja Transaksi</option>
            </select>
          </div>
          <input
            type="month"
            value={filterBulanBuku}
            onChange={(e) => setFilterBulanBuku(e.target.value)}
            title="Filter Bulan & Tahun Mutasi"
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono"
          />
          {filterBulanBuku && (
            <button
              onClick={() => setFilterBulanBuku('')}
              className="text-xs text-red-600 font-bold"
            >
              Reset
            </button>
          )}
          {bukuData && (
            <button
              onClick={exportSatuAnggotaCSV}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-lg text-xs font-semibold"
            >
              <Download className="w-4 h-4" /> CSV
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow"
          >
            <Printer className="w-4 h-4" /> Cetak Buku
          </button>
        </div>
      </div>

      {/* LEMBAR BUKU SIMPANAN 7 KOLOM */}
      {loadingBuku ? (
        <div className="bg-white p-12 rounded-xl border border-slate-200 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" /> Memuat Buku Simpanan...
        </div>
      ) : bukuData ? (
        <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-400 print:shadow-none print:border-none text-slate-900 overflow-x-auto">
          <div className="mb-5">
            <div className="flex justify-between items-start">
              <div className="w-1/3" />
              <div className="w-1/3 text-center">
                <h2 className="text-lg font-bold tracking-widest underline underline-offset-4 uppercase">
                  BUKU - SIMPANAN ANGGOTA
                </h2>
                <p className="text-[11px] text-slate-600 mt-0.5">KOPERASI MULYA BUDI MANDIRI</p>
              </div>
              <div className="w-1/3 text-xs space-y-1 pl-8">
                <div className="flex">
                  <span className="w-32">No. Urut Simpanan</span>
                  <span className="font-mono font-bold">
                    : {String(bukuData.indexUrut).padStart(3, '0')}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-32">Nomor Anggota</span>
                  <span className="font-mono font-bold">: {bukuData.noAnggota}</span>
                </div>
              </div>
            </div>
            <div className="mt-4 text-xs space-y-1.5 max-w-md">
              <div className="flex">
                <span className="w-20 tracking-widest">Nama</span>
                <span className="font-bold uppercase">: {bukuData.namaLengkap}</span>
              </div>
              <div className="flex">
                <span className="w-20 tracking-widest">Alamat</span>
                <span>: {bukuData.alamat}</span>
              </div>
            </div>
          </div>

          <table className="w-full border-collapse border-2 border-slate-900 text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-20">
                  Tgl.
                </th>
                <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-20">
                  Nomor
                  <br />
                  Bukti
                </th>
                <th rowSpan={2} className="border border-slate-800 py-2 px-3 text-center">
                  U r a i a n
                </th>
                <th rowSpan={2} className="border border-slate-800 py-2 px-1.5 text-center w-8">
                  +
                  <br />-
                </th>
                <th colSpan={4} className="border border-slate-800 py-1 px-2 text-center tracking-widest">
                  S I M P A N A N
                </th>
                <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-28">
                  JUMLAH
                  <br />
                  SIMPANAN
                </th>
                <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-24">
                  Keterangan
                  <br />
                  <span className="text-[10px] font-normal">paraf Petugas</span>
                </th>
                <th colSpan={2} className="border border-slate-800 py-2 px-2 text-center print:hidden">
                  Aksi
                </th>
              </tr>
              <tr className="bg-slate-50 text-slate-900">
                <th className="border border-slate-800 py-1 px-2 text-center w-20">Pokok</th>
                <th className="border border-slate-800 py-1 px-2 text-center w-20">Wajib</th>
                <th className="border border-slate-800 py-1 px-2 text-center w-24">Sukarela</th>
                <th className="border border-slate-800 py-1 px-2 text-center w-20">Lain-lain</th>
                <th className="border border-slate-800 py-1 px-1 text-center w-12 print:hidden bg-slate-100">
                  Kuitansi / Edit
                </th>
                {role === 'ADMIN' && (
                  <th className="border border-slate-800 py-1 px-1 text-center w-12 print:hidden text-red-600 bg-red-50">
                    Hapus
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="font-mono text-[11px]">
              {bukuData.bukuTabungan.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center font-sans text-slate-400">
                    Tidak ada mutasi simpanan pada filter ini.
                  </td>
                </tr>
              ) : (
                bukuData.bukuTabungan.map((row, idx) => {
                  const r = parseRincianSimpanan(row)
                  const isPengurangan = row.debet > 0
                  const noBukti = `BKT-${String(idx + 1).padStart(3, '0')}`
                  let nominalKuitansi = row.kredit > 0 ? row.kredit : row.debet
                  if (row.sandi === 'ANGSURAN') {
                    const matchNominal = row.keterangan?.match(/Rp([\d\.]+)/)
                    if (matchNominal) nominalKuitansi = Number(matchNominal[1].replace(/\./g, ''))
                  }

                  return (
                    <tr key={row.id} className="border-b border-slate-400 hover:bg-slate-50">
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">
                        {new Date(row.tgl).toLocaleDateString('id-ID')}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">{noBukti}</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 font-sans">{r.uraian}</td>
                      <td
                        className={`border-x border-slate-800 py-1.5 px-1 text-center font-bold text-sm ${
                          isPengurangan ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {isPengurangan ? '-' : '+'}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">
                        {r.pokok > 0 ? r.pokok.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">
                        {r.wajib > 0 ? r.wajib.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">
                        {r.sukarela > 0 ? r.sukarela.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">
                        {r.lain > 0 ? r.lain.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right font-bold">
                        {row.saldo.toLocaleString('id-ID')}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center font-sans text-[10px] text-slate-500">
                        Paraf
                      </td>

                      <td className="border-x border-slate-800 py-1.5 px-1 text-center print:hidden font-sans">
                        <div className="flex flex-col gap-1 justify-center items-center">
                          <button
                            onClick={() =>
                              onOpenKuitansi({
                                noKuitansi: noBukti,
                                tanggal: new Date(row.tgl).toLocaleDateString('id-ID'),
                                namaAnggota: bukuData.namaLengkap,
                                noAnggota: bukuData.noAnggota,
                                jenisTransaksi:
                                  row.sandi === 'ANGSURAN'
                                    ? 'PEMBAYARAN ANGSURAN PINJAMAN'
                                    : isPengurangan
                                    ? 'PENGAMBILAN / PENARIKAN SIMPANAN'
                                    : 'SETORAN SIMPANAN ANGGOTA',
                                nominal: nominalKuitansi,
                                keterangan: row.keterangan,
                              })
                            }
                            className="inline-flex justify-center items-center bg-emerald-100 hover:bg-emerald-200 text-emerald-800 p-1.5 rounded"
                            title="Cetak Kuitansi"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                          </button>
                          {role === 'ADMIN' &&
                            row.sandi !== 'ANGSURAN' &&
                            row.sandi !== 'JASA_05' && (
                              <button
                                onClick={() =>
                                  setEditMutasiModal({
                                    id: row.id,
                                    tgl: new Date(row.tgl).toISOString().slice(0, 10),
                                    ket: r.uraian,
                                    kredit: row.kredit,
                                    debet: row.debet,
                                    anggotaId: bukuData.id,
                                  })
                                }
                                className="inline-flex justify-center items-center bg-amber-100 hover:bg-amber-200 text-amber-800 p-1.5 rounded"
                                title="Edit Mutasi Simpanan"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </td>

                      {role === 'ADMIN' && (
                        <td className="border-x border-slate-800 py-1.5 px-1 text-center print:hidden font-sans">
                          <form
                            action={async (formData) => {
                              setIsPending(true)
                              await hapusRiwayatSimpanan(formData)
                              showToast('Baris mutasi simpanan berhasil dihapus.', 'success')
                              setRefreshTick((n) => n + 1)
                              setIsPending(false)
                            }}
                          >
                            <input type="hidden" name="bukuTabunganId" value={row.id} />
                            <input type="hidden" name="anggotaId" value={bukuData.id} />
                            <button
                              type="submit"
                              disabled={isPending}
                              className="inline-flex justify-center items-center bg-red-50 hover:bg-red-200 text-red-600 p-1.5 rounded disabled:opacity-50"
                              title="Hapus Riwayat Ini"
                              onClick={(e) => {
                                if (
                                  row.sandi === 'AWAL' ||
                                  row.keterangan?.includes('Setoran Awal')
                                ) {
                                  alert(
                                    'Setoran Awal tidak dapat dihapus. Jika ingin mengubah nominal/tanggalnya, silakan klik tombol Edit (pensil kuning).'
                                  )
                                  e.preventDefault()
                                  return
                                }
                                if (
                                  !confirm(
                                    `Hapus mutasi simpanan: "${r.uraian}" ?\nMenghapus baris ini akan merubah saldo tabungan anggota.`
                                  )
                                )
                                  e.preventDefault()
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white p-8 rounded-xl text-center text-slate-400 border border-slate-200">
          Silakan pilih anggota terlebih dahulu.
        </div>
      )}

      {/* MODAL EDIT MUTASI SIMPANAN */}
      {editMutasiModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 border border-slate-300">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-amber-600" /> Edit Mutasi Simpanan
            </h3>
            <form
              action={async (formData) => {
                setIsPending(true)
                const res = await editMutasiTabungan(formData)
                if (res?.success) {
                  showToast(
                    'Mutasi simpanan berhasil diperbarui! Saldo dihitung ulang otomatis.',
                    'success'
                  )
                  setEditMutasiModal(null)
                  setRefreshTick((n) => n + 1)
                }
                setIsPending(false)
              }}
              className="space-y-4"
            >
              <input type="hidden" name="mutasiId" value={editMutasiModal.id} />
              <input type="hidden" name="anggotaId" value={editMutasiModal.anggotaId} />
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  name="tglBaru"
                  defaultValue={editMutasiModal.tgl}
                  required
                  className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Uraian / Keterangan
                </label>
                <input
                  type="text"
                  name="uraianBaru"
                  defaultValue={editMutasiModal.ket}
                  required
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1 text-emerald-700">
                    Kredit (Masuk)
                  </label>
                  <input
                    type="number"
                    name="kreditBaru"
                    defaultValue={editMutasiModal.kredit}
                    min={0}
                    required
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 text-red-700">
                    Debet (Keluar)
                  </label>
                  <input
                    type="number"
                    name="debetBaru"
                    defaultValue={editMutasiModal.debet}
                    min={0}
                    required
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditMutasiModal(null)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow disabled:opacity-50"
                >
                  {isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}