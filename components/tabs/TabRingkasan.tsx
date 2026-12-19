'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  Sparkles,
  UserPlus,
  CreditCard,
  BookOpen,
  BookMarked,
  ClipboardList,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Target,
  CheckCircle2,
  Receipt,
  MapPin,
  Loader2,
} from 'lucide-react'
import type { DashboardSummary } from '@/app/actions-query'
import { getKalenderArusKasBulan } from '@/app/actions-query'
import type { TabKey } from '@/app/DashboardClient'
import {
  compareNoAnggota,
  formatRingkas,
  keTanggalKeyWIB,
} from '@/components/shared/KoperasiHelpers'

type PayloadKalender = Awaited<ReturnType<typeof getKalenderArusKasBulan>>

const TARGET_PER_RESORT = 100_000_000
const NAMA_HARI = ['SN', 'SL', 'RB', 'KM', 'JM', 'SB', 'MG']

function bersihkanUraian(ket: string) {
  return ket.replace(/\s*\(Pokok:\d+\|Wajib:\d+\|Sukarela:\d+\|Lain:\d+\)/, '').trim() || ket
}

function statusTarget(persen: number, bulanDipilih: string, bulanSekarang: string, persenWaktu: number) {
  if (persen >= 100) return { label: 'Target Tercapai', badge: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-600' }
  if (bulanDipilih > bulanSekarang) return { label: 'Belum Dimulai', badge: 'bg-slate-100 text-slate-600', bar: 'bg-slate-400' }
  if (bulanDipilih < bulanSekarang) return { label: 'Belum Tercapai', badge: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' }
  if (persen >= persenWaktu) return { label: 'Di Jalur Aman', badge: 'bg-blue-100 text-blue-800', bar: 'bg-blue-600' }
  if (persen >= persenWaktu * 0.6) return { label: 'Perlu Dikejar', badge: 'bg-amber-100 text-amber-800', bar: 'bg-amber-500' }
  return { label: 'Tertinggal', badge: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' }
}

export default function TabRingkasan({
  summary,
  daftarResort,
  onPindahTab,
}: {
  summary: DashboardSummary
  daftarResort: string[]
  onPindahTab: (tab: TabKey) => void
}) {
  const [hariIniKey, setHariIniKey] = useState('')
  const [bulanTahun, setBulanTahun] = useState('')
  const [resortFilter, setResortFilter] = useState('')
  const [tglDipilih, setTglDipilih] = useState('')
  const [cacheBulan, setCacheBulan] = useState<Record<string, PayloadKalender>>({})
  const [loadingKal, setLoadingKal] = useState(false)

  useEffect(() => {
    const todayKey = keTanggalKeyWIB(new Date())
    setHariIniKey(todayKey)
    setBulanTahun(todayKey.slice(0, 7))
    setTglDipilih(todayKey)
  }, [])

  const cacheKey = `${bulanTahun}|${resortFilter}`

  useEffect(() => {
    if (!bulanTahun) return
    if (cacheBulan[cacheKey]) return
    let aktif = true
    setLoadingKal(true)
    getKalenderArusKasBulan(bulanTahun, resortFilter)
      .then((res) => {
        if (aktif) setCacheBulan((prev) => ({ ...prev, [cacheKey]: res }))
      })
      .finally(() => {
        if (aktif) setLoadingKal(false)
      })
    return () => {
      aktif = false
    }
  }, [bulanTahun, resortFilter, cacheKey, cacheBulan])

  const bulanDefault = hariIniKey.slice(0, 7)
  const [tahunNum, bulanNum] = bulanTahun ? bulanTahun.split('-').map(Number) : [0, 0]

  const geserBulan = (delta: number) => {
    if (!tahunNum || !bulanNum) return
    const d = new Date(tahunNum, bulanNum - 1 + delta, 1)
    const nextBulan = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    setBulanTahun(nextBulan)
    setTglDipilih(nextBulan === bulanDefault ? hariIniKey : `${nextBulan}-01`)
  }

  const payload = cacheBulan[cacheKey]

  const { petaHarian, rekapBulan, rekapSemuaResort, maxPerputaran } = useMemo(() => {
    const mapHari = new Map<
      string,
      {
        masuk: number
        keluar: number
        nonTunai: number
        daftarMasuk: Array<{ id: string; anggota: string; resort: string; jenis: string; detail: string; nominal: number; isTalangan?: boolean }>
        daftarKeluar: Array<{ id: string; anggota: string; resort: string; jenis: string; detail: string; nominal: number }>
      }
    >()
    const mapResort = new Map<
      string,
      { resort: string; simpananIn: number; angsuranIn: number; masuk: number; pinjamanOut: number; tarikOut: number; keluar: number }
    >()

    for (const r of daftarResort) {
      mapResort.set(r, { resort: r, simpananIn: 0, angsuranIn: 0, masuk: 0, pinjamanOut: 0, tarikOut: 0, keluar: 0 })
    }

    const ensureHari = (k: string) => {
      if (!mapHari.has(k)) mapHari.set(k, { masuk: 0, keluar: 0, nonTunai: 0, daftarMasuk: [], daftarKeluar: [] })
      return mapHari.get(k)!
    }
    const ensureResort = (r: string) => {
      const k = r || 'Tanpa Resort'
      if (!mapResort.has(k)) {
        mapResort.set(k, { resort: k, simpananIn: 0, angsuranIn: 0, masuk: 0, pinjamanOut: 0, tarikOut: 0, keluar: 0 })
      }
      return mapResort.get(k)!
    }

    let totalMasuk = 0
    let totalSimpananIn = 0
    let totalAngsuranIn = 0
    let totalPokokIn = 0
    let totalJasaIn = 0
    let totalKeluar = 0
    let totalPinjamanCair = 0
    let totalTarikSimpanan = 0
    let totalNonTunai = 0
    let jmlMasuk = 0
    let jmlKeluar = 0

    if (payload) {
      for (const m of payload.mutasiTabungan) {
        const sandi = m.sandi.toUpperCase()
        if (sandi === 'ANGSURAN' || m.keterangan.toLowerCase().includes('bayar angsuran')) continue
        const keyTgl = keTanggalKeyWIB(m.tgl)
        const uraian = bersihkanUraian(m.keterangan)
        if (sandi === 'JASA_05' || sandi === '105') {
          if (m.kredit > 0) {
            ensureHari(keyTgl).nonTunai += m.kredit
            totalNonTunai += m.kredit
          }
          continue
        }
        const rr = ensureResort(m.resort)
        if (m.kredit > 0) {
          const h = ensureHari(keyTgl)
          h.masuk += m.kredit
          h.daftarMasuk.push({
            id: `s-${m.id}`,
            anggota: `${m.noAnggota} - ${m.namaLengkap}`,
            resort: m.resort,
            jenis: 'Simpanan',
            detail: uraian,
            nominal: m.kredit,
          })
          rr.simpananIn += m.kredit
          rr.masuk += m.kredit
          totalSimpananIn += m.kredit
          totalMasuk += m.kredit
          jmlMasuk += 1
        }
        if (m.debet > 0) {
          const h = ensureHari(keyTgl)
          h.keluar += m.debet
          h.daftarKeluar.push({
            id: `t-${m.id}`,
            anggota: `${m.noAnggota} - ${m.namaLengkap}`,
            resort: m.resort,
            jenis: 'Tarik',
            detail: uraian,
            nominal: m.debet,
          })
          rr.tarikOut += m.debet
          rr.keluar += m.debet
          totalTarikSimpanan += m.debet
          totalKeluar += m.debet
          jmlKeluar += 1
        }
      }

      for (const p of payload.pencairan) {
        if (p.jumlahPinjaman <= 0) continue
        const keyTgl = keTanggalKeyWIB(p.tglPencairan)
        const h = ensureHari(keyTgl)
        const rr = ensureResort(p.resort)
        h.keluar += p.jumlahPinjaman
        h.daftarKeluar.push({
          id: `p-${p.id}`,
          anggota: `${p.noAnggota} - ${p.namaLengkap}`,
          resort: p.resort,
          jenis: 'Pinjaman',
          detail: `Tenor ${p.tenorBulan} Bln (${p.bungaPersen}%)`,
          nominal: p.jumlahPinjaman,
        })
        rr.pinjamanOut += p.jumlahPinjaman
        rr.keluar += p.jumlahPinjaman
        totalPinjamanCair += p.jumlahPinjaman
        totalKeluar += p.jumlahPinjaman
        jmlKeluar += 1
      }

      for (const r of payload.angsuran) {
        const total = r.bayarPokok + r.bayarJasa
        if (total <= 0) continue
        const keyTgl = keTanggalKeyWIB(r.tglBayar)
        const h = ensureHari(keyTgl)
        const rr = ensureResort(r.resort)
        h.masuk += total
        h.daftarMasuk.push({
          id: `a-${r.id}`,
          anggota: `${r.noAnggota} - ${r.namaLengkap}`,
          resort: r.resort,
          jenis: r.isDanaTalangan ? 'Talangan' : 'Angsuran',
          detail: `Pokok Rp ${r.bayarPokok.toLocaleString('id-ID')} • Jasa Rp ${r.bayarJasa.toLocaleString('id-ID')}`,
          nominal: total,
          isTalangan: r.isDanaTalangan,
        })
        rr.angsuranIn += total
        rr.masuk += total
        totalPokokIn += r.bayarPokok
        totalJasaIn += r.bayarJasa
        totalAngsuranIn += total
        totalMasuk += total
        jmlMasuk += 1
      }
    }

    let maxAkt = 1
    for (const h of mapHari.values()) {
      maxAkt = Math.max(maxAkt, h.masuk, h.keluar)
    }

    const listResort = Array.from(mapResort.values()).sort((a, b) =>
      compareNoAnggota(a.resort, b.resort)
    )

    return {
      petaHarian: mapHari,
      maxPerputaran: maxAkt,
      rekapSemuaResort: listResort,
      rekapBulan: {
        totalMasuk,
        totalSimpananIn,
        totalAngsuranIn,
        totalPokokIn,
        totalJasaIn,
        totalKeluar,
        totalPinjamanCair,
        totalTarikSimpanan,
        totalNonTunai,
        jmlMasuk,
        jmlKeluar,
      },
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

  const totalHariBulan = tahunNum && bulanNum ? new Date(tahunNum, bulanNum, 0).getDate() : 30
  const hariIniNum = hariIniKey ? Number(hariIniKey.slice(8, 10)) : 1
  const adalahBulanBerjalan = bulanTahun === bulanDefault
  const persenWaktu = adalahBulanBerjalan ? (hariIniNum / totalHariBulan) * 100 : 100
  const sisaHari = adalahBulanBerjalan ? Math.max(totalHariBulan - hariIniNum + 1, 1) : 0

  const jmlResortTarget = resortFilter ? 1 : Math.max(rekapSemuaResort.length, 1)
  const targetAktif = jmlResortTarget * TARGET_PER_RESORT
  const persenTarget = targetAktif > 0 ? (rekapBulan.totalPinjamanCair / targetAktif) * 100 : 0
  const sisaTarget = Math.max(targetAktif - rekapBulan.totalPinjamanCair, 0)
  const lebihTarget = Math.max(rekapBulan.totalPinjamanCair - targetAktif, 0)
  const stTarget = statusTarget(persenTarget, bulanTahun, bulanDefault, persenWaktu)

  const detailHari = petaHarian.get(tglDipilih) ?? {
    masuk: 0,
    keluar: 0,
    nonTunai: 0,
    daftarMasuk: [],
    daftarKeluar: [],
  }
  const selisihBulan = rekapBulan.totalMasuk - rekapBulan.totalKeluar
  const selisihHari = detailHari.masuk - detailHari.keluar
  const labelBulan =
    tahunNum && bulanNum
      ? new Date(tahunNum, bulanNum - 1, 1).toLocaleDateString('id-ID', {
          month: 'long',
          year: 'numeric',
        })
      : '-'

  return (
    <div className="space-y-6">
      {/* BANNER UTAMA */}
      <div className="bg-gradient-to-r from-emerald-800 to-emerald-950 text-white p-8 rounded-2xl shadow-md">
        <span className="bg-emerald-700/80 text-emerald-100 text-xs px-3 py-1 rounded-full font-semibold uppercase tracking-wider">
          Sistem Bunga Putus • Koperasi Simpan Pinjam
        </span>
        <h2 className="text-3xl font-extrabold tracking-tight mt-2">
          Selamat Datang di Koperasi Mulya Budi Mandiri
        </h2>
        <p className="text-emerald-200 text-sm max-w-xl leading-relaxed mt-1">
          Pantau seluruh sirkulasi kas simpanan, pokok pinjaman beredar, jasa pinjaman, target pencairan per resort, dan pembagian jasa sukarela 0,5% secara transparan.
        </p>
      </div>

      {/* 4 KARTU STATISTIK GLOBAL */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Total Kas Simpanan</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-2">
              Rp {summary.totalSeluruhSimpanan.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between text-xs text-slate-500">
            <span>Pokok + Wajib + Sukarela</span>
            <span className="font-semibold text-emerald-700">{summary.totalAnggotaAktifCount} Aktif</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Simpanan Pokok &amp; Wajib</p>
            <p className="text-2xl font-extrabold text-slate-800 mt-2">
              Rp {(summary.totalSimpananPokok + summary.totalSimpananWajib).toLocaleString('id-ID')}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            Pokok Rp10rb | Wajib Rp5rb/bln
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Simpanan Sukarela (0,5%)</p>
            <p className="text-2xl font-extrabold text-blue-700 mt-2">
              Rp {summary.totalSimpananSukarela.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            Berjasa 0,5% setiap bulan
          </div>
        </div>

        <div className="bg-amber-50/70 p-6 rounded-2xl shadow-sm border border-amber-200 flex flex-col justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-amber-900 tracking-wider">Total Sisa Piutang Hutang</p>
            <div className="mt-2 space-y-1.5">
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-semibold text-slate-600">Pokok Pinjaman:</span>
                <span className="text-lg font-extrabold text-amber-700">
                  Rp {summary.totalSisaPokokPiutangGlobal.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-semibold text-slate-600">Jasa / Bln Berjalan:</span>
                <span className="text-sm font-bold text-blue-700">
                  Rp {summary.totalJasaBerjalanBulanIniGlobal.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-amber-200/80 flex justify-between text-[11px] text-amber-900 font-medium">
            <span>Jasa Masuk: Rp {summary.totalJasaSudahMasukGlobal.toLocaleString('id-ID')}</span>
            <span>{summary.jumlahPinjamanAktif} Aktif</span>
          </div>
        </div>
      </div>

      {/* PINTASAN MENU CEPAT */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-600" /> Pintasan Menu Cepat
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <button
            onClick={() => onPindahTab('LAPORAN_HARIAN')}
            className="p-4 rounded-xl border-2 border-emerald-100 hover:border-emerald-500 hover:bg-emerald-50/60 text-left transition shadow-sm"
          >
            <ClipboardList className="w-6 h-6 text-emerald-700 mb-2" />
            <p className="font-bold text-sm text-slate-800">Laporan Kerja Harian</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Kalender hasil tagihan pokok &amp; jasa</p>
          </button>
          <button
            onClick={() => onPindahTab('ANGGOTA')}
            className="p-4 rounded-xl border-2 border-slate-100 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition shadow-sm"
          >
            <UserPlus className="w-6 h-6 text-emerald-700 mb-2" />
            <p className="font-bold text-sm text-slate-800">Data &amp; Resort Anggota</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Kelola biodata, resort &amp; status</p>
          </button>
          <button
            onClick={() => onPindahTab('PINJAMAN')}
            className="p-4 rounded-xl border-2 border-slate-100 hover:border-amber-500 hover:bg-amber-50/50 text-left transition shadow-sm"
          >
            <CreditCard className="w-6 h-6 text-amber-600 mb-2" />
            <p className="font-bold text-sm text-slate-800">Pinjaman &amp; Talangan</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Blok tenor, ceklis TTD &amp; pena merah</p>
          </button>
          <button
            onClick={() => onPindahTab('BUKU_TABUNGAN')}
            className="p-4 rounded-xl border-2 border-slate-100 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition shadow-sm"
          >
            <BookOpen className="w-6 h-6 text-emerald-700 mb-2" />
            <p className="font-bold text-sm text-slate-800">Buku Simpanan</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Cetak mutasi 7 kolom resmi</p>
          </button>
          <button
            onClick={() => onPindahTab('TABEL_JASA_05')}
            className="p-4 rounded-xl border-2 border-slate-100 hover:border-blue-500 hover:bg-blue-50/50 text-left transition shadow-sm"
          >
            <BookMarked className="w-6 h-6 text-blue-600 mb-2" />
            <p className="font-bold text-sm text-slate-800">Tabel Jasa 0,5%</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Bagi jasa simpanan sukarela</p>
          </button>
        </div>
      </div>

      {/* KALENDER ARUS KAS & TARGET PINJAMAN 100 JT / RESORT */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-emerald-700" />
              Kalender Aktivitas Uang Masuk / Keluar &amp; Target Pinjaman
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Target pencairan Rp 100 jt/bulan per resort. Hanya memuat data 1 bulan terpilih agar hemat kuota.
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
            {loadingKal && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
          </div>
        </div>

        {/* BAR TARGET PINJAMAN */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                {persenTarget >= 100 ? <CheckCircle2 className="w-4 h-4 text-emerald-700" /> : <Target className="w-4 h-4" />}
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-800">
                  Target Pinjaman — {resortFilter || `Semua Resort (${jmlResortTarget} Resort)`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {adalahBulanBerjalan ? `Hari ${hariIniNum} dari ${totalHariBulan} • ${labelBulan}` : labelBulan}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${stTarget.badge}`}>
                {stTarget.label}
              </span>
              <span className="text-lg font-extrabold text-slate-900">
                {persenTarget.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
              </span>
            </div>
          </div>

          <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${stTarget.bar}`} style={{ width: `${Math.min(persenTarget, 100)}%` }} />
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-bold text-slate-700">
              Cair: <strong className="text-slate-900">Rp {rekapBulan.totalPinjamanCair.toLocaleString('id-ID')}</strong> / Rp{' '}
              {targetAktif.toLocaleString('id-ID')}
            </span>
            {lebihTarget > 0 ? (
              <span className="font-bold text-emerald-700">Surplus +Rp {lebihTarget.toLocaleString('id-ID')}</span>
            ) : (
              <span className="text-slate-600">
                Sisa: <strong className="text-amber-800">Rp {sisaTarget.toLocaleString('id-ID')}</strong>
                {adalahBulanBerjalan && sisaHari > 0 && (
                  <span> (±Rp {Math.ceil(sisaTarget / sisaHari).toLocaleString('id-ID')}/hari)</span>
                )}
              </span>
            )}
          </div>

          {!resortFilter && rekapSemuaResort.length > 0 && (
            <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {rekapSemuaResort.map((r) => {
                const pR = (r.pinjamanOut / TARGET_PER_RESORT) * 100
                const stR = statusTarget(pR, bulanTahun, bulanDefault, persenWaktu)
                return (
                  <button
                    key={r.resort}
                    type="button"
                    onClick={() => setResortFilter(r.resort)}
                    className="bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-2 text-left transition space-y-1"
                  >
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="truncate">{r.resort}</span>
                      <span>{Math.round(pR)}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${stR.bar}`} style={{ width: `${Math.min(pR, 100)}%` }} />
                    </div>
                    <p className="text-[10px] text-slate-500">Rp {formatRingkas(r.pinjamanOut)} / 100 jt</p>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* 3 KARTU RINGKASAN BULAN */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4">
            <div className="flex justify-between text-[11px] font-bold uppercase text-emerald-900">
              <span>Uang Masuk ({labelBulan})</span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-xl font-extrabold text-emerald-700 mt-1">
              + Rp {rekapBulan.totalMasuk.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-emerald-800 mt-1">
              Simpanan Rp {rekapBulan.totalSimpananIn.toLocaleString('id-ID')} • Angsuran Rp{' '}
              {rekapBulan.totalAngsuranIn.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-4">
            <div className="flex justify-between text-[11px] font-bold uppercase text-rose-900">
              <span>Uang Keluar ({labelBulan})</span>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-xl font-extrabold text-rose-700 mt-1">
              - Rp {rekapBulan.totalKeluar.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-rose-800 mt-1">
              Pinjaman Rp {rekapBulan.totalPinjamanCair.toLocaleString('id-ID')} • Tarik Rp{' '}
              {rekapBulan.totalTarikSimpanan.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex justify-between text-[11px] font-bold uppercase text-slate-500">
              <span>Selisih Kas Bulan Ini</span>
              <Wallet className="w-4 h-4 text-slate-500" />
            </div>
            <p className={`text-xl font-extrabold mt-1 ${selisihBulan >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {selisihBulan >= 0 ? '+' : '-'} Rp {Math.abs(selisihBulan).toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {rekapBulan.jmlMasuk} masuk • {rekapBulan.jmlKeluar} keluar
            </p>
          </div>
        </div>

        {/* GRID KALENDER */}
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
              if (!cell.tgl) return <div key={cell.key} className="min-h-[76px] bg-slate-50/70" />
              const d = petaHarian.get(cell.key)
              const masuk = d?.masuk || 0
              const keluar = d?.keluar || 0
              const rasio = Math.max(masuk, keluar) / maxPerputaran
              let bg = 'bg-white hover:bg-slate-50'
              if (masuk > 0 || keluar > 0) {
                bg =
                  keluar > masuk
                    ? rasio >= 0.5 ? 'bg-rose-100/80' : 'bg-rose-50/70'
                    : rasio >= 0.5 ? 'bg-emerald-100/80' : 'bg-emerald-50/70'
              }
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setTglDipilih(cell.key)}
                  className={`min-h-[76px] p-1.5 text-left flex flex-col justify-between transition ${bg} ${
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
                  <div className="text-[10px] font-extrabold text-right space-y-0.5">
                    {masuk > 0 && <div className="text-emerald-700 truncate">+{formatRingkas(masuk)}</div>}
                    {keluar > 0 && <div className="text-rose-700 truncate">-{formatRingkas(keluar)}</div>}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* RINCIAN TANGGAL TERPILIH */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 pb-2.5">
            <h4 className="text-sm font-extrabold text-slate-800">Rincian Tanggal: {tglDipilih || '-'}</h4>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg">
                Masuk: Rp {detailHari.masuk.toLocaleString('id-ID')}
              </span>
              <span className="bg-rose-100 text-rose-800 px-2.5 py-1 rounded-lg">
                Keluar: Rp {detailHari.keluar.toLocaleString('id-ID')}
              </span>
              <span className="bg-white border border-slate-300 px-2.5 py-1 rounded-lg">
                Selisih: {selisihHari >= 0 ? '+' : '-'}Rp {Math.abs(selisihHari).toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-emerald-800 text-white px-3 py-2 text-xs font-bold flex justify-between">
                <span className="flex items-center gap-1"><Receipt className="w-3.5 h-3.5" /> Uang Masuk ({detailHari.daftarMasuk.length})</span>
                <span>+Rp {detailHari.masuk.toLocaleString('id-ID')}</span>
              </div>
              {detailHari.daftarMasuk.length === 0 ? (
                <p className="text-xs text-slate-400 p-4 text-center">Tidak ada uang masuk.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {detailHari.daftarMasuk.map((i) => (
                    <div key={i.id} className="px-3 py-2 flex justify-between items-center gap-2">
                      <div>
                        <p className={`font-semibold ${i.isTalangan ? 'text-red-600' : 'text-slate-800'}`}>
                          {i.anggota} {i.isTalangan && <span className="text-[10px] font-bold">(Pena Merah)</span>}
                        </p>
                        <p className="text-[10px] text-slate-500">{i.resort} • {i.jenis} • {i.detail}</p>
                      </div>
                      <span className={`font-extrabold whitespace-nowrap ${i.isTalangan ? 'text-red-600' : 'text-emerald-700'}`}>
                        +Rp {i.nominal.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-rose-700 text-white px-3 py-2 text-xs font-bold flex justify-between">
                <span className="flex items-center gap-1"><CreditCard className="w-3.5 h-3.5" /> Uang Keluar ({detailHari.daftarKeluar.length})</span>
                <span>-Rp {detailHari.keluar.toLocaleString('id-ID')}</span>
              </div>
              {detailHari.daftarKeluar.length === 0 ? (
                <p className="text-xs text-slate-400 p-4 text-center">Tidak ada uang keluar.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {detailHari.daftarKeluar.map((i) => (
                    <div key={i.id} className="px-3 py-2 flex justify-between items-center gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">{i.anggota}</p>
                        <p className="text-[10px] text-slate-500">{i.resort} • {i.jenis} • {i.detail}</p>
                      </div>
                      <span className="font-extrabold text-rose-700 whitespace-nowrap">
                        -Rp {i.nominal.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* REKAP RESORT SAAT MODE GLOBAL */}
        {!resortFilter && rekapSemuaResort.length > 0 && (
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="bg-slate-800 text-white px-4 py-2.5 text-xs font-bold flex justify-between">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Rekap Arus Kas &amp; Target Per Resort ({labelBulan})
              </span>
              <span className="font-normal text-slate-300">Klik baris untuk filter resort</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-600 border-b">
                  <tr>
                    <th className="py-2 px-3">Resort</th>
                    <th className="py-2 px-2 text-right">Total Masuk</th>
                    <th className="py-2 px-2 text-right">Pinjaman Cair</th>
                    <th className="py-2 px-2 text-center">Capaian 100jt</th>
                    <th className="py-2 px-2 text-right">Total Keluar</th>
                    <th className="py-2 px-3 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rekapSemuaResort.map((r) => {
                    const sel = r.masuk - r.keluar
                    const pct = (r.pinjamanOut / TARGET_PER_RESORT) * 100
                    return (
                      <tr key={r.resort} onClick={() => setResortFilter(r.resort)} className="hover:bg-emerald-50/50 cursor-pointer">
                        <td className="py-2 px-3 font-bold">{r.resort}</td>
                        <td className="py-2 px-2 text-right font-semibold text-emerald-700">+Rp {r.masuk.toLocaleString('id-ID')}</td>
                        <td className="py-2 px-2 text-right">Rp {r.pinjamanOut.toLocaleString('id-ID')}</td>
                        <td className="py-2 px-2 text-center font-bold">{pct.toFixed(1)}%</td>
                        <td className="py-2 px-2 text-right font-semibold text-rose-700">-Rp {r.keluar.toLocaleString('id-ID')}</td>
                        <td className={`py-2 px-3 text-right font-extrabold ${sel >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {sel >= 0 ? '+' : '-'}Rp {Math.abs(sel).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}