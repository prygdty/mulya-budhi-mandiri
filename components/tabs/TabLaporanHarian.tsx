'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Banknote,
  Receipt,
  Percent,
  MapPin,
  Loader2,
} from 'lucide-react'
import { getLaporanHarianBulan } from '@/app/actions-query'
import { cekStatusTenorPinjaman } from '@/lib/statusTenor'
import {
  compareNoAnggota,
  formatRingkas,
  keTanggalKeyWIB,
} from '@/components/shared/KoperasiHelpers'

type PayloadLaporan = Awaited<ReturnType<typeof getLaporanHarianBulan>>

const NAMA_HARI = ['SN', 'SL', 'RB', 'KM', 'JM', 'SB', 'MG']

export default function TabLaporanHarian({ daftarResort }: { daftarResort: string[] }) {
  const [hariIniKey, setHariIniKey] = useState('')
  const [bulanTahun, setBulanTahun] = useState('')
  const [resortFilter, setResortFilter] = useState('')
  const [tglDipilih, setTglDipilih] = useState('')
  const [cache, setCache] = useState<Record<string, PayloadLaporan>>({})
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const todayKey = keTanggalKeyWIB(new Date())
    setHariIniKey(todayKey)
    setBulanTahun(todayKey.slice(0, 7))
    setTglDipilih(todayKey)
  }, [])

  const cacheKey = `${bulanTahun}|${resortFilter}`

  useEffect(() => {
    if (!bulanTahun) return
    if (cache[cacheKey]) return
    let aktif = true
    setLoading(true)
    getLaporanHarianBulan(bulanTahun, resortFilter)
      .then((res) => {
        if (aktif) setCache((prev) => ({ ...prev, [cacheKey]: res }))
      })
      .finally(() => {
        if (aktif) setLoading(false)
      })
    return () => {
      aktif = false
    }
  }, [bulanTahun, resortFilter, cacheKey, cache])

  const bulanDefault = hariIniKey.slice(0, 7)
  const [tahunNum, bulanNum] = bulanTahun ? bulanTahun.split('-').map(Number) : [0, 0]

  const geserBulan = (delta: number) => {
    if (!tahunNum || !bulanNum) return
    const d = new Date(tahunNum, bulanNum - 1 + delta, 1)
    const nextBulan = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    setBulanTahun(nextBulan)
    setTglDipilih(nextBulan === bulanDefault ? hariIniKey : `${nextBulan}-01`)
  }

  const payload = cache[cacheKey]

  const { petaHarian, rekapBulan, rekapPerResort, maxHasilHari } = useMemo(() => {
    const mapHari = new Map<
      string,
      {
        hasilTagihan: number
        tagihanPokok: number
        tagihanJasa: number
        totalTalangan: number
        daftar: PayloadLaporan['angsuran']
      }
    >()
    const mapResort = new Map<
      string,
      { resort: string; jmlBayar: number; pokok: number; jasa: number; total: number }
    >()

    for (const r of daftarResort) {
      mapResort.set(r, { resort: r, jmlBayar: 0, pokok: 0, jasa: 0, total: 0 })
    }

    let totalHasil = 0
    let totalPokok = 0
    let totalJasa = 0
    let jmlBayar = 0

    if (payload) {
      for (const r of payload.angsuran) {
        const total = r.bayarPokok + r.bayarJasa
        if (total <= 0) continue
        const keyTgl = keTanggalKeyWIB(r.tglBayar)

        if (!mapHari.has(keyTgl)) {
          mapHari.set(keyTgl, {
            hasilTagihan: 0,
            tagihanPokok: 0,
            tagihanJasa: 0,
            totalTalangan: 0,
            daftar: [],
          })
        }
        const h = mapHari.get(keyTgl)!
        h.tagihanPokok += r.bayarPokok
        h.tagihanJasa += r.bayarJasa
        h.hasilTagihan += total
        if (r.isDanaTalangan) h.totalTalangan += total
        h.daftar.push(r)

        const rName = r.resort || 'Tanpa Resort'
        if (!mapResort.has(rName)) {
          mapResort.set(rName, { resort: rName, jmlBayar: 0, pokok: 0, jasa: 0, total: 0 })
        }
        const rr = mapResort.get(rName)!
        rr.jmlBayar += 1
        rr.pokok += r.bayarPokok
        rr.jasa += r.bayarJasa
        rr.total += total

        totalPokok += r.bayarPokok
        totalJasa += r.bayarJasa
        totalHasil += total
        jmlBayar += 1
      }
    }

    let maxH = 1
    for (const h of mapHari.values()) {
      h.daftar.sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
      maxH = Math.max(maxH, h.hasilTagihan)
    }

    return {
      petaHarian: mapHari,
      maxHasilHari: maxH,
      rekapBulan: { totalHasil, totalPokok, totalJasa, jmlBayar },
      rekapPerResort: Array.from(mapResort.values()).sort((a, b) =>
        compareNoAnggota(a.resort, b.resort)
      ),
    }
  }, [payload, daftarResort])

  const daftarSel = useMemo(() => {
    if (!tahunNum || !bulanNum || !bulanTahun) return []
    const offset = (new Date(tahunNum, bulanNum - 1, 1).getDay() + 6) % 7
    const jmlHari = new Date(tahunNum, bulanNum, 0).getDate()
    const cells: Array<{ tgl: number | null; key: string }> = []
    for (let i = 0; i < offset; i++) cells.push({ tgl: null, key: `a-${i}` })
    for (let d = 1; d <= jmlHari; d++) {
      cells.push({ tgl: d, key: `${bulanTahun}-${String(d).padStart(2, '0')}` })
    }
    while (cells.length % 7 !== 0) cells.push({ tgl: null, key: `z-${cells.length}` })
    return cells
  }, [tahunNum, bulanNum, bulanTahun])

  const hariAktif = petaHarian.get(tglDipilih) ?? {
    hasilTagihan: 0,
    tagihanPokok: 0,
    tagihanJasa: 0,
    totalTalangan: 0,
    daftar: [],
  }

  const labelBulan =
    tahunNum && bulanNum
      ? new Date(tahunNum, bulanNum - 1, 1).toLocaleDateString('id-ID', {
          month: 'long',
          year: 'numeric',
        })
      : '-'

  const labelTgl = tglDipilih
    ? new Date(`${tglDipilih}T00:00:00`).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '-'

  const tenor = payload?.ringkasanTenor ?? {
    hijau: { jumlah: 0, sisaPokok: 0 },
    kuning: { jumlah: 0, sisaPokok: 0 },
    merah: { jumlah: 0, sisaPokok: 0 },
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 md:p-6 space-y-6">
      {/* HEADER & FILTER RESORT + BULAN */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-700" />
            Laporan Kerja Harian
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih resort lalu klik tanggal pada kalender untuk melihat hasil tagihan hari ini, jumlah pokok, dan jumlah jasa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            <Filter className="w-3.5 h-3.5 text-emerald-700" />
            <select
              value={resortFilter}
              onChange={(e) => setResortFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-emerald-900 focus:outline-none"
            >
              <option value="">Semua Resort (Global)</option>
              {daftarResort.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl p-1">
            <button type="button" onClick={() => geserBulan(-1)} className="p-1.5 rounded-lg hover:bg-white">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={bulanTahun}
              onChange={(e) => {
                if (e.target.value) {
                  setBulanTahun(e.target.value)
                  setTglDipilih(e.target.value === bulanDefault ? hariIniKey : `${e.target.value}-01`)
                }
              }}
              className="bg-transparent text-xs font-bold text-slate-800 px-2 py-1 focus:outline-none font-mono"
            />
            <button type="button" onClick={() => geserBulan(1)} className="p-1.5 rounded-lg hover:bg-white">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
        </div>
      </div>

      {/* RINGKASAN BLOK TENOR (HIJAU / KUNING / MERAH) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-500 rounded-xl px-4 py-3 flex justify-between items-center">
          <div>
            <span className="text-[11px] font-bold uppercase text-emerald-900">Dalam Tenor (Hijau)</span>
            <p className="text-lg font-extrabold text-emerald-800">{tenor.hijau.jumlah} pinjaman</p>
          </div>
          <span className="text-[11px] text-emerald-900 text-right">
            Sisa Pokok
            <strong className="block">Rp {tenor.hijau.sisaPokok.toLocaleString('id-ID')}</strong>
          </span>
        </div>
        <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 rounded-xl px-4 py-3 flex justify-between items-center">
          <div>
            <span className="text-[11px] font-bold uppercase text-amber-900">Keluar Tenor (Kuning)</span>
            <p className="text-lg font-extrabold text-amber-800">{tenor.kuning.jumlah} pinjaman</p>
          </div>
          <span className="text-[11px] text-amber-900 text-right">
            Sisa Pokok
            <strong className="block">Rp {tenor.kuning.sisaPokok.toLocaleString('id-ID')}</strong>
          </span>
        </div>
        <div className="bg-rose-50 border border-rose-200 border-l-4 border-l-rose-600 rounded-xl px-4 py-3 flex justify-between items-center">
          <div>
            <span className="text-[11px] font-bold uppercase text-rose-900">Lewat &gt; 1 Thn (Merah)</span>
            <p className="text-lg font-extrabold text-rose-800">{tenor.merah.jumlah} pinjaman</p>
          </div>
          <span className="text-[11px] text-rose-900 text-right">
            Sisa Pokok
            <strong className="block">Rp {tenor.merah.sisaPokok.toLocaleString('id-ID')}</strong>
          </span>
        </div>
      </div>

      {/* TOTAL BULAN INI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900 text-white rounded-xl p-4">
          <span className="text-[11px] font-bold uppercase text-emerald-300">Total Hasil Tagihan ({labelBulan})</span>
          <p className="text-xl font-extrabold mt-1">Rp {rekapBulan.totalHasil.toLocaleString('id-ID')}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{rekapBulan.jmlBayar} pembayaran • {resortFilter || 'Semua Resort'}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Tagihan Pokok Bulan Ini</span>
          <p className="text-xl font-extrabold text-amber-800 mt-1">Rp {rekapBulan.totalPokok.toLocaleString('id-ID')}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Tagihan Jasa Bulan Ini</span>
          <p className="text-xl font-extrabold text-blue-700 mt-1">Rp {rekapBulan.totalJasa.toLocaleString('id-ID')}</p>
        </div>
      </div>

      {/* KALENDER AKTIVITAS HARIAN */}
      <div className="border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-100 border-b border-slate-200">
          {NAMA_HARI.map((h, i) => (
            <div key={h} className={`py-2 text-center text-xs font-extrabold ${i === 6 ? 'text-rose-600' : 'text-slate-600'}`}>
              {h}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-slate-200">
          {daftarSel.map((cell) => {
            if (!cell.tgl) return <div key={cell.key} className="min-h-[78px] bg-slate-50/70" />
            const d = petaHarian.get(cell.key)
            const hasil = d?.hasilTagihan || 0
            const rasio = hasil / maxHasilHari
            const bg =
              hasil > 0
                ? rasio >= 0.5 ? 'bg-emerald-100/80 hover:bg-emerald-100' : 'bg-emerald-50/80 hover:bg-emerald-100/60'
                : 'bg-white hover:bg-slate-50'

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setTglDipilih(cell.key)}
                className={`min-h-[78px] p-1.5 text-left flex flex-col justify-between transition ${bg} ${
                  tglDipilih === cell.key ? 'ring-2 ring-inset ring-slate-900 rounded-lg z-10' : ''
                }`}
              >
                <span
                  className={`text-xs font-bold ${
                    cell.key === hariIniKey
                      ? 'bg-emerald-700 text-white w-5 h-5 rounded-full flex items-center justify-center text-[11px]'
                      : 'text-slate-800'
                  }`}
                >
                  {cell.tgl}
                </span>
                {hasil > 0 && (
                  <div className="text-right">
                    <div className="text-[10px] md:text-[11px] font-extrabold text-emerald-700 truncate">
                      +{formatRingkas(hasil)}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-500">
                      {d!.daftar.length} bayar
                    </div>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* PANEL HASIL KLIK TANGGAL */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase text-slate-400">Laporan Kerja Tanggal Terpilih</span>
            <h3 className="text-base font-extrabold text-slate-800">
              {labelTgl} • {resortFilter || 'Semua Resort'}
            </h3>
          </div>
          {hariAktif.totalTalangan > 0 && (
            <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-1 rounded-lg">
              Termasuk Pena Merah (Talangan): Rp {hariAktif.totalTalangan.toLocaleString('id-ID')}
            </span>
          )}
        </div>

        {/* 3 KARTU UTAMA */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-700 text-white rounded-xl p-4 shadow-sm">
            <div className="flex justify-between text-[11px] font-bold uppercase text-emerald-100">
              <span>Hasil Tagihan Hari Ini</span>
              <Banknote className="w-4 h-4 text-emerald-200" />
            </div>
            <p className="text-2xl font-extrabold mt-1">
              Rp {hariAktif.hasilTagihan.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-emerald-100 mt-1">{hariAktif.daftar.length} setoran angsuran</p>
          </div>
          <div className="bg-white border border-amber-200 rounded-xl p-4">
            <div className="flex justify-between text-[11px] font-bold uppercase text-amber-800">
              <span>Jumlah Tagihan Pokok</span>
              <Receipt className="w-4 h-4 text-amber-700" />
            </div>
            <p className="text-2xl font-extrabold text-amber-800 mt-1">
              Rp {hariAktif.tagihanPokok.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="bg-white border border-blue-200 rounded-xl p-4">
            <div className="flex justify-between text-[11px] font-bold uppercase text-blue-800">
              <span>Jumlah Tagihan Jasa</span>
              <Percent className="w-4 h-4 text-blue-700" />
            </div>
            <p className="text-2xl font-extrabold text-blue-700 mt-1">
              Rp {hariAktif.tagihanJasa.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        {/* RINCIAN ANGGOTA YANG BAYAR HARI INI */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-emerald-800 text-white px-4 py-2 text-xs font-bold flex justify-between">
            <span>Daftar Pembayaran Masuk ({hariAktif.daftar.length})</span>
            <span>Total: Rp {hariAktif.hasilTagihan.toLocaleString('id-ID')}</span>
          </div>
          {hariAktif.daftar.length === 0 ? (
            <p className="text-xs text-slate-400 p-6 text-center">Belum ada pembayaran angsuran pada tanggal ini.</p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-600 border-b sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Anggota</th>
                    <th className="py-2 px-2 text-center">Resort</th>
                    <th className="py-2 px-2 text-center">Status Tenor</th>
                    <th className="py-2 px-2 text-right">Pokok</th>
                    <th className="py-2 px-2 text-right">Jasa</th>
                    <th className="py-2 px-3 text-right">Total Setor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hariAktif.daftar.map((item) => {
                    const st = cekStatusTenorPinjaman({
                      tglPencairan: item.tglPencairan,
                      tenorBulan: item.tenorBulan,
                      sisaPinjaman: item.sisaPinjaman,
                      status: item.statusPinjaman,
                    })
                    const penaMerah = item.isDanaTalangan
                    return (
                      <tr key={item.id} className={st.rowClass}>
                        <td className={`py-2 px-3 font-semibold ${penaMerah ? 'text-red-600' : 'text-slate-800'}`}>
                          {item.noAnggota} - {item.namaLengkap}
                          {penaMerah && <span className="ml-1.5 text-[10px] font-bold">(Talangan)</span>}
                        </td>
                        <td className="py-2 px-2 text-center">{item.resort}</td>
                        <td className="py-2 px-2 text-center">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className={`py-2 px-2 text-right font-semibold ${penaMerah ? 'text-red-600' : 'text-amber-800'}`}>
                          Rp {item.bayarPokok.toLocaleString('id-ID')}
                        </td>
                        <td className={`py-2 px-2 text-right font-semibold ${penaMerah ? 'text-red-600' : 'text-blue-700'}`}>
                          Rp {item.bayarJasa.toLocaleString('id-ID')}
                        </td>
                        <td className={`py-2 px-3 text-right font-extrabold ${penaMerah ? 'text-red-600' : 'text-emerald-700'}`}>
                          Rp {(item.bayarPokok + item.bayarJasa).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* REKAP PERBANDINGAN PER RESORT */}
      {!resortFilter && rekapPerResort.length > 0 && (
        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="bg-slate-800 text-white px-4 py-2.5 text-xs font-bold flex justify-between">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Rekap Tagihan &amp; Status Tenor Per Resort ({labelBulan})
            </span>
            <span className="font-normal text-slate-300">Klik baris resort untuk buka kalendernya</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-600 border-b">
                <tr>
                  <th className="py-2 px-3">Resort</th>
                  <th className="py-2 px-2 text-center">Bayar</th>
                  <th className="py-2 px-2 text-right">Pokok</th>
                  <th className="py-2 px-2 text-right">Jasa</th>
                  <th className="py-2 px-2 text-right text-emerald-800">Total Hasil</th>
                  <th className="py-2 px-2 text-center text-emerald-700">Hijau</th>
                  <th className="py-2 px-2 text-center text-amber-700">Kuning</th>
                  <th className="py-2 px-2 text-center text-rose-700">Merah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rekapPerResort.map((r) => {
                  const tR = payload?.tenorPerResort?.[r.resort] ?? { hijau: 0, kuning: 0, merah: 0 }
                  return (
                    <tr key={r.resort} onClick={() => setResortFilter(r.resort)} className="hover:bg-emerald-50/50 cursor-pointer">
                      <td className="py-2 px-3 font-bold">{r.resort}</td>
                      <td className="py-2 px-2 text-center">{r.jmlBayar}</td>
                      <td className="py-2 px-2 text-right">Rp {r.pokok.toLocaleString('id-ID')}</td>
                      <td className="py-2 px-2 text-right">Rp {r.jasa.toLocaleString('id-ID')}</td>
                      <td className="py-2 px-2 text-right font-extrabold text-emerald-700">Rp {r.total.toLocaleString('id-ID')}</td>
                      <td className="py-2 px-2 text-center font-bold text-emerald-700">{tR.hijau}</td>
                      <td className="py-2 px-2 text-center font-bold text-amber-700">{tR.kuning}</td>
                      <td className="py-2 px-2 text-center font-bold text-rose-700">{tR.merah}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}