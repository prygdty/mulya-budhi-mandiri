'use client'

import React, { useState, useEffect } from 'react'
import {
  UserPlus,
  Search,
  FileSpreadsheet,
  Eye,
  Edit2,
  Trash2,
  RotateCcw,
  ArrowUpDown,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import {
  tambahAnggota,
  ubahStatusAnggota,
  hapusAnggotaPermanen,
  editAnggotaLengkap,
} from '@/app/actions'
import {
  getRingkasanResortServer,
  getAnggotaPaginated,
  getExportSemuaAnggotaCSVData,
  getBukuTabunganSatuAnggota,
} from '@/app/actions-query'
import {
  PaginationBar,
  parseRincianSimpanan,
} from '@/components/shared/KoperasiHelpers'

export default function TabAnggota({
  role,
  daftarResort,
  onTambahResort,
  onBukaBuku,
  showToast,
}: {
  role: 'ADMIN' | 'KETUA' | null
  daftarResort: string[]
  onTambahResort: (namaResort: string) => void
  onBukaBuku: (anggotaId: string) => void
  showToast: (msg: string, type?: 'success' | 'error') => void
}) {
  const [isPending, setIsPending] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  // Ringkasan per resort
  const [ringkasanResort, setRingkasanResort] = useState<
    Awaited<ReturnType<typeof getRingkasanResortServer>>
  >([])
  const [loadingResort, setLoadingResort] = useState(false)
  const [inputResortBaru, setInputResortBaru] = useState('')

  // Filter, sorting, & paginasi tabel anggota
  const [tampilkanAnggota, setTampilkanAnggota] = useState<'Aktif' | 'Keluar'>('Aktif')
  const [selectedResortFilter, setSelectedResortFilter] = useState<string | null>(null)
  const [sortAnggota, setSortAnggota] = useState<'noAnggota' | 'terbaru'>('noAnggota')
  const [filterBulanAnggota, setFilterBulanAnggota] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [pageAnggota, setPageAnggota] = useState(1)

  const [dataAnggota, setDataAnggota] = useState<
    Awaited<ReturnType<typeof getAnggotaPaginated>> | null
  >(null)
  const [loadingTabel, setLoadingTabel] = useState(false)
  const [exportingCsv, setExportingCsv] = useState(false)

  // Modals
  const [detailAnggotaModal, setDetailAnggotaModal] = useState<any | null>(null)
  const [editAnggotaModal, setEditAnggotaModal] = useState<any | null>(null)

  // Fetch ringkasan per resort
  useEffect(() => {
    let aktif = true
    setLoadingResort(true)
    getRingkasanResortServer()
      .then((res) => {
        if (aktif) setRingkasanResort(res)
      })
      .finally(() => {
        if (aktif) setLoadingResort(false)
      })
    return () => {
      aktif = false
    }
  }, [refreshTick])

  // Fetch tabel anggota berhalaman (debounce 250ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setLoadingTabel(true)
      getAnggotaPaginated({
        page: pageAnggota,
        perPage: 50,
        status: tampilkanAnggota,
        resort: selectedResortFilter || '',
        bulan: filterBulanAnggota,
        search: searchQuery,
        sort: sortAnggota,
      })
        .then(setDataAnggota)
        .finally(() => setLoadingTabel(false))
    }, 250)
    return () => clearTimeout(t)
  }, [
    pageAnggota,
    tampilkanAnggota,
    selectedResortFilter,
    filterBulanAnggota,
    searchQuery,
    sortAnggota,
    refreshTick,
  ])

  const handleTambahResortKlik = () => {
    if (!inputResortBaru.trim()) return
    onTambahResort(inputResortBaru)
    setInputResortBaru('')
  }

  // Export CSV semua anggota (ON-DEMAND)
  const exportSemuaAnggotaCSV = async () => {
    setExportingCsv(true)
    try {
      const semua = await getExportSemuaAnggotaCSVData()
      const headers = [
        'No Anggota',
        'Nama Lengkap',
        'No KTP',
        'Alamat',
        'Resort',
        'Status',
        'Simpanan Pokok (Rp)',
        'Simpanan Wajib (Rp)',
        'Simpanan Sukarela Jasa 0,5% (Rp)',
        'Jumlah Simpanan (Rp)',
        'Sisa Pokok Pinjaman (Rp)',
        'Jasa Pinjaman Terbayar (Rp)',
      ]
      const rows = semua.map((a) => {
        const sisaPokok = a.pinjaman
          .filter((p) => p.status === 'Aktif')
          .reduce((sum, p) => sum + p.sisaPinjaman, 0)
        const jasaPaid = a.pinjaman.reduce((sum, p) => sum + (p.jasaTerbayar || 0), 0)
        return [
          `"${a.noAnggota}"`,
          `"${a.namaLengkap}"`,
          `"${a.noKtp}"`,
          `"${a.alamat}"`,
          `"${a.resort}"`,
          `"${a.statusAnggota}"`,
          a.simpananPokok,
          a.simpananWajib,
          a.simpananSukarela,
          a.simpananPokok + a.simpananWajib + a.simpananSukarela,
          sisaPokok,
          jasaPaid,
        ]
      })
      const csvContent =
        'data:text/csv;charset=utf-8,\uFEFF' +
        [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n')
      const link = document.createElement('a')
      link.setAttribute('href', encodeURI(csvContent))
      link.setAttribute(
        'download',
        `Rekap_Koperasi_Mulya_Budi_Mandiri_${new Date().toISOString().slice(0, 10)}.csv`
      )
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      showToast('File CSV rekap anggota berhasil diunduh.', 'success')
    } catch {
      showToast('Gagal mengunduh CSV rekap anggota.', 'error')
    } finally {
      setExportingCsv(false)
    }
  }

  // Export CSV 1 anggota (ON-DEMAND tarik bukuTabungan milik 1 orang saja)
  const exportSatuAnggotaCSV = async (anggotaId: string) => {
    try {
      const agt = await getBukuTabunganSatuAnggota(anggotaId, '', 'terlama')
      if (!agt) {
        showToast('Data anggota tidak ditemukan.', 'error')
        return
      }
      const totalSimpanan = agt.simpananPokok + agt.simpananWajib + agt.simpananSukarela
      const sisaPokok = agt.pinjaman.reduce((sum, p) => sum + p.sisaPinjaman, 0)

      const headerBuku = [
        'BUKU - SIMPANAN ANGGOTA KOPERASI MULYA BUDI MANDIRI',
        '',
        '',
        '',
        '',
        '',
        '',
        `Nomor Anggota:,${agt.noAnggota}`,
      ]
      const infoAnggota = [
        `Nama:,${agt.namaLengkap}`,
        `Alamat:,${agt.alamat}`,
        `Total Simpanan:,${totalSimpanan}`,
        `Sisa Pokok Pinjaman:,${sisaPokok}`,
        '',
        'Tgl.,Nomor Bukti,Uraian,+/-,,Simpanan Pokok,Simpanan Wajib,Simpanan Sukarela,Simpanan Lain-lain,JUMLAH SIMPANAN,Keterangan paraf Petugas',
      ]
      const mutasiRows = agt.bukuTabungan.map((row, idx) => {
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
      link.setAttribute('download', `Buku_Simpanan_${agt.noAnggota}_${agt.namaLengkap}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      showToast(`CSV Buku Simpanan ${agt.namaLengkap} diunduh.`, 'success')
    } catch {
      showToast('Gagal mengunduh CSV anggota.', 'error')
    }
  }

  return (
    <div className="space-y-8">
      {/* RINGKASAN GLOBAL PER RESORT */}
      <div>
        <div className="flex flex-wrap justify-between items-end gap-3 mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              Ringkasan Global Per Resort
              {loadingResort && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Klik pada salah satu resort di bawah untuk melihat daftar anggota spesifik di resort tersebut.
            </p>
          </div>
          {selectedResortFilter && (
            <button
              onClick={() => {
                setSelectedResortFilter(null)
                setPageAnggota(1)
              }}
              className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition"
            >
              Tampilkan Semua Resort
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ringkasanResort.map((r) => (
            <div
              key={r.resortName}
              onClick={() => {
                setSelectedResortFilter(r.resortName)
                setPageAnggota(1)
              }}
              className={`p-5 rounded-xl border-2 transition cursor-pointer shadow-sm ${
                selectedResortFilter === r.resortName
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-slate-50'
              }`}
            >
              <div className="flex justify-between items-center border-b border-slate-200 pb-3 mb-3">
                <h3 className="font-extrabold text-lg text-slate-800">{r.resortName}</h3>
                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
                  {r.jumlahAnggota} Orang
                </span>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Kas Simpanan:</span>
                  <strong className="text-emerald-700">
                    Rp {r.totalSimpanan.toLocaleString('id-ID')}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Sisa Pokok Hutang:</span>
                  <strong className="text-amber-700">
                    Rp {r.totalSisaPokok.toLocaleString('id-ID')}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Peminjam Aktif:</span>
                  <strong>{r.totalPeminjam} Orang</strong>
                </div>
                <div className="pt-2 border-t border-slate-100 mt-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Total Jasa (Estimasi Lunas):</span>
                    <strong className="text-slate-800">
                      Rp {r.targetJasa.toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Tagihan Jasa / Bln:</span>
                    <strong className="text-blue-700">
                      Rp {r.tagihanJasaBln.toLocaleString('id-ID')}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* FORM PENDAFTARAN ANGGOTA BARU */}
      {role === 'ADMIN' && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-700" /> Pendaftaran Anggota Baru
          </h2>
          <form
            action={async (formData) => {
              setIsPending(true)
              const res = await tambahAnggota(formData)
              if (res?.error) showToast(res.error, 'error')
              else {
                showToast('Sukses! Anggota baru berhasil didaftarkan.', 'success')
                setRefreshTick((n) => n + 1)
              }
              setIsPending(false)
            }}
            className="grid grid-cols-1 md:grid-cols-6 gap-4"
          >
            <input
              type="text"
              name="noAnggota"
              placeholder="No Anggota (Mis: 01)"
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              name="namaLengkap"
              placeholder="Nama Lengkap"
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              name="noKtp"
              placeholder="Nomor KTP (NIK)"
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="text"
              name="alamat"
              placeholder="Alamat Lengkap"
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <select
              name="resort"
              required
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-emerald-800"
            >
              {daftarResort.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="number"
              name="simpananSukarela"
              placeholder="Sukarela Awal (Rp)"
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />

            <div className="md:col-span-6 flex flex-wrap justify-between items-start gap-4 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200 w-full md:w-auto">
                <input
                  type="text"
                  value={inputResortBaru}
                  onChange={(e) => setInputResortBaru(e.target.value)}
                  placeholder="Ketik Resort Baru..."
                  className="text-xs px-2 py-1.5 border rounded w-36"
                />
                <button
                  type="button"
                  onClick={handleTambahResortKlik}
                  className="bg-slate-200 hover:bg-slate-300 px-3 py-1.5 text-xs font-semibold rounded"
                >
                  Tambah ke Daftar
                </button>
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="bg-emerald-700 hover:bg-emerald-800 text-white px-6 py-2.5 rounded-lg text-sm font-semibold w-full md:w-auto disabled:opacity-50"
              >
                {isPending ? 'Memproses Pendaftaran...' : '+ Daftarkan Anggota Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BAR FILTER & SORTING TABEL ANGGOTA */}
      <div className="flex flex-wrap justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            Tabel Anggota {selectedResortFilter ? `di ${selectedResortFilter}` : '& Simpanan'}
            {loadingTabel && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
          </h3>
          <div className="flex bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => {
                setTampilkanAnggota('Aktif')
                setPageAnggota(1)
              }}
              className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                tampilkanAnggota === 'Aktif'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Anggota Aktif
            </button>
            <button
              onClick={() => {
                setTampilkanAnggota('Keluar')
                setPageAnggota(1)
              }}
              className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                tampilkanAnggota === 'Keluar'
                  ? 'bg-red-50 text-red-700 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Anggota Keluar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortAnggota}
              onChange={(e) => {
                setSortAnggota(e.target.value as 'noAnggota' | 'terbaru')
                setPageAnggota(1)
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="noAnggota">Urut No Anggota</option>
              <option value="terbaru">Baru Saja Masuk</option>
            </select>
          </div>
          <input
            type="month"
            value={filterBulanAnggota}
            onChange={(e) => {
              setFilterBulanAnggota(e.target.value)
              setPageAnggota(1)
            }}
            title="Filter Bulan & Tahun Masuk"
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-700"
          />
          {filterBulanAnggota && (
            <button
              onClick={() => {
                setFilterBulanAnggota('')
                setPageAnggota(1)
              }}
              className="text-xs text-red-600 hover:underline font-semibold"
            >
              Reset Bulan
            </button>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              placeholder="Cari Nama / No Anggota..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPageAnggota(1)
              }}
              className="pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm w-56 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            onClick={exportSemuaAnggotaCSV}
            disabled={exportingCsv}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exportingCsv ? 'Menyiapkan...' : 'Unduh CSV'}
          </button>
        </div>
      </div>

      {/* TABEL ANGGOTA PAGINASI SERVER */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">No Anggota</th>
              <th className="py-3 px-4">Nama Lengkap</th>
              <th className="py-3 px-4 text-center">Resort</th>
              <th className="py-3 px-4 text-right">Total Simpanan</th>
              <th className="py-3 px-4 text-right bg-amber-50">Pokok Pinjaman</th>
              <th className="py-3 px-4 text-right bg-blue-50">Jasa Pinjaman</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!dataAnggota || dataAnggota.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  {loadingTabel
                    ? 'Memuat daftar anggota...'
                    : 'Belum ada anggota di kategori / pencarian ini.'}
                </td>
              </tr>
            ) : (
              dataAnggota.rows.map((a) => {
                const totalSimpanan = a.simpananPokok + a.simpananWajib + a.simpananSukarela
                const sisaPokokPinjaman = a.pinjaman
                  .filter((p) => p.status === 'Aktif')
                  .reduce((sum, p) => sum + p.sisaPinjaman, 0)
                const totalJasaPinjamanTerbayar = a.pinjaman.reduce(
                  (sum, p) => sum + (p.jasaTerbayar || 0),
                  0
                )
                const jasaBulananAktif = a.pinjaman
                  .filter((p) => p.status === 'Aktif')
                  .reduce((sum, p) => sum + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)), 0)

                return (
                  <tr
                    key={a.id}
                    className={
                      a.statusAnggota === 'Keluar'
                        ? 'bg-red-50/40'
                        : 'hover:bg-emerald-50/40 transition'
                    }
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                      {a.noAnggota}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => setDetailAnggotaModal(a)}
                        className="font-bold text-emerald-800 hover:text-emerald-600 underline decoration-dotted text-left flex items-center gap-1.5"
                      >
                        {a.namaLengkap} <Eye className="w-3.5 h-3.5 inline" />
                      </button>
                      <span className="block text-[10px] text-slate-500 mt-0.5">{a.alamat}</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[11px] font-bold border border-emerald-200">
                        {a.resort}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                      Rp {totalSimpanan.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-amber-700 bg-amber-50/40 whitespace-nowrap">
                      {sisaPokokPinjaman > 0
                        ? `Rp ${sisaPokokPinjaman.toLocaleString('id-ID')}`
                        : 'Rp 0'}
                    </td>
                    <td className="py-3 px-4 text-right bg-blue-50/40 text-blue-700 font-bold whitespace-nowrap">
                      Rp {totalJasaPinjamanTerbayar.toLocaleString('id-ID')}
                      {sisaPokokPinjaman > 0 && (
                        <div className="text-[11px] font-normal text-slate-500">
                          Tagihan/bln: Rp {jasaBulananAktif.toLocaleString('id-ID')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <div className="flex gap-1.5 w-full">
                          <button
                            onClick={() => onBukaBuku(a.id)}
                            className="w-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-2.5 py-1 rounded text-xs font-semibold"
                          >
                            Buku
                          </button>
                          <button
                            onClick={() => exportSatuAnggotaCSV(a.id)}
                            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded text-xs font-semibold"
                          >
                            CSV
                          </button>
                          {role === 'ADMIN' && (
                            <button
                              onClick={() => setEditAnggotaModal(a)}
                              className="bg-amber-100 hover:bg-amber-200 text-amber-800 px-2 py-1 rounded transition"
                              title="Edit Data Anggota"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {role === 'ADMIN' && (
                          <div className="w-full">
                            {a.statusAnggota === 'Aktif' ? (
                              <form
                                action={async (formData) => {
                                  setIsPending(true)
                                  await ubahStatusAnggota(formData)
                                  showToast(
                                    `Anggota ${a.namaLengkap} dipindahkan ke daftar Keluar.`,
                                    'success'
                                  )
                                  setRefreshTick((n) => n + 1)
                                  setIsPending(false)
                                }}
                                className="mt-1 w-full"
                              >
                                <input type="hidden" name="anggotaId" value={a.id} />
                                <input type="hidden" name="statusBaru" value="Keluar" />
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="w-full inline-flex justify-center items-center gap-1 bg-red-100 hover:bg-red-200 text-red-800 px-2 py-1 rounded text-xs font-semibold disabled:opacity-50"
                                  onClick={(e) => {
                                    if (sisaPokokPinjaman > 0) {
                                      if (
                                        !confirm(
                                          `PERINGATAN! Anggota ini masih memiliki hutang Rp ${sisaPokokPinjaman.toLocaleString('id-ID')}. Tetap keluarkan?`
                                        )
                                      )
                                        e.preventDefault()
                                    } else if (
                                      !confirm(
                                        'Keluarkan anggota ini dari daftar aktif? (Riwayat tabungan tetap aman)'
                                      )
                                    ) {
                                      e.preventDefault()
                                    }
                                  }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Keluarkan
                                </button>
                              </form>
                            ) : (
                              <div className="flex flex-col gap-1 w-full mt-1">
                                <form
                                  action={async (formData) => {
                                    setIsPending(true)
                                    await ubahStatusAnggota(formData)
                                    showToast(
                                      `Anggota ${a.namaLengkap} berhasil dipulihkan ke Aktif.`,
                                      'success'
                                    )
                                    setRefreshTick((n) => n + 1)
                                    setIsPending(false)
                                  }}
                                  className="w-full"
                                >
                                  <input type="hidden" name="anggotaId" value={a.id} />
                                  <input type="hidden" name="statusBaru" value="Aktif" />
                                  <button
                                    type="submit"
                                    disabled={isPending}
                                    className="w-full inline-flex justify-center items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded text-xs font-semibold disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Pulihkan ke Aktif
                                  </button>
                                </form>
                                <form
                                  action={async (formData) => {
                                    setIsPending(true)
                                    await hapusAnggotaPermanen(formData)
                                    showToast(
                                      `Data anggota ${a.namaLengkap} telah dihapus permanen.`,
                                      'success'
                                    )
                                    setRefreshTick((n) => n + 1)
                                    setIsPending(false)
                                  }}
                                  className="w-full"
                                >
                                  <input type="hidden" name="anggotaId" value={a.id} />
                                  <button
                                    type="submit"
                                    disabled={isPending}
                                    className="w-full inline-flex justify-center items-center gap-1 bg-red-600 hover:bg-red-700 text-white px-2 py-1 rounded text-xs font-semibold shadow-sm disabled:opacity-50"
                                    onClick={(e) => {
                                      if (
                                        !confirm(
                                          'HAPUS PERMANEN? Seluruh data riwayat simpanan dan pinjaman anggota ini akan musnah selamanya. Lanjutkan?'
                                        )
                                      )
                                        e.preventDefault()
                                    }}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Hapus Permanen
                                  </button>
                                </form>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <PaginationBar
          page={pageAnggota}
          totalItems={dataAnggota?.total ?? 0}
          perPage={50}
          onPageChange={setPageAnggota}
        />
      </div>

      {/* MODAL EDIT DATA ANGGOTA */}
      {editAnggotaModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-300">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-amber-600" /> Edit Data Anggota
            </h3>
            <form
              action={async (formData) => {
                setIsPending(true)
                const res = await editAnggotaLengkap(formData)
                if (res?.error) showToast(res.error, 'error')
                else {
                  showToast('Data anggota berhasil diperbarui!', 'success')
                  setEditAnggotaModal(null)
                  setRefreshTick((n) => n + 1)
                }
                setIsPending(false)
              }}
              className="space-y-3"
            >
              <input type="hidden" name="anggotaId" value={editAnggotaModal.id} />
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">No Anggota</label>
                <input
                  type="text"
                  name="noAnggota"
                  defaultValue={editAnggotaModal.noAnggota}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  name="namaLengkap"
                  defaultValue={editAnggotaModal.namaLengkap}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">No KTP (NIK)</label>
                <input
                  type="text"
                  name="noKtp"
                  defaultValue={editAnggotaModal.noKtp}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Alamat</label>
                <input
                  type="text"
                  name="alamat"
                  defaultValue={editAnggotaModal.alamat}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Resort</label>
                <select
                  name="resort"
                  defaultValue={editAnggotaModal.resort}
                  required
                  className="w-full border rounded px-3 py-2 text-sm font-bold text-emerald-800"
                >
                  {daftarResort.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditAnggotaModal(null)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow disabled:opacity-50"
                >
                  {isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POP-UP DETAIL ANGGOTA */}
      {detailAnggotaModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full overflow-hidden border border-slate-200">
            <div className="bg-emerald-800 text-white px-6 py-4 flex justify-between items-center">
              <div>
                <span className="text-xs uppercase tracking-wider bg-emerald-950/60 px-2.5 py-0.5 rounded text-emerald-200 font-mono">
                  {detailAnggotaModal.noAnggota}
                </span>
                <h3 className="text-xl font-bold mt-1">{detailAnggotaModal.namaLengkap}</h3>
                <p className="text-xs text-emerald-200">Alamat: {detailAnggotaModal.alamat}</p>
              </div>
              <button
                onClick={() => setDetailAnggotaModal(null)}
                className="text-emerald-200 hover:text-white p-1 rounded-lg"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-emerald-800">
                      Jumlah Simpanan Dimiliki
                    </span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                    Rp{' '}
                    {(
                      detailAnggotaModal.simpananPokok +
                      detailAnggotaModal.simpananWajib +
                      detailAnggotaModal.simpananSukarela
                    ).toLocaleString('id-ID')}
                  </p>
                  <div className="mt-3 pt-2 border-t border-emerald-200 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span>Simpanan Pokok:</span>
                      <span className="font-semibold">
                        Rp {detailAnggotaModal.simpananPokok.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Simpanan Wajib:</span>
                      <span className="font-semibold">
                        Rp {detailAnggotaModal.simpananWajib.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex justify-between text-blue-800 font-bold">
                      <span>Simpanan Sukarela (0,5%):</span>
                      <span>Rp {detailAnggotaModal.simpananSukarela.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                </div>

                {(() => {
                  const totalSisaPokok = detailAnggotaModal.pinjaman
                    .filter((p: any) => p.status === 'Aktif')
                    .reduce((acc: number, p: any) => acc + p.sisaPinjaman, 0)
                  const totalJasaMasuk = detailAnggotaModal.pinjaman.reduce(
                    (acc: number, p: any) => acc + (p.jasaTerbayar || 0),
                    0
                  )
                  return (
                    <div
                      className={`rounded-xl p-4 border ${
                        totalSisaPokok > 0
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase text-amber-900">
                          Sisa Pokok Hutang
                        </span>
                        <AlertCircle
                          className={`w-5 h-5 ${
                            totalSisaPokok > 0 ? 'text-amber-600' : 'text-slate-400'
                          }`}
                        />
                      </div>
                      <p className="text-2xl font-extrabold text-amber-700 mt-1">
                        Rp {totalSisaPokok.toLocaleString('id-ID')}
                      </p>
                      <div className="mt-3 pt-2 border-t border-amber-200 text-xs space-y-1">
                        <div className="flex justify-between text-blue-800 font-semibold">
                          <span>Jasa Sudah Dibayar:</span>
                          <span>Rp {totalJasaMasuk.toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between mt-1">
                          <span>Sistem Bunga:</span>
                          <span className="font-bold">Bunga Putus</span>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                <button
                  onClick={() => exportSatuAnggotaCSV(detailAnggotaModal.id)}
                  className="flex items-center gap-2 bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold"
                >
                  <Download className="w-4 h-4" /> Unduh CSV Anggota Ini
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const id = detailAnggotaModal.id
                      setDetailAnggotaModal(null)
                      onBukaBuku(id)
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2 rounded-lg text-xs font-semibold"
                  >
                    Lihat Buku Simpanan
                  </button>
                  <button
                    onClick={() => setDetailAnggotaModal(null)}
                    className="bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-semibold"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}