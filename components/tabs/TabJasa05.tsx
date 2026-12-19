'use client'

import React, { useState, useEffect } from 'react'
import {
  ArrowUpDown,
  Search,
  Sparkles,
  Plus,
  MinusCircle,
  Loader2,
} from 'lucide-react'
import {
  prosesBungaSukarelaBulanan,
  tambahJasaSatuAnggota,
  hapusJasaSatuAnggota,
} from '@/app/actions'
import { getTabelJasa05Paginated } from '@/app/actions-query'
import { PaginationBar } from '@/components/shared/KoperasiHelpers'

export default function TabJasa05({
  role,
  daftarResort,
  showToast,
  onBukaBuku,
}: {
  role: 'ADMIN' | 'KETUA' | null
  daftarResort: string[]
  showToast: (msg: string, type?: 'success' | 'error') => void
  onBukaBuku: (anggotaId: string) => void
}) {
  const [sortJasa, setSortJasa] = useState<'noAnggota' | 'terbaru'>('noAnggota')
  const [filterBulanJasa, setFilterBulanJasa] = useState('')
  const [searchJasaQuery, setSearchJasaQuery] = useState('')
  const [resortJasaTabelForm, setResortJasaTabelForm] = useState('')
  const [pageJasa, setPageJasa] = useState(1)
  const [refreshTick, setRefreshTick] = useState(0)

  const [dataJasa, setDataJasa] = useState<
    Awaited<ReturnType<typeof getTabelJasa05Paginated>> | null
  >(null)
  const [loading, setLoading] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [loadingAksiJasa, setLoadingAksiJasa] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true)
      getTabelJasa05Paginated({
        page: pageJasa,
        perPage: 30,
        resort: resortJasaTabelForm,
        bulan: filterBulanJasa,
        search: searchJasaQuery,
        sort: sortJasa,
      })
        .then(setDataJasa)
        .finally(() => setLoading(false))
    }, 250)
    return () => clearTimeout(t)
  }, [pageJasa, resortJasaTabelForm, filterBulanJasa, searchJasaQuery, sortJasa, refreshTick])

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            Buku Tabel Simpanan Sukarela (Berjasa 0,5% / Bulan)
            {loading && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortJasa}
              onChange={(e) => {
                setSortJasa(e.target.value as 'noAnggota' | 'terbaru')
                setPageJasa(1)
              }}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="noAnggota">Urut No Anggota</option>
              <option value="terbaru">Baru Saja Masuk</option>
            </select>
          </div>
          <input
            type="month"
            value={filterBulanJasa}
            onChange={(e) => {
              setFilterBulanJasa(e.target.value)
              setPageJasa(1)
            }}
            title="Filter Bulan & Tahun Mutasi Sukarela"
            className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono"
          />
          {filterBulanJasa && (
            <button
              onClick={() => {
                setFilterBulanJasa('')
                setPageJasa(1)
              }}
              className="text-xs text-red-600 font-bold"
            >
              Reset
            </button>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari Nama/No..."
              value={searchJasaQuery}
              onChange={(e) => {
                setSearchJasaQuery(e.target.value)
                setPageJasa(1)
              }}
              className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-full md:w-44 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={resortJasaTabelForm}
            onChange={(e) => {
              setResortJasaTabelForm(e.target.value)
              setPageJasa(1)
            }}
            className="w-full md:w-44 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700 font-semibold"
          >
            <option value="">-- Semua Resort --</option>
            {daftarResort.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        {role === 'ADMIN' && (
          <form
            action={async () => {
              setIsPending(true)
              await prosesBungaSukarelaBulanan()
              showToast('Jasa 0,5% bulanan berhasil dibagikan ke seluruh anggota aktif!', 'success')
              setRefreshTick((n) => n + 1)
              setIsPending(false)
            }}
            className="w-full md:w-auto"
          >
            <button
              type="submit"
              disabled={isPending}
              onClick={(e) => {
                if (!confirm('Bagikan jasa 0,5% bulan ini ke seluruh anggota aktif?'))
                  e.preventDefault()
              }}
              className="w-full md:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-lg text-xs shadow transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {isPending ? 'Memproses Jasa...' : 'Tambahkan Jasa +0,5% Bulan Ini'}
            </button>
          </form>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border-2 border-slate-400 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-500 text-slate-800">
              <th className="border-r border-slate-400 py-3 px-4 w-56">No &amp; Nama Anggota</th>
              <th className="border-r border-slate-400 py-3 px-4 w-32 text-center">Resort</th>
              <th className="border-r border-slate-400 py-3 px-4 w-44 text-right">
                Saldo Simpanan (Rp)
              </th>
              <th className="border-r border-slate-400 py-3 px-4 w-36 text-right bg-blue-50 text-blue-900">
                Jasa 0,5% / Bln
              </th>
              <th className="py-3 px-4">Catatan Mutasi Tanggal &amp; Saldo Akhir</th>
              {role === 'ADMIN' && (
                <th className="py-3 px-4 text-center w-36 print:hidden">Aksi Manual</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 font-mono text-xs">
            {!dataJasa || dataJasa.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center font-sans text-slate-400">
                  {loading ? 'Memuat data jasa 0,5%...' : 'Tidak ada data anggota.'}
                </td>
              </tr>
            ) : (
              dataJasa.rows.map((a) => {
                const jasaBulanan = Math.round(a.simpananSukarela * 0.005)
                const mutasiSukarela = a.bukuTabungan.filter(
                  (m) =>
                    m.sandi !== 'WAJIB' &&
                    !m.keterangan?.includes('Simpanan Wajib Bulanan') &&
                    !m.keterangan?.includes('Bayar Angsuran')
                )
                const mutasiTerakhir = a.bukuTabungan[a.bukuTabungan.length - 1]
                const adaJasaBisaDihapus = mutasiTerakhir && mutasiTerakhir.sandi === 'JASA_05'

                return (
                  <tr key={a.id} className="hover:bg-amber-50/30">
                    <td className="border-r border-slate-400 py-3 px-4 font-sans font-bold text-slate-800">
                      <button
                        onClick={() => onBukaBuku(a.id)}
                        title="Klik untuk membuka Buku Simpanan anggota ini"
                        className="hover:text-emerald-700 underline decoration-dotted underline-offset-4 text-left"
                      >
                        <span className="font-mono text-emerald-700 mr-1.5">{a.noAnggota}</span>-{' '}
                        {a.namaLengkap}
                      </button>
                    </td>
                    <td className="border-r border-slate-400 py-3 px-4 text-center">
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-200">
                        {a.resort}
                      </span>
                    </td>
                    <td className="border-r border-slate-400 py-3 px-4 text-right font-bold text-sm text-slate-900">
                      {a.simpananSukarela.toLocaleString('id-ID')}
                    </td>
                    <td className="border-r border-slate-400 py-3 px-4 text-right font-semibold text-blue-700 bg-blue-50/40">
                      + {jasaBulanan.toLocaleString('id-ID')}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        {mutasiSukarela.map((m, i) => {
                          const tglObj = new Date(m.tgl)
                          const tglPendek = `${tglObj.getDate()}/${tglObj.getMonth() + 1}/${String(
                            tglObj.getFullYear()
                          ).slice(-2)}`
                          const isTarik = m.debet > 0
                          const nominal = isTarik ? m.debet : m.kredit

                          return (
                            <span
                              key={m.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                                isTarik
                                  ? 'bg-red-50 border-red-200 text-red-700 font-semibold'
                                  : m.sandi === 'JASA_05' || m.sandi === '105'
                                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              }`}
                            >
                              <sup className="text-[10px] font-bold">{tglPendek}</sup>
                              <span>
                                {isTarik ? '-' : '+'} {nominal.toLocaleString('id-ID')}
                              </span>
                              {i === mutasiSukarela.length - 1 && (
                                <span className="font-extrabold ml-1 text-slate-900">
                                  = {a.simpananSukarela.toLocaleString('id-ID')}
                                </span>
                              )}
                            </span>
                          )
                        })}
                      </div>
                    </td>
                    {role === 'ADMIN' && (
                      <td className="py-2.5 px-4 text-center print:hidden border-l border-slate-400">
                        <div className="flex justify-center gap-1.5">
                          <form
                            action={async (formData) => {
                              setLoadingAksiJasa(`tambah-${a.id}`)
                              await tambahJasaSatuAnggota(formData)
                              showToast(`Jasa 0,5% ditambahkan untuk ${a.namaLengkap}`, 'success')
                              setRefreshTick((n) => n + 1)
                              setLoadingAksiJasa(null)
                            }}
                          >
                            <input type="hidden" name="anggotaId" value={a.id} />
                            <button
                              type="submit"
                              disabled={loadingAksiJasa === `tambah-${a.id}` || jasaBulanan <= 0}
                              title="Tambah Jasa 0,5% bulan ini untuk anggota ini saja"
                              className={`p-1.5 rounded transition ${
                                loadingAksiJasa === `tambah-${a.id}` || jasaBulanan <= 0
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                              }`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </form>
                          <form
                            action={async (formData) => {
                              setLoadingAksiJasa(`hapus-${a.id}`)
                              await hapusJasaSatuAnggota(formData)
                              showToast(
                                `Jasa 0,5% terakhir dari ${a.namaLengkap} dihapus`,
                                'success'
                              )
                              setRefreshTick((n) => n + 1)
                              setLoadingAksiJasa(null)
                            }}
                          >
                            <input type="hidden" name="anggotaId" value={a.id} />
                            <button
                              type="submit"
                              disabled={
                                loadingAksiJasa === `hapus-${a.id}` || !adaJasaBisaDihapus
                              }
                              title="Hapus riwayat Jasa 0,5% terakhir dari anggota ini"
                              onClick={(e) => {
                                if (
                                  !confirm(
                                    `Hapus mutasi Jasa 0,5% terakhir dari ${a.namaLengkap}?`
                                  )
                                )
                                  e.preventDefault()
                              }}
                              className={`p-1.5 rounded transition ${
                                loadingAksiJasa === `hapus-${a.id}` || !adaJasaBisaDihapus
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-red-50 text-red-600 hover:bg-red-100'
                              }`}
                            >
                              <MinusCircle className="w-4 h-4" />
                            </button>
                          </form>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <PaginationBar
          page={pageJasa}
          totalItems={dataJasa?.total ?? 0}
          perPage={30}
          onPageChange={setPageJasa}
        />
      </div>
    </div>
  )
}