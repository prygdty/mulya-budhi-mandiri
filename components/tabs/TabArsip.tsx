'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Archive,
  Search,
  ArrowUpDown,
  FileText,
  Printer,
  X,
  Receipt,
  Trash2,
  Loader2,
  CheckCircle2,
  Edit2,
} from 'lucide-react'
import {
  hapusRiwayatPinjaman,
  hapusRiwayatAngsuran,
  editAngsuranLengkap,
} from '@/app/actions'
import {
  getPinjamanPaginated,
  getKartuAngsuranDetail,
} from '@/app/actions-query'
import {
  PaginationBar,
  type KuitansiData,
} from '@/components/shared/KoperasiHelpers'

export default function TabArsip({
  role,
  daftarResort,
  showToast,
  onOpenKuitansi,
  onPrintModalChange,
}: {
  role: 'ADMIN' | 'KETUA' | null
  daftarResort: string[]
  showToast: (msg: string, type?: 'success' | 'error') => void
  onOpenKuitansi: (data: KuitansiData) => void
  onPrintModalChange: (open: boolean) => void
}) {
  const [resort, setResort] = useState('')
  const [bulan, setBulan] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'terbaru' | 'terlama' | 'noAnggota'>('terbaru')
  const [page, setPage] = useState(1)
  const [refreshTick, setRefreshTick] = useState(0)
  const [isPending, setIsPending] = useState(false)

  const [data, setData] = useState<Awaited<ReturnType<typeof getPinjamanPaginated>> | null>(null)
  const [loading, setLoading] = useState(false)

  const [kartuModal, setKartuModal] = useState<any | null>(null)
  const [riwayatKartu, setRiwayatKartu] = useState<any[]>([])
  const [loadingKartu, setLoadingKartu] = useState(false)
  const [editAngsuranModal, setEditAngsuranModal] = useState<any | null>(null)

  useEffect(() => {
    onPrintModalChange(Boolean(kartuModal))
    return () => onPrintModalChange(false)
  }, [kartuModal, onPrintModalChange])

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true)
      getPinjamanPaginated({
        page,
        perPage: 50,
        resort,
        bulan,
        search,
        sort,
        filterStatus: 'Lunas',
        filterTenor: 'SEMUA',
      })
        .then(setData)
        .finally(() => setLoading(false))
    }, 250)
    return () => clearTimeout(t)
  }, [page, resort, bulan, search, sort, refreshTick])

  const bukaKartuPinjaman = useCallback(
    async (p: any) => {
      setKartuModal(p)
      setLoadingKartu(true)
      setRiwayatKartu([])
      try {
        const rows = await getKartuAngsuranDetail(p.id)
        setRiwayatKartu(rows)
      } catch {
        showToast('Gagal memuat riwayat kartu angsuran.', 'error')
      } finally {
        setLoadingKartu(false)
      }
    },
    [showToast]
  )

  return (
    <div className="space-y-5">
      {/* RINGKASAN ARSIP PINJAMAN LUNAS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800 text-white rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Total Berkas Arsip Lunas
            </span>
            <Archive className="w-5 h-5 text-emerald-400" />
          </div>
          <p className="text-2xl font-extrabold mt-2">
            {(data?.total ?? 0).toLocaleString('id-ID')}{' '}
            <span className="text-sm font-medium text-slate-300">Pinjaman</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {resort || 'Semua Resort'} {bulan ? `• Cair ${bulan}` : ''}
          </p>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Total Pokok Sudah Lunas
          </span>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2">
            Rp {(data?.totals.pokokAwal ?? 0).toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-1">
            Akumulasi pokok pinjaman yang telah diselesaikan
          </p>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
            Total Jasa Terbayar (Arsip)
          </span>
          <p className="text-2xl font-extrabold text-blue-700 mt-2">
            Rp {(data?.totals.jasaTerbayar ?? 0).toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-blue-700/80 mt-1">
            Total jasa masuk dari pinjaman yang sudah lunas
          </p>
        </div>
      </div>

      {/* TABEL ARSIP PINJAMAN LUNAS */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <div className="p-4 bg-slate-800 text-white flex flex-wrap justify-between items-center gap-3">
          <h3 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
            <Archive className="w-4 h-4 text-emerald-400" />
            Arsip Pinjaman Anggota (Sudah Lunas)
            {loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-300" />}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as any)
                  setPage(1)
                }}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none"
              >
                <option value="terbaru" className="bg-white text-slate-800">Baru Saja Cair</option>
                <option value="terlama" className="bg-white text-slate-800">Terlama Dicairkan</option>
                <option value="noAnggota" className="bg-white text-slate-800">Urut No Anggota</option>
              </select>
            </div>

            <input
              type="month"
              value={bulan}
              onChange={(e) => {
                setBulan(e.target.value)
                setPage(1)
              }}
              className="bg-slate-700 border border-slate-600 text-white rounded-lg px-2 py-1.5 text-xs font-mono"
            />
            {bulan && (
              <button
                onClick={() => {
                  setBulan('')
                  setPage(1)
                }}
                className="text-xs bg-red-600 px-2 py-1 rounded font-bold"
              >
                X
              </button>
            )}

            <select
              value={resort}
              onChange={(e) => {
                setResort(e.target.value)
                setPage(1)
              }}
              className="bg-slate-700 border border-slate-600 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="" className="bg-white text-slate-800">-- Semua Resort --</option>
              {daftarResort.map((r) => (
                <option key={r} value={r} className="bg-white text-slate-800">
                  {r}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-300 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Cari Nama / No..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-8 pr-3 py-1.5 bg-slate-700 border border-slate-600 text-white placeholder-slate-300 rounded-lg text-xs w-44"
              />
            </div>

            <span className="text-xs bg-emerald-700 px-3 py-1.5 rounded-full font-bold">
              {data?.total ?? 0} Lunas
            </span>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">Tgl Pinjam</th>
              <th className="py-3 px-4">Anggota</th>
              <th className="py-3 px-3 text-center">Resort</th>
              <th className="py-3 px-3 text-right">Pokok Pinjaman</th>
              <th className="py-3 px-3 text-right">Total Jasa Terbayar</th>
              <th className="py-3 px-3 text-center">Status</th>
              <th className="py-3 px-3 text-center">Kartu Riwayat</th>
              {role === 'ADMIN' && <th className="py-3 px-3 text-center text-red-600">Hapus</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  {loading
                    ? 'Memuat arsip pinjaman lunas...'
                    : 'Belum ada data pinjaman lunas pada filter ini.'}
                </td>
              </tr>
            ) : (
              data.rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 transition">
                  <td
                    className="py-3 px-4 font-mono text-xs text-slate-700 cursor-pointer"
                    onClick={() => bukaKartuPinjaman(p)}
                  >
                    {new Date(p.tglPencairan).toLocaleDateString('id-ID')}
                  </td>
                  <td
                    className="py-3 px-4 cursor-pointer"
                    onClick={() => bukaKartuPinjaman(p)}
                  >
                    <span className="font-bold text-slate-900 block">
                      {p.noAnggota} - {p.namaAnggota}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Tenor {p.tenorBulan} Bln ({p.bungaPersen}%) • {p.alamatAnggota || '-'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-200">
                      {p.resortAnggota}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                    Rp {p.jumlahPinjaman.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-blue-800 whitespace-nowrap">
                    Rp {p.jasaTerbayar.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> LUNAS
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => bukaKartuPinjaman(p)}
                      className="bg-slate-700 hover:bg-slate-800 text-white px-3 py-1 rounded text-xs font-semibold"
                    >
                      Buka Kartu
                    </button>
                  </td>
                  {role === 'ADMIN' && (
                    <td className="py-3 px-3 text-center">
                      <form
                        action={async (formData) => {
                          setIsPending(true)
                          const r: any = await hapusRiwayatPinjaman(formData)
                          if (r?.error) showToast(r.error, 'error')
                          else {
                            showToast('Arsip pinjaman berhasil dihapus.', 'success')
                            setRefreshTick((n) => n + 1)
                          }
                          setIsPending(false)
                        }}
                      >
                        <input type="hidden" name="pinjamanId" value={p.id} />
                        <button
                          type="submit"
                          disabled={isPending}
                          className="text-red-600 hover:bg-red-100 p-1.5 rounded disabled:opacity-50"
                          onClick={(e) => {
                            if (
                              !confirm(
                                'HAPUS ARSIP PINJAMAN LUNAS INI BESERTA SELURUH RIWAYAT ANGSURANNYA?'
                              )
                            )
                              e.preventDefault()
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </form>
                    </td>
                  )}
                </tr>
              ))
            )}

            {data && data.rows.length > 0 && (
              <tr className="bg-slate-200 font-extrabold text-slate-800 border-t-2 border-slate-400">
                <td colSpan={3} className="py-3 px-4 text-right uppercase">
                  Total Arsip (Filter):
                </td>
                <td className="py-3 px-3 text-right">
                  Rp {data.totals.pokokAwal.toLocaleString('id-ID')}
                </td>
                <td className="py-3 px-3 text-right text-blue-900">
                  Rp {data.totals.jasaTerbayar.toLocaleString('id-ID')}
                </td>
                <td colSpan={3} />
              </tr>
            )}
          </tbody>
        </table>

        <PaginationBar
          page={page}
          totalItems={data?.total ?? 0}
          perPage={50}
          onPageChange={setPage}
        />
      </div>

      {/* MODAL KARTU ANGSURAN ARSIP */}
      {kartuModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 md:p-6 print:static print:bg-white print:p-0 overflow-y-auto">
          <div className="bg-sky-50 rounded-2xl shadow-2xl max-w-6xl w-full p-5 md:p-8 border-2 border-sky-300 print:shadow-none print:border-2 print:border-slate-900 print:bg-white max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-sky-200 print:hidden">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
                <FileText className="w-5 h-5 text-sky-700" /> Arsip Kartu Angsuran (LUNAS)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-1.5 rounded-lg text-xs font-semibold shadow"
                >
                  <Printer className="w-4 h-4" /> Cetak Kartu
                </button>
                <button
                  onClick={() => setKartuModal(null)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 p-1.5 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b-2 border-slate-800 pb-4 mb-4 text-xs">
              <div className="space-y-1">
                <p className="font-bold text-sm uppercase text-slate-900">
                  KOPERASI SIMPAN PINJAM &ldquo;MULYA BUDI MANDIRI&rdquo;
                </p>
                <p className="text-slate-600">Alamat: Soko Bagelen, Purworejo • Arsip Pinjaman Lunas</p>
                <p className="text-slate-600">
                  Tenor: <strong>{kartuModal.tenorBulan} Bulan</strong> • Jasa:{' '}
                  <strong>{kartuModal.bungaPersen}% / bulan</strong>
                </p>
              </div>
              <div className="space-y-1.5 font-mono text-xs bg-white/80 p-3 rounded-lg border border-sky-200">
                <div className="flex">
                  <span className="w-28 font-bold">NAMA</span>
                  <span>: {kartuModal.namaAnggota} ({kartuModal.noAnggota})</span>
                </div>
                <div className="flex">
                  <span className="w-28 font-bold">ALAMAT</span>
                  <span>: {kartuModal.alamatAnggota || '-'}</span>
                </div>
                <div className="flex">
                  <span className="w-28 font-bold">TGL PINJAM</span>
                  <span>: {new Date(kartuModal.tglPencairan).toLocaleDateString('id-ID')}</span>
                </div>
                <div className="flex">
                  <span className="w-28 font-bold">PINJAMAN</span>
                  <span className="font-extrabold text-emerald-800">
                    : Rp {kartuModal.jumlahPinjaman.toLocaleString('id-ID')} (LUNAS)
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto bg-white border-2 border-slate-900">
              {loadingKartu ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Memuat riwayat angsuran...
                </div>
              ) : (
                <table className="w-full border-collapse text-[11px] font-mono">
                  <thead>
                    <tr className="bg-sky-100 text-slate-900 border-b-2 border-slate-900">
                      <th className="border border-slate-800 py-2 px-2 text-center">Tanggal</th>
                      <th className="border border-slate-800 py-2 px-2 text-right">Pokok</th>
                      <th className="border border-slate-800 py-2 px-2 text-right">Jasa</th>
                      <th className="border border-slate-800 py-2 px-2 text-right">Jumlah Setor</th>
                      <th className="border border-slate-800 py-2 px-2 text-center">Cicilan</th>
                      <th className="border border-slate-800 py-2 px-2 text-right">Sisa Pinjaman</th>
                      <th className="border border-slate-800 py-2 px-2 text-center">Tanda Tangan</th>
                      <th className="border border-slate-800 py-2 px-1 text-center print:hidden bg-slate-100">
                        Kuitansi / Edit
                      </th>
                      {role === 'ADMIN' && (
                        <th className="border border-slate-800 py-2 px-1 text-center print:hidden bg-red-50 text-red-700">
                          Hapus
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-slate-50 border-b border-slate-400">
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">
                        {new Date(kartuModal.tglPencairan).toLocaleDateString('id-ID')}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">Awal</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right font-bold">
                        {kartuModal.jumlahPinjaman.toLocaleString('id-ID')}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-1 text-center print:hidden">
                        <button
                          onClick={() =>
                            onOpenKuitansi({
                              noKuitansi: `KW-AWL-${kartuModal.id.slice(0, 5).toUpperCase()}`,
                              tanggal: new Date(kartuModal.tglPencairan).toLocaleDateString('id-ID'),
                              namaAnggota: kartuModal.namaAnggota,
                              noAnggota: kartuModal.noAnggota,
                              jenisTransaksi: 'PENCAIRAN PINJAMAN',
                              nominal: kartuModal.jumlahPinjaman,
                              keterangan: `Pencairan Pokok Pinjaman Tenor ${kartuModal.tenorBulan} Bulan (Jasa ${kartuModal.bungaPersen}%/bln).`,
                            })
                          }
                          className="inline-flex justify-center items-center bg-emerald-100 hover:bg-emerald-200 text-emerald-800 p-1.5 rounded"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      {role === 'ADMIN' && <td className="border-x border-slate-800 print:hidden bg-slate-50" />}
                    </tr>

                    {riwayatKartu.map((ang, idx) => {
                      const jumlahSetoran = (ang.bayarPokok || 0) + (ang.bayarJasa || 0)
                      const merah = Boolean(ang.isDanaTalangan)
                      return (
                        <tr key={ang.id} className="border-b border-slate-400 hover:bg-sky-50/50">
                          <td className="border-x border-slate-800 py-2 px-2 text-center">
                            {new Date(ang.tglBayar).toLocaleDateString('id-ID')}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right font-semibold">
                            {(ang.bayarPokok || 0) > 0
                              ? (ang.bayarPokok || 0).toLocaleString('id-ID')
                              : '-'}
                          </td>
                          <td
                            className={`border-x border-slate-800 py-2 px-2 text-right font-bold ${
                              merah ? 'text-red-600' : 'text-blue-800'
                            }`}
                          >
                            {(ang.bayarJasa || 0).toLocaleString('id-ID')}
                            {merah && (
                              <span className="block text-[9px] font-sans font-semibold text-red-600">
                                {ang.talanganLunas ? 'Talangan ✓' : 'Talangan'}
                              </span>
                            )}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right font-bold">
                            {jumlahSetoran.toLocaleString('id-ID')}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-center font-bold">
                            Ke-{idx + 1}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right font-extrabold">
                            {(ang.sisaPokok || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-center font-sans text-[10px]">
                            {ang.sudahTtd ? `✓ ${kartuModal.namaAnggota}` : '-'}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-1 text-center print:hidden font-sans bg-slate-50">
                            <div className="flex justify-center gap-1">
                              <button
                                onClick={() =>
                                  onOpenKuitansi({
                                    noKuitansi: `KW-ANG-${ang.id.slice(0, 5).toUpperCase()}`,
                                    tanggal: new Date(ang.tglBayar).toLocaleDateString('id-ID'),
                                    namaAnggota: kartuModal.namaAnggota,
                                    noAnggota: kartuModal.noAnggota,
                                    jenisTransaksi: `PEMBAYARAN ANGSURAN KE-${idx + 1}`,
                                    nominal: jumlahSetoran,
                                    keterangan: `Bayar Pokok Rp ${(ang.bayarPokok || 0).toLocaleString('id-ID')} + Jasa Rp ${(ang.bayarJasa || 0).toLocaleString('id-ID')}. Sisa Pokok: Rp ${(ang.sisaPokok || 0).toLocaleString('id-ID')}.`,
                                  })
                                }
                                className="bg-amber-100 hover:bg-amber-200 text-amber-900 p-1 rounded"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                              </button>
                              {role === 'ADMIN' && (
                                <button
                                  onClick={() =>
                                    setEditAngsuranModal({
                                      id: ang.id,
                                      pinjamanId: kartuModal.id,
                                      tgl: new Date(ang.tglBayar).toISOString().slice(0, 10),
                                      pokok: ang.bayarPokok,
                                      jasa: ang.bayarJasa,
                                      isDanaTalangan: Boolean(ang.isDanaTalangan),
                                    })
                                  }
                                  className="bg-blue-100 hover:bg-blue-200 text-blue-800 p-1 rounded"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          {role === 'ADMIN' && (
                            <td className="border-x border-slate-800 py-2 px-1 text-center print:hidden bg-slate-50">
                              <form
                                action={async (formData) => {
                                  setIsPending(true)
                                  await hapusRiwayatAngsuran(formData)
                                  showToast('Riwayat angsuran dihapus (status pinjaman dihitung ulang).', 'success')
                                  setKartuModal(null)
                                  setRefreshTick((n) => n + 1)
                                  setIsPending(false)
                                }}
                              >
                                <input type="hidden" name="angsuranId" value={ang.id} />
                                <input type="hidden" name="pinjamanId" value={kartuModal.id} />
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="bg-red-50 hover:bg-red-200 text-red-600 p-1 rounded disabled:opacity-50"
                                  onClick={(e) => {
                                    if (!confirm('Hapus angsuran ini? Jika pokok masih tersisa, pinjaman akan kembali Aktif.'))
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
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex justify-end print:hidden">
              <button
                onClick={() => setKartuModal(null)}
                className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-1.5 rounded-lg text-xs font-semibold"
              >
                Tutup Kartu Arsip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT ANGSURAN ARSIP */}
      {editAngsuranModal && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 border border-slate-300">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-amber-600" /> Edit Riwayat Angsuran
            </h3>
            <form
              action={async (formData) => {
                setIsPending(true)
                const res = await editAngsuranLengkap(formData)
                if (res?.success) {
                  showToast('Angsuran berhasil diubah!', 'success')
                  setEditAngsuranModal(null)
                  setKartuModal(null)
                  setRefreshTick((n) => n + 1)
                }
                setIsPending(false)
              }}
              className="space-y-4"
            >
              <input type="hidden" name="angsuranId" value={editAngsuranModal.id} />
              <input type="hidden" name="pinjamanId" value={editAngsuranModal.pinjamanId} />
              <div>
                <label className="block text-xs font-bold mb-1">Tanggal Bayar</label>
                <input
                  type="date"
                  name="tglBaru"
                  defaultValue={editAngsuranModal.tgl}
                  required
                  className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Pokok (Rp)</label>
                  <input
                    type="number"
                    name="pokokBaru"
                    defaultValue={editAngsuranModal.isDanaTalangan ? 0 : editAngsuranModal.pokok}
                    readOnly={editAngsuranModal.isDanaTalangan}
                    min={0}
                    required
                    className={`w-full border rounded-lg px-3 py-2 text-sm ${
                      editAngsuranModal.isDanaTalangan
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : ''
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Jasa (Rp)</label>
                  <input
                    type="number"
                    name="jasaBaru"
                    defaultValue={editAngsuranModal.jasa}
                    min={editAngsuranModal.isDanaTalangan ? 1 : 0}
                    required
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditAngsuranModal(null)}
                  className="bg-slate-100 px-4 py-2 rounded-lg text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-semibold"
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