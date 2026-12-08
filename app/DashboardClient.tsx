'use client'

import React, { useState, useEffect, useMemo, useTransition } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import {
  tambahAnggota,
  transaksiSimpanan,
  prosesBungaSukarelaBulanan,
  ajukanPinjaman,
  bayarAngsuran,
  ubahStatusAnggota,
  hapusAnggotaPermanen,
  hapusRiwayatPinjaman,
  hapusRiwayatSimpanan,
  hapusRiwayatAngsuran,
  tambahJasaSatuAnggota,
  hapusJasaSatuAnggota,
  editAnggotaLengkap,
  editMutasiTabungan,
  editPinjamanLengkap,
  editAngsuranLengkap,
} from './actions'
import { hitungPinjaman, OPSI_TENOR_PINJAMAN } from '@/lib/kalkulator'
import {
  Wallet,
  CreditCard,
  BookOpen,
  Download,
  ShieldCheck,
  Eye,
  PlusCircle,
  Printer,
  Sparkles,
  Receipt,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  BookMarked,
  LayoutDashboard,
  UserPlus,
  Calendar,
  FileText,
  Trash2,
  RotateCcw,
  LogOut,
  Lock,
  Search,
  Map,
  Plus,
  MinusCircle,
  Edit2,
  ArrowUpDown,
} from 'lucide-react'

// ==========================================
// KOMPONEN NOTIFIKASI POP-UP (TOAST)
// ==========================================
function ToastNotification({
  message,
  type,
  onClose,
}: {
  message: string
  type: 'success' | 'error'
  onClose: () => void
}) {
  if (!message) return null
  return (
    <div
      className={`fixed bottom-6 right-6 px-6 py-4 rounded-2xl shadow-2xl z-[100] flex items-center gap-3 text-white font-bold text-sm transition-all border ${
        type === 'error'
          ? 'bg-red-600 border-red-400'
          : 'bg-emerald-700 border-emerald-400'
      }`}
    >
      {type === 'error' ? (
        <AlertCircle className="w-5 h-5 shrink-0" />
      ) : (
        <CheckCircle2 className="w-5 h-5 shrink-0" />
      )}
      <span>{message}</span>
      <button onClick={onClose} className="ml-3 p-1 rounded-lg hover:bg-black/20 transition">
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

// ==========================================
// KOMPONEN PAGINATION
// ==========================================
function PaginationBar({
  page,
  totalItems,
  perPage,
  onPageChange,
}: {
  page: number
  totalItems: number
  perPage: number
  onPageChange: (p: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage))
  if (totalItems <= perPage) return null
  const start = (page - 1) * perPage + 1
  const end = Math.min(page * perPage, totalItems)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs print:hidden">
      <span className="text-slate-600 font-medium">
        Menampilkan <strong>{start}-{end}</strong> dari <strong>{totalItems}</strong> data (Halaman {page} / {totalPages})
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
        >
          « Awal
        </button>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
        >
          ‹ Sebelumnya
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
        >
          Berikutnya ›
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold"
        >
          Akhir »
        </button>
      </div>
    </div>
  )
}

// ==========================================
// FUNGSI HELPER PENGURUTAN ANGKA (1, 2, 3, 4...)
// ==========================================
function compareNoAnggota(a: string, b: string) {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

// ==========================================
// FUNGSI MEMBACA RINCIAN KETERANGAN BUKU TABUNGAN
// ==========================================
function parseRincianSimpanan(row: any) {
  const match = row.keterangan?.match(/\(Pokok:(\d+)\|Wajib:(\d+)\|Sukarela:(\d+)\|Lain:(\d+)\)/)
  const cleanUraian =
    row.keterangan?.replace(/\s*\(Pokok:\d+\|Wajib:\d+\|Sukarela:\d+\|Lain:\d+\)/, '') || row.keterangan

  if (match) {
    return {
      uraian: cleanUraian,
      pokok: Number(match[1]),
      wajib: Number(match[2]),
      sukarela: Number(match[3]),
      lain: Number(match[4]),
    }
  }
  if (row.keterangan?.includes('Setoran Awal')) {
    return {
      uraian: cleanUraian,
      pokok: 10000,
      wajib: 5000,
      sukarela: Math.max(0, row.kredit - 15000),
      lain: 0,
    }
  }
  if (row.keterangan?.includes('Wajib') && !row.keterangan?.includes('2%')) {
    return { uraian: cleanUraian, pokok: 0, wajib: row.kredit || row.debet, sukarela: 0, lain: 0 }
  }
  return {
    uraian: cleanUraian,
    pokok: 0,
    wajib: 0,
    sukarela: row.kredit > 0 ? row.kredit : row.debet,
    lain: 0,
  }
}

export default function DashboardClient({ initialAnggota }: { initialAnggota: any[] }) {
  const { data: session, status } = useSession()
  const [isKetuaMode, setIsKetuaMode] = useState(false)
  const role = session ? 'ADMIN' : isKetuaMode ? 'KETUA' : null

  const [activeTab, setActiveTab] = useState<
    'RINGKASAN' | 'ANGGOTA' | 'PINJAMAN' | 'BUKU_TABUNGAN' | 'TABEL_JASA_05' | 'INPUT_TRANSAKSI'
  >('RINGKASAN')

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [isPending, setIsPending] = useState(false)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // ==========================================
  // STATE FILTER, SORTING, & PAGINATION
  // ==========================================
  const [tampilkanAnggota, setTampilkanAnggota] = useState<'Aktif' | 'Keluar'>('Aktif')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedResortFilter, setSelectedResortFilter] = useState<string | null>(null)
  const [sortAnggota, setSortAnggota] = useState<'noAnggota' | 'terbaru'>('noAnggota')
  const [filterBulanAnggota, setFilterBulanAnggota] = useState<string>('')

  const [resortTransaksiForm, setResortTransaksiForm] = useState<string>('')
  const [resortPinjamForm, setResortPinjamForm] = useState<string>('')
  const [resortBayarForm, setResortBayarForm] = useState<string>('')
  const [resortBukuForm, setResortBukuForm] = useState<string>('')
  const [resortJasaTabelForm, setResortJasaTabelForm] = useState<string>('')

  const [resortTabelPinjaman, setResortTabelPinjaman] = useState<string>('')
  const [searchPinjamanQuery, setSearchPinjamanQuery] = useState('')
  const [sortPinjaman, setSortPinjaman] = useState<'terbaru' | 'terlama' | 'noAnggota'>('terbaru')
  const [filterBulanPinjaman, setFilterBulanPinjaman] = useState<string>('')

  const [resortTabelAngsuran, setResortTabelAngsuran] = useState<string>('')
  const [searchAngsuranQuery, setSearchAngsuranQuery] = useState('')
  const [sortAngsuran, setSortAngsuran] = useState<'terbaru' | 'terlama' | 'noAnggota'>('terbaru')
  const [filterBulanAngsuran, setFilterBulanAngsuran] = useState<string>('')

  const [searchBukuQuery, setSearchBukuQuery] = useState('')
  const [filterBulanBuku, setFilterBulanBuku] = useState<string>('')
  const [sortBuku, setSortBuku] = useState<'terlama' | 'terbaru'>('terlama')

  const [searchJasaQuery, setSearchJasaQuery] = useState('')
  const [filterBulanJasa, setFilterBulanJasa] = useState<string>('')
  const [sortJasa, setSortJasa] = useState<'noAnggota' | 'terbaru'>('noAnggota')

  const PER_PAGE = 500 // Ubah ke 100 atau 200 jika ingin tampil lebih banyak per halaman
  const [pageAnggota, setPageAnggota] = useState(1)
  const [pagePinjaman, setPagePinjaman] = useState(1)
  const [pageAngsuran, setPageAngsuran] = useState(1)
  const [pageJasa, setPageJasa] = useState(1)
  const [isSwitchingTab, startTabTransition] = useTransition()

  const pindahTab = (tab: typeof activeTab) => {
    startTabTransition(() => {
      setActiveTab(tab)
    })
  }

  const [searchFormPencairan, setSearchFormPencairan] = useState('')
  const [searchFormAngsuran, setSearchFormAngsuran] = useState('')
  const [searchFormTransaksi, setSearchFormTransaksi] = useState('')

  const [loadingAksiJasa, setLoadingAksiJasa] = useState<string | null>(null)

  const [editAnggotaModal, setEditAnggotaModal] = useState<any | null>(null)
  const [editMutasiModal, setEditMutasiModal] = useState<{
    id: string
    tgl: string
    ket: string
    kredit: number
    debet: number
    anggotaId: string
  } | null>(null)
  const [editPinjamanModal, setEditPinjamanModal] = useState<any | null>(null)
  const [editAngsuranModal, setEditAngsuranModal] = useState<{
    id: string
    pinjamanId: string
    tgl: string
    pokok: number
    jasa: number
  } | null>(null)

  const [selectedAnggotaId, setSelectedAnggotaId] = useState<string>(initialAnggota[0]?.id || '')
  const [detailAnggotaModal, setDetailAnggotaModal] = useState<any | null>(null)
  const [kartuPinjamanModal, setKartuPinjamanModal] = useState<any | null>(null)
  const [kuitansiModal, setKuitansiModal] = useState<{
    noKuitansi: string
    tanggal: string
    namaAnggota: string
    noAnggota: string
    jenisTransaksi: string
    nominal: number
    keterangan: string
  } | null>(null)

  const todayStr = new Date().toISOString().slice(0, 10)
  const [peminjamIdForm, setPeminjamIdForm] = useState<string>('')
  const [simPinjaman, setSimPinjaman] = useState<number>(5000000)
  const [paketTenor, setPaketTenor] = useState<string>('12-2.5')
  const [tglPencairanForm, setTglPencairanForm] = useState<string>(todayStr)
  const [tenorNum, bungaNum] = paketTenor.split('-').map(Number)

  const [selectedPinjamanBayarId, setSelectedPinjamanBayarId] = useState<string>('')
  const [inputBayarPokok, setInputBayarPokok] = useState<number>(0)
  const [inputBayarJasa, setInputBayarJasa] = useState<number>(0)
  const [tglBayarForm, setTglBayarForm] = useState<string>(todayStr)

  // ==========================================
  // PERCEPATAN RENDER DENGAN useMemo
  // ==========================================

  // 1. Data Anggota & Statistik Global
  const {
    daftarAnggotaAktif,
    daftarAnggotaKeluar,
    totalAnggotaAktifCount,
    totalSimpananPokok,
    totalSimpananWajib,
    totalSimpananSukarela,
    totalSeluruhSimpanan,
  } = useMemo(() => {
    const aktif = initialAnggota
      .filter((a) => a.statusAnggota !== 'Keluar')
      .sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    const keluar = initialAnggota
      .filter((a) => a.statusAnggota === 'Keluar')
      .sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    const tPokok = aktif.reduce((acc, a) => acc + a.simpananPokok, 0)
    const tWajib = aktif.reduce((acc, a) => acc + a.simpananWajib, 0)
    const tSukarela = aktif.reduce((acc, a) => acc + a.simpananSukarela, 0)
    return {
      daftarAnggotaAktif: aktif,
      daftarAnggotaKeluar: keluar,
      totalAnggotaAktifCount: aktif.length,
      totalSimpananPokok: tPokok,
      totalSimpananWajib: tWajib,
      totalSimpananSukarela: tSukarela,
      totalSeluruhSimpanan: tPokok + tWajib + tSukarela,
    }
  }, [initialAnggota])

  // 2. Data Pinjaman Global
  const {
    semuaPinjamanGlobal,
    semuaPinjamanAktifGlobal,
    totalSisaPokokPiutangGlobal,
    totalJasaBerjalanBulanIniGlobal,
    totalJasaSudahMasukGlobal,
  } = useMemo(() => {
    const global = initialAnggota.flatMap((a) =>
      a.pinjaman.map((p: any) => ({
        ...p,
        namaAnggota: a.namaLengkap,
        noAnggota: a.noAnggota,
        alamatAnggota: a.alamat,
        resortAnggota: a.resort,
      }))
    )
    const aktif = global
      .filter((p: any) => p.status === 'Aktif')
      .sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    return {
      semuaPinjamanGlobal: global,
      semuaPinjamanAktifGlobal: aktif,
      totalSisaPokokPiutangGlobal: aktif.reduce((acc, p) => acc + p.sisaPinjaman, 0),
      totalJasaBerjalanBulanIniGlobal: aktif.reduce(
        (acc, p) => acc + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)),
        0
      ),
      totalJasaSudahMasukGlobal: global.reduce((acc, p) => acc + (p.jasaTerbayar || 0), 0),
    }
  }, [initialAnggota])

  // 3. Filter Tabel Anggota
  const anggotaYgDitampilkan = useMemo(() => {
    let result = tampilkanAnggota === 'Aktif' ? [...daftarAnggotaAktif] : [...daftarAnggotaKeluar]
    if (selectedResortFilter) result = result.filter((a) => a.resort === selectedResortFilter)
    if (filterBulanAnggota) {
      result = result.filter((a) => {
        const tglMasuk = a.createdAt || a.bukuTabungan?.[0]?.tgl
        if (!tglMasuk) return false
        return new Date(tglMasuk).toISOString().slice(0, 7) === filterBulanAnggota
      })
    }
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase()
      result = result.filter(
        (a) =>
          a.namaLengkap.toLowerCase().includes(query) ||
          a.noAnggota.toLowerCase().includes(query) ||
          a.noKtp.toLowerCase().includes(query)
      )
    }
    if (sortAnggota === 'terbaru') {
      result.sort((a, b) => {
        const tglA = new Date(a.createdAt || a.bukuTabungan?.[0]?.tgl || 0).getTime()
        const tglB = new Date(b.createdAt || b.bukuTabungan?.[0]?.tgl || 0).getTime()
        if (tglB !== tglA) return tglB - tglA
        return compareNoAnggota(b.noAnggota, a.noAnggota)
      })
    } else {
      result.sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    }
    return result
  }, [
    tampilkanAnggota,
    daftarAnggotaAktif,
    daftarAnggotaKeluar,
    selectedResortFilter,
    filterBulanAnggota,
    searchQuery,
    sortAnggota,
  ])

  // 4. Logika Resort Global
  const { gabunganResort, ringkasanResortGlobal } = useMemo(() => {
    const resortUnikDariDB = Array.from(new Set(initialAnggota.map((a) => a.resort).filter(Boolean)))
    const defaultResorts = [
      'Resort 1', 'Resort 2', 'Resort 3', 'Resort 4', 'Resort 5',
      'Resort 6', 'Resort 7', 'Resort 8', 'Resort 9', 'Resort 10',
    ]
    const gabungan = Array.from(new Set([...defaultResorts, ...resortUnikDariDB])).sort((a, b) =>
      compareNoAnggota(a, b)
    )

    const ringkasan = gabungan
      .map((resortName) => {
        const membersInResort = initialAnggota.filter(
          (a) => a.resort === resortName && a.statusAnggota === 'Aktif'
        )
        const totalSimpanan = membersInResort.reduce(
          (sum, a) => sum + a.simpananPokok + a.simpananWajib + a.simpananSukarela,
          0
        )
        const allActiveLoans = membersInResort.flatMap((a) =>
          a.pinjaman.filter((p: any) => p.status === 'Aktif')
        )
        const allLoansEver = membersInResort.flatMap((a) => a.pinjaman)
        const totalPeminjam = allActiveLoans.length
        const totalSisaPokok = allActiveLoans.reduce((sum, p) => sum + p.sisaPinjaman, 0)
        const targetJasa = allLoansEver.reduce(
          (sum, p) => sum + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)) * p.tenorBulan,
          0
        )
        const tagihanJasaBln = allActiveLoans.reduce(
          (sum, p) => sum + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)),
          0
        )

        return {
          resortName,
          jumlahAnggota: membersInResort.length,
          totalSimpanan,
          totalPeminjam,
          totalSisaPokok,
          targetJasa,
          tagihanJasaBln,
        }
      })
      .filter((r) => r.jumlahAnggota > 0)

    return { gabunganResort: gabungan, ringkasanResortGlobal: ringkasan }
  }, [initialAnggota])

  const [daftarResortMode, setDaftarResortMode] = useState<string[]>(gabunganResort)
  const [inputResortBaru, setInputResortBaru] = useState('')
  useEffect(() => {
    setDaftarResortMode(gabunganResort)
  }, [gabunganResort])

  const handleTambahResort = () => {
    if (inputResortBaru && !daftarResortMode.includes(inputResortBaru)) {
      setDaftarResortMode([...daftarResortMode, inputResortBaru].sort((a, b) => compareNoAnggota(a, b)))
      setInputResortBaru('')
      showToast(`Resort "${inputResortBaru}" ditambahkan ke daftar.`, 'success')
    }
  }

  // 5. Filter Tabel Pinjaman
  const semuaPinjamanTabel = useMemo(() => {
    let result = [...semuaPinjamanGlobal]
    if (resortTabelPinjaman !== '') result = result.filter((p) => p.resortAnggota === resortTabelPinjaman)
    if (filterBulanPinjaman !== '') {
      result = result.filter(
        (p) => new Date(p.tglPencairan).toISOString().slice(0, 7) === filterBulanPinjaman
      )
    }
    if (searchPinjamanQuery.trim() !== '') {
      const pq = searchPinjamanQuery.toLowerCase()
      result = result.filter(
        (p: any) =>
          p.namaAnggota.toLowerCase().includes(pq) ||
          p.noAnggota.toLowerCase().includes(pq) ||
          p.resortAnggota.toLowerCase().includes(pq)
      )
    }
    if (sortPinjaman === 'terbaru') {
      result.sort((a, b) => new Date(b.tglPencairan).getTime() - new Date(a.tglPencairan).getTime())
    } else if (sortPinjaman === 'terlama') {
      result.sort((a, b) => new Date(a.tglPencairan).getTime() - new Date(b.tglPencairan).getTime())
    } else {
      result.sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    }
    return result
  }, [semuaPinjamanGlobal, resortTabelPinjaman, filterBulanPinjaman, searchPinjamanQuery, sortPinjaman])

  const semuaPinjamanAktifTabel = useMemo(
    () => semuaPinjamanTabel.filter((p: any) => p.status === 'Aktif'),
    [semuaPinjamanTabel]
  )

  // 6. Filter Tabel Angsuran
  const semuaRiwayatBayar = useMemo(() => {
    let result = semuaPinjamanGlobal.flatMap((p: any) =>
      (p.riwayatAngsuran || []).map((r: any) => ({
        ...r,
        namaAnggota: p.namaAnggota,
        noAnggota: p.noAnggota,
        resortAnggota: p.resortAnggota,
        pokokAwal: p.jumlahPinjaman,
        tenorBulan: p.tenorBulan,
        bungaPersen: p.bungaPersen,
      }))
    )
    if (resortTabelAngsuran !== '') result = result.filter((r) => r.resortAnggota === resortTabelAngsuran)
    if (filterBulanAngsuran !== '') {
      result = result.filter(
        (r) => new Date(r.tglBayar).toISOString().slice(0, 7) === filterBulanAngsuran
      )
    }
    if (searchAngsuranQuery.trim() !== '') {
      const sq = searchAngsuranQuery.toLowerCase()
      result = result.filter(
        (r) => r.namaAnggota.toLowerCase().includes(sq) || r.noAnggota.toLowerCase().includes(sq)
      )
    }
    if (sortAngsuran === 'terbaru') {
      result.sort((a: any, b: any) => new Date(b.tglBayar).getTime() - new Date(a.tglBayar).getTime())
    } else if (sortAngsuran === 'terlama') {
      result.sort((a: any, b: any) => new Date(a.tglBayar).getTime() - new Date(b.tglBayar).getTime())
    } else {
      result.sort((a: any, b: any) => compareNoAnggota(a.noAnggota, b.noAnggota))
    }
    return result
  }, [semuaPinjamanGlobal, resortTabelAngsuran, filterBulanAngsuran, searchAngsuranQuery, sortAngsuran])

  // 7. Filter Buku Tabungan
  const { anggotaTerpilih, mutasiBukuTerpilih, indexUrutAnggota } = useMemo(() => {
    const terpilih = initialAnggota.find((a) => a.id === selectedAnggotaId)
    const idx =
      [...initialAnggota]
        .sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
        .findIndex((a) => a.id === selectedAnggotaId) + 1

    let mutasi = terpilih?.bukuTabungan ? [...terpilih.bukuTabungan] : []
    if (filterBulanBuku !== '') {
      mutasi = mutasi.filter(
        (row: any) => new Date(row.tgl).toISOString().slice(0, 7) === filterBulanBuku
      )
    }
    if (sortBuku === 'terbaru') {
      mutasi.sort((a: any, b: any) => new Date(b.tgl).getTime() - new Date(a.tgl).getTime())
    } else {
      mutasi.sort((a: any, b: any) => new Date(a.tgl).getTime() - new Date(b.tgl).getTime())
    }
    return { anggotaTerpilih: terpilih, mutasiBukuTerpilih: mutasi, indexUrutAnggota: idx }
  }, [initialAnggota, selectedAnggotaId, filterBulanBuku, sortBuku])

  // 8. Filter Tabel Jasa 0,5%
  const daftarJasaTabel = useMemo(() => {
    return [...daftarAnggotaAktif]
      .sort((a, b) => {
        if (sortJasa === 'terbaru') {
          const tglA = new Date(a.createdAt || a.bukuTabungan?.[0]?.tgl || 0).getTime()
          const tglB = new Date(b.createdAt || b.bukuTabungan?.[0]?.tgl || 0).getTime()
          if (tglB !== tglA) return tglB - tglA
          return compareNoAnggota(b.noAnggota, a.noAnggota)
        }
        return compareNoAnggota(a.noAnggota, b.noAnggota)
      })
      .filter((a) => (resortJasaTabelForm ? a.resort === resortJasaTabelForm : true))
      .filter((a) =>
        searchJasaQuery === ''
          ? true
          : a.namaLengkap.toLowerCase().includes(searchJasaQuery.toLowerCase()) ||
            a.noAnggota.toLowerCase().includes(searchJasaQuery.toLowerCase())
      )
  }, [daftarAnggotaAktif, sortJasa, resortJasaTabelForm, searchJasaQuery])

  // Dropdown Form Terfilter (dibatasi 150 opsi agar render tab instan)
  const opsiPencairanForm = useMemo(() => {
    return daftarAnggotaAktif.filter((a) => {
      const matchR = resortPinjamForm ? a.resort === resortPinjamForm : true
      const matchS =
        searchFormPencairan === ''
          ? true
          : a.namaLengkap.toLowerCase().includes(searchFormPencairan.toLowerCase()) ||
            a.noAnggota.toLowerCase().includes(searchFormPencairan.toLowerCase())
      return matchR && matchS
    })
  }, [daftarAnggotaAktif, resortPinjamForm, searchFormPencairan])

  const opsiAngsuranForm = useMemo(() => {
    return semuaPinjamanAktifGlobal.filter((p: any) => {
      const matchR = resortBayarForm ? p.resortAnggota === resortBayarForm : true
      const matchS =
        searchFormAngsuran === ''
          ? true
          : p.namaAnggota.toLowerCase().includes(searchFormAngsuran.toLowerCase()) ||
            p.noAnggota.toLowerCase().includes(searchFormAngsuran.toLowerCase())
      return matchR && matchS
    })
  }, [semuaPinjamanAktifGlobal, resortBayarForm, searchFormAngsuran])

  // Reset halaman ke 1 otomatis saat filter/pencarian berubah
  useEffect(() => { setPageAnggota(1) }, [tampilkanAnggota, selectedResortFilter, filterBulanAnggota, searchQuery, sortAnggota])
  useEffect(() => { setPagePinjaman(1) }, [resortTabelPinjaman, filterBulanPinjaman, searchPinjamanQuery, sortPinjaman])
  useEffect(() => { setPageAngsuran(1) }, [resortTabelAngsuran, filterBulanAngsuran, searchAngsuranQuery, sortAngsuran])
  useEffect(() => { setPageJasa(1) }, [resortJasaTabelForm, filterBulanJasa, searchJasaQuery, sortJasa])

  // ==========================================
  // HANDLER FORM ANGSURAN & EXPORT CSV
  // ==========================================
  const handlePilihPinjamanBayar = (pinjamanId: string) => {
    setSelectedPinjamanBayarId(pinjamanId)
    const p = semuaPinjamanAktifGlobal.find((item: any) => item.id === pinjamanId)
    if (p) {
      const saranPokok = Math.min(p.sisaPinjaman, Math.round(p.jumlahPinjaman / p.tenorBulan))
      const saranJasa = Math.round(p.jumlahPinjaman * (p.bungaPersen / 100))
      setInputBayarPokok(saranPokok)
      setInputBayarJasa(saranJasa)
    } else {
      setInputBayarPokok(0)
      setInputBayarJasa(0)
    }
  }

  const exportSemuaAnggotaCSV = () => {
    const headers = [
      'No Anggota', 'Nama Lengkap', 'No KTP', 'Alamat', 'Resort', 'Status',
      'Simpanan Pokok (Rp)', 'Simpanan Wajib (Rp)', 'Simpanan Sukarela Jasa 0,5% (Rp)',
      'Jumlah Simpanan (Rp)', 'Sisa Pokok Pinjaman (Rp)', 'Jasa Pinjaman Terbayar (Rp)',
    ]
    const sortedExport = [...initialAnggota].sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
    const rows = sortedExport.map((a) => {
      const sisaPokok = a.pinjaman
        .filter((p: any) => p.status === 'Aktif')
        .reduce((sum: number, p: any) => sum + p.sisaPinjaman, 0)
      const jasaPaid = a.pinjaman.reduce((sum: number, p: any) => sum + (p.jasaTerbayar || 0), 0)
      return [
        `"${a.noAnggota}"`, `"${a.namaLengkap}"`, `"${a.noKtp}"`, `"${a.alamat}"`, `"${a.resort}"`,
        `"${a.statusAnggota}"`, a.simpananPokok, a.simpananWajib, a.simpananSukarela,
        a.simpananPokok + a.simpananWajib + a.simpananSukarela, sisaPokok, jasaPaid,
      ]
    })
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n')
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csvContent))
    link.setAttribute('download', `Rekap_Koperasi_Mulya_Budi_Mandiri_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('File CSV rekap anggota berhasil diunduh.', 'success')
  }

  const exportSatuAnggotaCSV = (agt: any) => {
    const totalSimpanan = agt.simpananPokok + agt.simpananWajib + agt.simpananSukarela
    const sisaPokok = agt.pinjaman
      .filter((p: any) => p.status === 'Aktif')
      .reduce((sum: number, p: any) => sum + p.sisaPinjaman, 0)

    const headerBuku = ['BUKU - SIMPANAN ANGGOTA KOPERASI MULYA BUDI MANDIRI', '', '', '', '', '', '', `Nomor Anggota:,${agt.noAnggota}`]
    const infoAnggota1 = [
      `Nama:,${agt.namaLengkap}`, `Alamat:,${agt.alamat}`, `Total Simpanan:,${totalSimpanan}`,
      `Sisa Pokok Pinjaman:,${sisaPokok}`, '',
      'Tgl.,Nomor Bukti,Uraian,+/-,,Simpanan Pokok,Simpanan Wajib,Simpanan Sukarela,Simpanan Lain-lain,JUMLAH SIMPANAN,Keterangan paraf Petugas',
    ]
    const mutasiRows = agt.bukuTabungan.map((row: any, idx: number) => {
      const r = parseRincianSimpanan(row)
      const tanda = row.debet > 0 ? '-' : '+'
      const tglStr = new Date(row.tgl).toLocaleDateString('id-ID')
      const noBukti = `BKT-${String(idx + 1).padStart(3, '0')}`
      return `${tglStr},${noBukti},"${r.uraian}",${tanda},,${r.pokok},${r.wajib},${r.sukarela},${r.lain},${row.saldo},Sah / Paraf`
    })
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [...headerBuku, ...infoAnggota1, ...mutasiRows].join('\n')
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csvContent))
    link.setAttribute('download', `Buku_Simpanan_${agt.noAnggota}_${agt.namaLengkap}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`CSV Buku Simpanan ${agt.namaLengkap} diunduh.`, 'success')
  }

  const peminjamTerpilihForm = initialAnggota.find((a) => a.id === peminjamIdForm)
  const saldoSimpananPeminjam = peminjamTerpilihForm
    ? peminjamTerpilihForm.simpananPokok + peminjamTerpilihForm.simpananWajib + peminjamTerpilihForm.simpananSukarela
    : 0
  const hasilSimulasi = hitungPinjaman(simPinjaman, tenorNum, bungaNum, saldoSimpananPeminjam)

  // ==========================================
  // HALAMAN LOGIN FULL SCREEN (GOOGLE AUTH)
  // ==========================================
  if (!role && status !== 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 to-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-8 md:p-12 max-w-md w-full text-center relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-32 h-32 bg-emerald-100 rounded-full blur-3xl opacity-60"></div>
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-blue-100 rounded-full blur-3xl opacity-60"></div>
          <div className="relative z-10">
            <div className="bg-emerald-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <ShieldCheck className="w-10 h-10 text-emerald-700" />
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 tracking-tight mb-2">Koperasi Mulya Budi</h1>
            <p className="text-slate-500 text-sm mb-10 font-medium">Sistem Informasi Simpan Pinjam</p>
            <button
              onClick={() => signIn('google')}
              className="w-full flex items-center justify-center gap-3 bg-white border-2 border-slate-200 hover:border-emerald-500 text-slate-700 hover:bg-emerald-50 font-bold py-3.5 px-4 rounded-xl transition shadow-sm mb-5 group"
            >
              <svg className="w-5 h-5 group-hover:scale-110 transition" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Login Admin (Google)
            </button>
            <div className="relative flex py-3 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink-0 mx-4 text-slate-400 text-xs font-semibold uppercase tracking-widest">atau</span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>
            <button
              onClick={() => setIsKetuaMode(true)}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3.5 px-4 rounded-xl transition mt-5 flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" /> Masuk Mode Monitoring
            </button>
            <p className="text-[11px] text-slate-400 mt-4">Diamankan dengan Google OAuth 2.0</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <ToastNotification message={toast?.message || ''} type={toast?.type || 'success'} onClose={() => setToast(null)} />

      {/* HEADER NAVBAR */}
      <header className="bg-emerald-800 text-white shadow-md print:hidden sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">KOPERASI MULYA BUDI MANDIRI</h1>
            <p className="text-emerald-200 text-sm">Bagelen • Sistem Simpan Pinjam (Bunga Putus)</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div
              className={`px-4 py-1.5 rounded-full text-xs font-bold border flex items-center gap-2 ${
                role === 'ADMIN'
                  ? 'bg-emerald-900 border-emerald-600 text-emerald-100'
                  : 'bg-amber-900 border-amber-600 text-amber-100'
              }`}
            >
              {role === 'ADMIN' ? <ShieldCheck className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {role === 'ADMIN' ? `Super Admin (${session?.user?.name || 'Aktif'})` : 'Mode Monitoring (Pak Ketua)'}
            </div>
            <button
              onClick={() => (role === 'ADMIN' ? signOut() : setIsKetuaMode(false))}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-semibold text-sm shadow transition"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      {/* BANNER MODE KETUA */}
      {role === 'KETUA' && (
        <div className="bg-amber-100 border-b border-amber-300 text-amber-900 px-6 py-2.5 text-center text-sm font-medium print:hidden">
          <Lock className="w-4 h-4 inline-block mr-1" />
          Mode Pantau Aktif (Pak Ketua): Hak akses untuk menambah, menghapus, atau mengubah transaksi sedang dikunci.
        </div>
      )}

      {/* MENU NAVIGASI TAB (RATA KIRI-KANAN PENUH) */}
      <div className="max-w-7xl mx-auto px-6 pt-6 print:hidden">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => pindahTab('RINGKASAN')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'RINGKASAN'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" /> Dashboard
          </button>
          <button
            onClick={() => pindahTab('ANGGOTA')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'ANGGOTA'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" /> Data Resort & Anggota ({totalAnggotaAktifCount})
          </button>
          <button
            onClick={() => pindahTab('PINJAMAN')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'PINJAMAN'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" /> Pinjaman & Angsuran
          </button>
          <button
            onClick={() => pindahTab('BUKU_TABUNGAN')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'BUKU_TABUNGAN'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" /> Buku Simpanan
          </button>
          <button
            onClick={() => pindahTab('TABEL_JASA_05')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'TABEL_JASA_05'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <BookMarked className="w-4 h-4 shrink-0" /> Tabel Jasa 0,5%
          </button>
          <button
            onClick={() => pindahTab('INPUT_TRANSAKSI')}
            className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
              activeTab === 'INPUT_TRANSAKSI'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" /> Input Simpanan
          </button>
        </div>
      </div>

      {/* KONTEN UTAMA */}
      <main
        className={`max-w-7xl mx-auto px-6 py-6 transition-opacity ${
          isSwitchingTab ? 'opacity-70' : 'opacity-100'
        } ${kuitansiModal || kartuPinjamanModal ? 'print:hidden' : ''}`}
      >
        {/* ==============================================
            TAB 1: DASHBOARD UTAMA
        ============================================== */}
        {activeTab === 'RINGKASAN' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-emerald-800 to-emerald-950 text-white p-8 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-center gap-6">
              <div className="space-y-2">
                <span className="bg-emerald-700/80 text-emerald-100 text-xs px-3 py-1 rounded-full font-semibold uppercase tracking-wider">
                  Sistem Bunga Putus • Koperasi Simpan Pinjam
                </span>
                <h2 className="text-3xl font-extrabold tracking-tight">Selamat Datang di Koperasi Mulya Budi Mandiri</h2>
                <p className="text-emerald-200 text-sm max-w-xl leading-relaxed">
                  Pantau seluruh sirkulasi kas simpanan, pokok pinjaman beredar, jasa pinjaman, dan pembagian jasa sukarela 0,5% secara terpisah dan transparan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Total Kas Simpanan</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-2">Rp {totalSeluruhSimpanan.toLocaleString('id-ID')}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between text-xs text-slate-500">
                  <span>Pokok + Wajib + Sukarela</span>
                  <span className="font-semibold text-emerald-700">{totalAnggotaAktifCount} Aktif</span>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Simpanan Pokok & Wajib</p>
                  <p className="text-2xl font-extrabold text-slate-800 mt-2">
                    Rp {(totalSimpananPokok + totalSimpananWajib).toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">Pokok Rp10rb | Wajib Rp5rb/bln</div>
              </div>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">Simpanan Sukarela (0,5%)</p>
                  <p className="text-2xl font-extrabold text-blue-700 mt-2">Rp {totalSimpananSukarela.toLocaleString('id-ID')}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">Berjasa 0,5% setiap bulan</div>
              </div>

              <div className="bg-amber-50/70 p-6 rounded-2xl shadow-sm border border-amber-200 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase text-amber-900 tracking-wider">Total Sisa Piutang Hutang</p>
                  <div className="mt-2 space-y-1.5">
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs font-semibold text-slate-600">Pokok Pinjaman:</span>
                      <span className="text-lg font-extrabold text-amber-700">Rp {totalSisaPokokPiutangGlobal.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs font-semibold text-slate-600">Jasa / Bln Berjalan:</span>
                      <span className="text-sm font-bold text-blue-700">Rp {totalJasaBerjalanBulanIniGlobal.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 pt-2 border-t border-amber-200/80 flex justify-between text-[11px] text-amber-900 font-medium">
                  <span>Jasa Masuk: Rp {totalJasaSudahMasukGlobal.toLocaleString('id-ID')}</span>
                  <span>{semuaPinjamanAktifGlobal.length} Aktif</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" /> Pintasan Menu Cepat
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <button
                  onClick={() => pindahTab('ANGGOTA')}
                  className="p-5 rounded-xl border-2 border-slate-100 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition shadow-sm group"
                >
                  <UserPlus className="w-7 h-7 text-emerald-700 mb-3 group-hover:scale-110 transition-transform" />
                  <p className="font-bold text-[15px] text-slate-800">Data & Daftar Anggota</p>
                  <p className="text-xs text-slate-500 mt-1">Kelola biodata, resort, status, & tambah anggota baru</p>
                </button>
                <button
                  onClick={() => pindahTab('PINJAMAN')}
                  className="p-5 rounded-xl border-2 border-slate-100 hover:border-amber-500 hover:bg-amber-50/50 text-left transition shadow-sm group"
                >
                  <CreditCard className="w-7 h-7 text-amber-600 mb-3 group-hover:scale-110 transition-transform" />
                  <p className="font-bold text-[15px] text-slate-800">Pinjaman & Angsuran</p>
                  <p className="text-xs text-slate-500 mt-1">Sistem bunga putus, input angsuran & cetak kartu</p>
                </button>
                <button
                  onClick={() => pindahTab('BUKU_TABUNGAN')}
                  className="p-5 rounded-xl border-2 border-slate-100 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition shadow-sm group"
                >
                  <BookOpen className="w-7 h-7 text-emerald-700 mb-3 group-hover:scale-110 transition-transform" />
                  <p className="font-bold text-[15px] text-slate-800">Cetak Buku Simpanan</p>
                  <p className="text-xs text-slate-500 mt-1">Laporan mutasi 7 kolom bergaya buku resmi koperasi</p>
                </button>
                <button
                  onClick={() => pindahTab('TABEL_JASA_05')}
                  className="p-5 rounded-xl border-2 border-slate-100 hover:border-blue-500 hover:bg-blue-50/50 text-left transition shadow-sm group"
                >
                  <BookMarked className="w-7 h-7 text-blue-600 mb-3 group-hover:scale-110 transition-transform" />
                  <p className="font-bold text-[15px] text-slate-800">Tabel Jasa 0,5%</p>
                  <p className="text-xs text-slate-500 mt-1">Buku catatan riwayat pembagian jasa sukarela bulanan</p>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==============================================
            TAB 2: PENDAFTARAN & DATA ANGGOTA
        ============================================== */}
        {activeTab === 'ANGGOTA' && (
          <div className="space-y-8">
            <div>
              <div className="flex justify-between items-end mb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                     Ringkasan Global Per Resort
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Klik pada salah satu resort di bawah untuk melihat daftar anggota spesifik di resort tersebut.
                  </p>
                </div>
                {selectedResortFilter && (
                  <button
                    onClick={() => setSelectedResortFilter(null)}
                    className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition"
                  >
                    Tampilkan Semua Resort
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {ringkasanResortGlobal.map((r, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedResortFilter(r.resortName)}
                    className={`p-5 rounded-xl border-2 transition cursor-pointer shadow-sm group ${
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
                        <strong className="text-emerald-700">Rp {r.totalSimpanan.toLocaleString('id-ID')}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total Sisa Pokok Hutang:</span>
                        <strong className="text-amber-700">Rp {r.totalSisaPokok.toLocaleString('id-ID')}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Peminjam Aktif:</span>
                        <strong>{r.totalPeminjam} Orang</strong>
                      </div>
                      <div className="pt-2 border-t border-slate-100 mt-2">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Total Jasa (Estimasi Lunas):</span>
                          <strong className="text-slate-800">Rp {r.targetJasa.toLocaleString('id-ID')}</strong>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Tagihan Jasa / Bln:</span>
                          <strong className="text-blue-700">Rp {r.tagihanJasaBln.toLocaleString('id-ID')}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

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
                    else showToast('Sukses! Anggota baru berhasil didaftarkan.', 'success')
                    setIsPending(false)
                  }}
                  className="grid grid-cols-1 md:grid-cols-6 gap-4"
                >
                  <input type="text" name="noAnggota" placeholder="No Anggota (Mis: 01)" required className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  <input type="text" name="namaLengkap" placeholder="Nama Lengkap" required className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  <input type="text" name="noKtp" placeholder="Nomor KTP (NIK)" required className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  <input type="text" name="alamat" placeholder="Alamat Lengkap" required className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  <div className="flex flex-col gap-1">
                    <select name="resort" required className="border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-emerald-800">
                      {daftarResortMode.map((r, i) => (
                        <option key={i} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <input type="number" name="simpananSukarela" placeholder="Sukarela Awal (Rp)" className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />

                  <div className="md:col-span-6 flex flex-wrap justify-between items-start gap-4 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200 w-full md:w-auto">
                      <input
                        type="text"
                        value={inputResortBaru}
                        onChange={(e) => setInputResortBaru(e.target.value)}
                        placeholder="Ketik Resort Baru..."
                        className="text-xs px-2 py-1.5 border rounded w-36"
                      />
                      <button type="button" onClick={handleTambahResort} className="bg-slate-200 hover:bg-slate-300 px-3 py-1.5 text-xs font-semibold rounded">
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
                <h3 className="font-bold text-slate-800">
                  Tabel Anggota {selectedResortFilter ? `di ${selectedResortFilter}` : '& Simpanan'}
                </h3>
                <div className="flex bg-slate-100 p-1 rounded-lg">
                  <button
                    onClick={() => setTampilkanAnggota('Aktif')}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      tampilkanAnggota === 'Aktif' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    Anggota Aktif
                  </button>
                  <button
                    onClick={() => setTampilkanAnggota('Keluar')}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      tampilkanAnggota === 'Keluar' ? 'bg-red-50 text-red-700 shadow-sm' : 'text-slate-500'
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
                    onChange={(e) => setSortAnggota(e.target.value as 'noAnggota' | 'terbaru')}
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="noAnggota">Urut No Anggota</option>
                    <option value="terbaru">Baru Saja Masuk</option>
                  </select>
                </div>
                <input
                  type="month"
                  value={filterBulanAnggota}
                  onChange={(e) => setFilterBulanAnggota(e.target.value)}
                  title="Filter Bulan & Tahun Masuk"
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {filterBulanAnggota && (
                  <button onClick={() => setFilterBulanAnggota('')} className="text-xs text-red-600 hover:underline font-semibold">
                    Reset Bulan
                  </button>
                )}
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    placeholder="Cari Nama / No Anggota..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm w-56 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  onClick={exportSemuaAnggotaCSV}
                  className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Unduh CSV
                </button>
              </div>
            </div>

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
                    <th className="py-3 px-4 text-center">Aksi (Admin)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {anggotaYgDitampilkan.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">Belum ada anggota di kategori / pencarian ini.</td>
                    </tr>
                  ) : (
                    anggotaYgDitampilkan
                      .slice((pageAnggota - 1) * PER_PAGE, pageAnggota * PER_PAGE)
                      .map((a) => {
                        const totalSimpanan = a.simpananPokok + a.simpananWajib + a.simpananSukarela
                        const sisaPokokPinjaman = a.pinjaman
                          .filter((p: any) => p.status === 'Aktif')
                          .reduce((sum: number, p: any) => sum + p.sisaPinjaman, 0)
                        const totalJasaPinjamanTerbayar = a.pinjaman.reduce(
                          (sum: number, p: any) => sum + (p.jasaTerbayar || 0),
                          0
                        )
                        const jasaBulananAktif = a.pinjaman
                          .filter((p: any) => p.status === 'Aktif')
                          .reduce((sum: number, p: any) => sum + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)), 0)

                        return (
                          <tr
                            key={a.id}
                            className={a.statusAnggota === 'Keluar' ? 'bg-red-50/40' : 'hover:bg-emerald-50/40 transition'}
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">{a.noAnggota}</td>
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
                            <td className="py-3 px-4 text-right font-bold text-emerald-700">Rp {totalSimpanan.toLocaleString('id-ID')}</td>
                            <td className="py-3 px-4 text-right font-bold text-amber-700 bg-amber-50/40">
                              {sisaPokokPinjaman > 0 ? `Rp ${sisaPokokPinjaman.toLocaleString('id-ID')}` : 'Rp 0'}
                            </td>
                            <td className="py-3 px-4 text-right bg-blue-50/40 text-blue-700 font-bold">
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
                                    onClick={() => {
                                      setSelectedAnggotaId(a.id)
                                      pindahTab('BUKU_TABUNGAN')
                                    }}
                                    className="w-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-2.5 py-1 rounded text-xs font-semibold"
                                  >
                                    Buku
                                  </button>
                                  <button
                                    onClick={() => exportSatuAnggotaCSV(a)}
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
                                          showToast(`Anggota ${a.namaLengkap} dipindahkan ke daftar Keluar.`, 'success')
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
                                              if (!confirm(`PERINGATAN! Anggota ini masih memiliki hutang Rp ${sisaPokokPinjaman.toLocaleString('id-ID')}. Tetap keluarkan?`))
                                                e.preventDefault()
                                            } else if (!confirm('Keluarkan anggota ini dari daftar aktif? (Riwayat tabungan tetap aman)')) {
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
                                            showToast(`Anggota ${a.namaLengkap} berhasil dipulihkan ke Aktif.`, 'success')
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
                                            showToast(`Data anggota ${a.namaLengkap} telah dihapus permanen.`, 'success')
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
                                              if (!confirm('HAPUS PERMANEN? Seluruh data riwayat simpanan dan pinjaman anggota ini akan musnah selamanya dan tidak bisa dikembalikan. Lanjutkan?'))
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
                totalItems={anggotaYgDitampilkan.length}
                perPage={PER_PAGE}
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
                      }
                      setIsPending(false)
                    }}
                    className="space-y-3"
                  >
                    <input type="hidden" name="anggotaId" value={editAnggotaModal.id} />
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">No Anggota</label>
                      <input type="text" name="noAnggota" defaultValue={editAnggotaModal.noAnggota} required className="w-full border rounded px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
                      <input type="text" name="namaLengkap" defaultValue={editAnggotaModal.namaLengkap} required className="w-full border rounded px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">No KTP (NIK)</label>
                      <input type="text" name="noKtp" defaultValue={editAnggotaModal.noKtp} required className="w-full border rounded px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Alamat</label>
                      <input type="text" name="alamat" defaultValue={editAnggotaModal.alamat} required className="w-full border rounded px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Resort</label>
                      <select name="resort" defaultValue={editAnggotaModal.resort} required className="w-full border rounded px-3 py-2 text-sm font-bold text-emerald-800">
                        {daftarResortMode.map((r, i) => (
                          <option key={i} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2 pt-3">
                      <button type="button" onClick={() => setEditAnggotaModal(null)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold transition">
                        Batal
                      </button>
                      <button type="submit" disabled={isPending} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition disabled:opacity-50">
                        {isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==============================================
            TAB 3: PINJAMAN & ANGSURAN
        ============================================== */}
        {activeTab === 'PINJAMAN' && (
          <div className="space-y-6">
            {role === 'ADMIN' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* FORM 1: PENCAIRAN PINJAMAN BARU */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-emerald-700" /> Pencairan Pinjaman Baru
                  </h2>
                  <form
                    action={async (formData) => {
                      setIsPending(true)
                      const res = await ajukanPinjaman(formData)
                      if (res?.error) showToast(res.error, 'error')
                      else {
                        showToast('Sukses! Pinjaman baru berhasil dicairkan.', 'success')
                        setPeminjamIdForm('')
                        setSimPinjaman(5000000)
                      }
                      setIsPending(false)
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-3 mb-3">
                      <div>
                        <label className="block text-xs font-bold text-emerald-700 mb-1">Filter Resort (Opsional)</label>
                        <select
                          value={resortPinjamForm}
                          onChange={(e) => {
                            setResortPinjamForm(e.target.value)
                            setPeminjamIdForm('')
                          }}
                          className="w-full border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
                        >
                          <option value="">-- Semua Resort --</option>
                          {daftarResortMode.map((r, i) => (
                            <option key={i} value={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Pilih Anggota Aktif (Urut No Anggota)</label>
                        <div className="flex gap-2">
                          <div className="relative w-1/3">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                              <Search className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                            <input
                              type="text"
                              placeholder="Cari..."
                              value={searchFormPencairan}
                              onChange={(e) => setSearchFormPencairan(e.target.value)}
                              className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <select
                            name="anggotaId"
                            value={peminjamIdForm}
                            onChange={(e) => setPeminjamIdForm(e.target.value)}
                            required
                            className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          >
                            <option value="">-- Pilih Anggota ({opsiPencairanForm.length}) --</option>
                            {opsiPencairanForm.slice(0, 150).map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.noAnggota} - {a.namaLengkap} ({a.resort})
                              </option>
                            ))}
                            {opsiPencairanForm.length > 150 && (
                              <option disabled>-- Ketik di kolom Cari / pilih Resort untuk lainnya --</option>
                            )}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-emerald-700" /> Tanggal Pinjam
                        </label>
                        <input
                          type="date"
                          name="tglPencairan"
                          value={tglPencairanForm}
                          onChange={(e) => setTglPencairanForm(e.target.value)}
                          required
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Jumlah Pinjaman (Rp)</label>
                        <input
                          type="number"
                          name="jumlahPinjaman"
                          value={simPinjaman}
                          onChange={(e) => setSimPinjaman(Number(e.target.value))}
                          step={100000}
                          min={100000}
                          required
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Tenor & Jasa Bulanan</label>
                        <select
                          name="paketTenor"
                          value={paketTenor}
                          onChange={(e) => setPaketTenor(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                        >
                          {OPSI_TENOR_PINJAMAN.map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-xs space-y-2 text-emerald-950">
                      <p className="font-bold text-sm text-emerald-900">Rincian Pinjaman (Sistem Bunga Putus):</p>
                      <div className="flex justify-between">
                        <span>Pokok Pinjaman Diterima Bersih:</span>
                        <span className="font-bold text-base">Rp {hasilSimulasi.jumlahPinjaman.toLocaleString('id-ID')}</span>
                      </div>
                      <div className="flex justify-between text-blue-800 mt-2">
                        <span>Target Jasa Pinjaman ({hasilSimulasi.bungaPersen}%) / Bln:</span>
                        <span className="font-semibold">Rp {hasilSimulasi.jasaBulanan.toLocaleString('id-ID')} / bln</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isPending}
                      className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 rounded-lg text-sm transition disabled:opacity-50"
                    >
                      {isPending ? 'Menyimpan Pinjaman...' : 'Cairkan Pinjaman'}
                    </button>
                  </form>
                </div>

                {/* FORM 2: PEMBAYARAN ANGSURAN */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                  <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-amber-600" /> Pembayaran Angsuran
                  </h2>
                  <form
                    action={async (formData) => {
                      setIsPending(true)
                      await bayarAngsuran(formData)
                      showToast(
                        `Pembayaran angsuran Rp ${(inputBayarPokok + inputBayarJasa).toLocaleString('id-ID')} berhasil dicatat!`,
                        'success'
                      )
                      setSelectedPinjamanBayarId('')
                      setInputBayarPokok(0)
                      setInputBayarJasa(0)
                      setIsPending(false)
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-3 mb-3">
                      <div>
                        <label className="block text-xs font-bold text-amber-700 mb-1">Filter Resort (Opsional)</label>
                        <select
                          value={resortBayarForm}
                          onChange={(e) => {
                            setResortBayarForm(e.target.value)
                            setSelectedPinjamanBayarId('')
                            setInputBayarPokok(0)
                            setInputBayarJasa(0)
                          }}
                          className="w-full border border-amber-200 bg-amber-50 rounded-lg px-3 py-2 text-sm text-amber-900"
                        >
                          <option value="">-- Semua Resort --</option>
                          {daftarResortMode.map((r, i) => (
                            <option key={i} value={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Pilih Pinjaman Aktif (Urut No Anggota)</label>
                        <div className="flex gap-2">
                          <div className="relative w-1/3">
                            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                              <Search className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                            <input
                              type="text"
                              placeholder="Cari..."
                              value={searchFormAngsuran}
                              onChange={(e) => setSearchFormAngsuran(e.target.value)}
                              className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                          <select
                            name="pinjamanId"
                            value={selectedPinjamanBayarId}
                            onChange={(e) => handlePilihPinjamanBayar(e.target.value)}
                            required
                            className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          >
                            <option value="">-- Pilih Pinjaman Anggota ({opsiAngsuranForm.length}) --</option>
                            {opsiAngsuranForm.slice(0, 150).map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.noAnggota} - {p.namaAnggota} (Sisa Pokok: Rp{p.sisaPinjaman.toLocaleString('id-ID')})
                              </option>
                            ))}
                            {opsiAngsuranForm.length > 150 && (
                              <option disabled>-- Ketik di kolom Cari / pilih Resort untuk lainnya --</option>
                            )}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-amber-600" /> Tanggal Pembayaran
                        </label>
                        <input
                          type="date"
                          name="tglBayar"
                          value={tglBayarForm}
                          onChange={(e) => setTglBayarForm(e.target.value)}
                          required
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Bayar Pokok (Rp)</label>
                        <input
                          type="number"
                          name="bayarPokok"
                          value={inputBayarPokok}
                          onChange={(e) => setInputBayarPokok(Number(e.target.value))}
                          min={0}
                          required
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-amber-800"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Bayar Jasa (Rp)</label>
                        <input
                          type="number"
                          name="bayarJasa"
                          value={inputBayarJasa}
                          onChange={(e) => setInputBayarJasa(Number(e.target.value))}
                          min={0}
                          required
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-blue-800"
                        />
                      </div>
                    </div>

                    {selectedPinjamanBayarId && (
                      <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg flex flex-wrap justify-between items-center gap-2 text-xs">
                        <div>
                          <span className="text-slate-600">Total Diterima: </span>
                          <strong className="text-sm text-emerald-800">
                            Rp {(inputBayarPokok + inputBayarJasa).toLocaleString('id-ID')}
                          </strong>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const p = semuaPinjamanAktifGlobal.find((x: any) => x.id === selectedPinjamanBayarId)
                              if (p) {
                                setInputBayarPokok(0)
                                setInputBayarJasa(Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)))
                              }
                            }}
                            className="bg-blue-100 hover:bg-blue-200 text-blue-900 px-2 py-1 rounded font-semibold"
                          >
                            Jasa Saja
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const p = semuaPinjamanAktifGlobal.find((x: any) => x.id === selectedPinjamanBayarId)
                              if (p) setInputBayarPokok(p.sisaPinjaman)
                            }}
                            className="bg-amber-200 hover:bg-amber-300 text-amber-950 px-2.5 py-1 rounded font-semibold"
                          >
                            Isi Lunas Sisa Pokok
                          </button>
                        </div>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={isPending}
                      className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold py-2.5 rounded-lg text-sm transition disabled:opacity-50"
                    >
                      {isPending ? 'Menyimpan Pembayaran...' : 'Simpan Pembayaran'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* 1. TABEL DAFTAR HUTANG PINJAMAN ANGGOTA */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
              <div className="p-4 bg-emerald-900 text-white flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h3 className="font-bold text-sm uppercase tracking-wider">1. Tabel Daftar Hutang Pinjaman Anggota</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-emerald-800 border border-emerald-700 rounded-lg px-2 py-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300" />
                    <select
                      value={sortPinjaman}
                      onChange={(e) => setSortPinjaman(e.target.value as 'terbaru' | 'terlama' | 'noAnggota')}
                      className="bg-transparent text-white text-xs font-semibold focus:outline-none"
                    >
                      <option value="noAnggota" className="bg-white text-slate-800">Urut No Anggota</option>
                      <option value="terbaru" className="bg-white text-slate-800">Baru Saja Cair</option>
                      <option value="terlama" className="bg-white text-slate-800">Terlama Dicairkan</option>
                    </select>
                  </div>
                  <input
                    type="month"
                    value={filterBulanPinjaman}
                    onChange={(e) => setFilterBulanPinjaman(e.target.value)}
                    title="Filter Bulan & Tahun Pinjaman"
                    className="bg-emerald-800 border border-emerald-700 text-white rounded-lg px-2 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  {filterBulanPinjaman && (
                    <button onClick={() => setFilterBulanPinjaman('')} className="text-xs bg-red-600 px-2 py-1 rounded text-white font-bold">
                      X
                    </button>
                  )}
                  <select
                    value={resortTabelPinjaman}
                    onChange={(e) => setResortTabelPinjaman(e.target.value)}
                    className="bg-emerald-800 border border-emerald-700 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  >
                    <option value="" className="bg-white text-slate-800">-- All Resort --</option>
                    {daftarResortMode.map((r, i) => (
                      <option key={i} value={r} className="bg-white text-slate-800">{r}</option>
                    ))}
                  </select>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Search className="w-3.5 h-3.5 text-emerald-300" />
                    </div>
                    <input
                      type="text"
                      placeholder="Cari Peminjam..."
                      value={searchPinjamanQuery}
                      onChange={(e) => setSearchPinjamanQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-emerald-800 border border-emerald-700 text-white placeholder-emerald-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400 w-44"
                    />
                  </div>
                  <span className="text-xs bg-emerald-800 px-3 py-1.5 rounded-full border border-emerald-700 font-bold">
                    {semuaPinjamanAktifTabel.length} Aktif
                  </span>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Tgl Pinjam</th>
                    <th className="py-3 px-4">Anggota</th>
                    <th className="py-3 px-4 text-center">Resort</th>
                    <th className="py-3 px-4 text-right">Pokok Awal</th>
                    <th className="py-3 px-4 text-right bg-blue-50">Total Jasa (Estimasi Lunas)</th>
                    <th className="py-3 px-4 text-right text-blue-800">Tagihan Jasa / Bln</th>
                    <th className="py-3 px-4 text-center">Tenor & Jasa</th>
                    <th className="py-3 px-4 text-right text-amber-800">Sisa Pokok</th>
                    <th className="py-3 px-4 text-center">Kartu Angsuran</th>
                    {role === 'ADMIN' && <th className="py-3 px-4 text-center text-red-600">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {semuaPinjamanTabel.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">Tidak ada data pinjaman yang cocok.</td>
                    </tr>
                  ) : (
                    semuaPinjamanTabel
                      .slice((pagePinjaman - 1) * PER_PAGE, pagePinjaman * PER_PAGE)
                      .map((p: any) => {
                        const jasaPerBulan = Math.round(p.jumlahPinjaman * (p.bungaPersen / 100))
                        const totalJasaEstimasiLunas = jasaPerBulan * p.tenorBulan

                        return (
                          <tr
                            key={p.id}
                            className={`transition ${p.status === 'Lunas' ? 'bg-slate-50 opacity-75' : 'hover:bg-emerald-50'}`}
                          >
                            <td className="py-3 px-4 font-mono text-xs cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              {new Date(p.tglPencairan).toLocaleDateString('id-ID')}
                            </td>
                            <td className="py-3 px-4 font-bold text-emerald-900 cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              {p.noAnggota} - {p.namaAnggota}
                            </td>
                            <td className="py-3 px-4 text-center cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-200">
                                {p.resortAnggota}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              Rp {p.jumlahPinjaman.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right cursor-pointer font-bold text-blue-700 bg-blue-50/40" onClick={() => setKartuPinjamanModal(p)}>
                              Rp {totalJasaEstimasiLunas.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right cursor-pointer font-semibold text-blue-900" onClick={() => setKartuPinjamanModal(p)}>
                              Rp {jasaPerBulan.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-center cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              {p.tenorBulan} Bln ({p.bungaPersen}%)
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-amber-700 cursor-pointer" onClick={() => setKartuPinjamanModal(p)}>
                              {p.status === 'Lunas' ? 'LUNAS' : `Rp ${p.sisaPinjaman.toLocaleString('id-ID')}`}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button onClick={() => setKartuPinjamanModal(p)} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded text-xs font-semibold">
                                Buka Kartu
                              </button>
                            </td>
                            {role === 'ADMIN' && (
                              <td className="py-3 px-4 text-center">
                                <div className="flex justify-center gap-1.5">
                                  <button
                                    type="button"
                                    title="Edit Data Pinjaman"
                                    className="text-amber-600 hover:text-amber-800 hover:bg-amber-50 p-1.5 rounded transition"
                                    onClick={() =>
                                      setEditPinjamanModal({
                                        id: p.id,
                                        nama: p.namaAnggota,
                                        noAnggota: p.noAnggota,
                                        tglSaatIni: new Date(p.tglPencairan).toISOString().slice(0, 10),
                                        pokokAwal: p.jumlahPinjaman,
                                        paketTenorSekarang: `${p.tenorBulan}-${p.bungaPersen}`,
                                      })
                                    }
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <form
                                    action={async (formData) => {
                                      setIsPending(true)
                                      const r: any = await hapusRiwayatPinjaman(formData)
                                      if (r?.error) showToast(r.error, 'error')
                                      else showToast('Dihapus!', 'success')
                                      setIsPending(false)
                                    }}
                                  >
                                    <input type="hidden" name="pinjamanId" value={p.id} />
                                    <button
                                      type="submit"
                                      disabled={isPending}
                                      title="Hapus Pinjaman Permanen"
                                      className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded transition disabled:opacity-50"
                                      onClick={(e) => {
                                        if (!confirm('HAPUS PINJAMAN INI?\nData pokok hutang dan seluruh riwayat pembayaran angsuran untuk pinjaman ini akan dihapus permanen.\nLanjutkan?'))
                                          e.preventDefault()
                                      }}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </form>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })
                  )}
                  {semuaPinjamanTabel.length > 0 && (
                    <tr className="bg-slate-200 font-extrabold text-slate-800 border-t-2 border-slate-400">
                      <td colSpan={3} className="py-3 px-4 text-right uppercase">Total:</td>
                      <td className="py-3 px-4 text-right">
                        Rp {semuaPinjamanTabel.reduce((acc: number, p: any) => acc + p.jumlahPinjaman, 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-right bg-blue-100 text-blue-800">
                        Rp {semuaPinjamanTabel.reduce((acc: number, p: any) => acc + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)) * p.tenorBulan, 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-right text-blue-900">
                        Rp {semuaPinjamanTabel.reduce((acc: number, p: any) => acc + Math.round(p.jumlahPinjaman * (p.bungaPersen / 100)), 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4"></td>
                      <td className="py-3 px-4 text-right text-amber-900">
                        Rp {semuaPinjamanTabel.reduce((acc: number, p: any) => acc + p.sisaPinjaman, 0).toLocaleString('id-ID')}
                      </td>
                      <td colSpan={2}></td>
                    </tr>
                  )}
                </tbody>
              </table>
              <PaginationBar
                page={pagePinjaman}
                totalItems={semuaPinjamanTabel.length}
                perPage={PER_PAGE}
                onPageChange={setPagePinjaman}
              />
            </div>

            {/* MODAL EDIT PINJAMAN */}
            {editPinjamanModal && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 border border-slate-300">
                  <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <Edit2 className="w-5 h-5 text-amber-600" /> Edit Data Pinjaman
                  </h3>
                  <p className="text-xs text-slate-600 mb-4 border-b border-slate-100 pb-3">
                    Edit pinjaman milik <strong>{editPinjamanModal.nama} ({editPinjamanModal.noAnggota})</strong>.
                  </p>
                  <form
                    action={async (formData) => {
                      setIsPending(true)
                      const res = await editPinjamanLengkap(formData)
                      if (res?.error) showToast(res.error, 'error')
                      else {
                        showToast('Data Pinjaman berhasil diubah! Sisa pinjaman dikalkulasi ulang otomatis.', 'success')
                        setEditPinjamanModal(null)
                      }
                      setIsPending(false)
                    }}
                    className="space-y-4"
                  >
                    <input type="hidden" name="pinjamanId" value={editPinjamanModal.id} />
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Pencairan</label>
                      <input type="date" name="tglBaru" defaultValue={editPinjamanModal.tglSaatIni} required className="w-full border rounded-lg px-3 py-2 text-sm font-mono" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Pokok Pinjaman Awal (Rp)</label>
                      <input type="number" name="pokokAwalBaru" defaultValue={editPinjamanModal.pokokAwal} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Tenor & Bunga (Baru)</label>
                      <select name="paketTenor" defaultValue={editPinjamanModal.paketTenorSekarang} className="w-full border rounded-lg px-3 py-2 text-sm">
                        {OPSI_TENOR_PINJAMAN.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setEditPinjamanModal(null)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold transition">
                        Batal
                      </button>
                      <button type="submit" disabled={isPending} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition disabled:opacity-50">
                        {isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* 2. TABEL RIWAYAT BAYAR HUTANG */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto mt-8">
              <div className="p-4 bg-amber-700 text-white flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h3 className="font-bold text-sm uppercase tracking-wider">2. Tabel Riwayat Bayar Hutang (Sudah Mengangsur)</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-amber-800 border border-amber-600 rounded-lg px-2 py-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-amber-300" />
                    <select
                      value={sortAngsuran}
                      onChange={(e) => setSortAngsuran(e.target.value as 'terbaru' | 'terlama' | 'noAnggota')}
                      className="bg-transparent text-white text-xs font-semibold focus:outline-none"
                    >
                      <option value="noAnggota" className="bg-white text-slate-800">Urut No Anggota</option>
                      <option value="terbaru" className="bg-white text-slate-800">Baru Saja Masuk</option>
                      <option value="terlama" className="bg-white text-slate-800">Terlama Masuk</option>
                    </select>
                  </div>
                  <input
                    type="month"
                    value={filterBulanAngsuran}
                    onChange={(e) => setFilterBulanAngsuran(e.target.value)}
                    title="Filter Bulan & Tahun Bayar"
                    className="bg-amber-800 border border-amber-600 text-white rounded-lg px-2 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  {filterBulanAngsuran && (
                    <button onClick={() => setFilterBulanAngsuran('')} className="text-xs bg-red-600 px-2 py-1 rounded text-white font-bold">
                      X
                    </button>
                  )}
                  <select
                    value={resortTabelAngsuran}
                    onChange={(e) => setResortTabelAngsuran(e.target.value)}
                    className="bg-amber-800 border border-amber-600 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="" className="bg-white text-slate-800">-- All Resort --</option>
                    {daftarResortMode.map((r, i) => (
                      <option key={i} value={r} className="bg-white text-slate-800">{r}</option>
                    ))}
                  </select>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Search className="w-3.5 h-3.5 text-amber-300" />
                    </div>
                    <input
                      type="text"
                      placeholder="Cari Nasabah..."
                      value={searchAngsuranQuery}
                      onChange={(e) => setSearchAngsuranQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-amber-800 border border-amber-600 text-white placeholder-amber-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-400 w-44"
                    />
                  </div>
                  <span className="text-xs bg-amber-800 px-3 py-1.5 rounded-full border border-amber-600 font-bold">
                    {semuaRiwayatBayar.length} Transaksi
                  </span>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Tanggal Bayar</th>
                    <th className="py-3 px-4">Nasabah / Anggota</th>
                    <th className="py-3 px-4 text-center">Resort</th>
                    <th className="py-3 px-4 text-right bg-amber-50">Bayar Pokok</th>
                    <th className="py-3 px-4 text-right bg-blue-50">Bayar Jasa</th>
                    <th className="py-3 px-4 text-right font-bold">Total Setoran</th>
                    <th className="py-3 px-4 text-right">Sisa Pokok Hutang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {semuaRiwayatBayar.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">Tidak ada riwayat angsuran pada filter / pencarian ini.</td>
                    </tr>
                  ) : (
                    semuaRiwayatBayar
                      .slice((pageAngsuran - 1) * PER_PAGE, pageAngsuran * PER_PAGE)
                      .map((bayar: any) => {
                        const totalBayar = bayar.bayarPokok + bayar.bayarJasa
                        return (
                          <tr key={bayar.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono text-xs">
                              {new Date(bayar.tglBayar).toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'long',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="py-3 px-4 font-medium">{bayar.noAnggota} - {bayar.namaAnggota}</td>
                            <td className="py-3 px-4 text-center">
                              <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-200">
                                {bayar.resortAnggota}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-amber-800 bg-amber-50/40">
                              Rp {bayar.bayarPokok.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-blue-800 bg-blue-50/40">
                              Rp {bayar.bayarJasa.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right font-extrabold text-emerald-700">
                              Rp {totalBayar.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-4 text-right font-semibold">
                              {bayar.sisaPokok === 0 ? (
                                <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-xs font-bold">LUNAS</span>
                              ) : (
                                `Rp ${bayar.sisaPokok.toLocaleString('id-ID')}`
                              )}
                            </td>
                          </tr>
                        )
                      })
                  )}
                </tbody>
              </table>
              <PaginationBar
                page={pageAngsuran}
                totalItems={semuaRiwayatBayar.length}
                perPage={PER_PAGE}
                onPageChange={setPageAngsuran}
              />
            </div>
          </div>
        )}

        {/* ==============================================
            TAB 4: BUKU SIMPANAN ANGGOTA
        ============================================== */}
        {activeTab === 'BUKU_TABUNGAN' && (
          <div className="space-y-6">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap justify-between items-center gap-4 print:hidden">
              <div className="flex flex-col gap-1 w-full md:w-auto">
                <label className="text-xs font-bold text-emerald-700">Filter Resort (Opsional)</label>
                <select
                  value={resortBukuForm}
                  onChange={(e) => {
                    setResortBukuForm(e.target.value)
                    setSelectedAnggotaId('')
                  }}
                  className="w-full md:w-44 border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
                >
                  <option value="">-- Semua Resort --</option>
                  {daftarResortMode.map((r, i) => (
                    <option key={i} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1 w-full md:w-auto flex-grow">
                <label className="text-xs font-bold text-slate-700">Pilih Anggota (Urut No Anggota):</label>
                <div className="flex gap-2 w-full">
                  <div className="relative w-44">
                    <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                      <Search className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <input
                      type="text"
                      placeholder="Cari Nama/No..."
                      value={searchBukuQuery}
                      onChange={(e) => setSearchBukuQuery(e.target.value)}
                      className="pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-full focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <select
                    value={selectedAnggotaId}
                    onChange={(e) => setSelectedAnggotaId(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm flex-grow"
                  >
                    <option value="">-- Pilih Anggota --</option>
                    {[...initialAnggota]
                      .sort((a, b) => compareNoAnggota(a.noAnggota, b.noAnggota))
                      .filter((a) => {
                        const matchResort = resortBukuForm ? a.resort === resortBukuForm : true
                        const matchSearch =
                          searchBukuQuery === ''
                            ? true
                            : a.namaLengkap.toLowerCase().includes(searchBukuQuery.toLowerCase()) ||
                              a.noAnggota.toLowerCase().includes(searchBukuQuery.toLowerCase())
                        return matchResort && matchSearch
                      })
                      .slice(0, 150)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.noAnggota} - {a.namaLengkap} ({a.resort})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-4 md:mt-0">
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
                  <button onClick={() => setFilterBulanBuku('')} className="text-xs text-red-600 font-bold">
                    Reset
                  </button>
                )}
                {anggotaTerpilih && (
                  <button
                    onClick={() => exportSatuAnggotaCSV(anggotaTerpilih)}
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

            {anggotaTerpilih ? (
              <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-400 print:shadow-none print:border-none text-slate-900">
                <div className="mb-5">
                  <div className="flex justify-between items-start">
                    <div className="w-1/3"></div>
                    <div className="w-1/3 text-center">
                      <h2 className="text-lg font-bold tracking-widest underline underline-offset-4 uppercase">
                        BUKU - SIMPANAN ANGGOTA
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">KOPERASI MULYA BUDI MANDIRI</p>
                    </div>
                    <div className="w-1/3 text-xs space-y-1 pl-8">
                      <div className="flex">
                        <span className="w-32">No. Urut Simpanan</span>
                        <span className="font-mono font-bold">: {String(indexUrutAnggota).padStart(3, '0')}</span>
                      </div>
                      <div className="flex">
                        <span className="w-32">Nomor Anggota</span>
                        <span className="font-mono font-bold">: {anggotaTerpilih.noAnggota}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 text-xs space-y-1.5 max-w-md">
                    <div className="flex">
                      <span className="w-20 tracking-widest">Nama</span>
                      <span className="font-bold uppercase">: {anggotaTerpilih.namaLengkap}</span>
                    </div>
                    <div className="flex">
                      <span className="w-20 tracking-widest">Alamat</span>
                      <span>: {anggotaTerpilih.alamat}</span>
                    </div>
                  </div>
                </div>

                <table className="w-full border-collapse border-2 border-slate-900 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-20">Tgl.</th>
                      <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-20">Nomor<br />Bukti</th>
                      <th rowSpan={2} className="border border-slate-800 py-2 px-3 text-center">U r a i a n</th>
                      <th rowSpan={2} className="border border-slate-800 py-2 px-1.5 text-center w-8">+<br />-</th>
                      <th colSpan={4} className="border border-slate-800 py-1 px-2 text-center tracking-widest">S I M P A N A N</th>
                      <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-28">JUMLAH<br />SIMPANAN</th>
                      <th rowSpan={2} className="border border-slate-800 py-2 px-2 text-center w-24">
                        Keterangan<br /><span className="text-[10px] font-normal">paraf Petugas</span>
                      </th>
                      <th colSpan={2} className="border border-slate-800 py-2 px-2 text-center print:hidden">Aksi</th>
                    </tr>
                    <tr className="bg-slate-50 text-slate-900">
                      <th className="border border-slate-800 py-1 px-2 text-center w-20">Pokok</th>
                      <th className="border border-slate-800 py-1 px-2 text-center w-20">Wajib</th>
                      <th className="border border-slate-800 py-1 px-2 text-center w-24">Sukarela</th>
                      <th className="border border-slate-800 py-1 px-2 text-center w-20">Lain-lain</th>
                      <th className="border border-slate-800 py-1 px-1 text-center w-12 print:hidden bg-slate-100">Kuitansi / Edit</th>
                      {role === 'ADMIN' && (
                        <th className="border border-slate-800 py-1 px-1 text-center w-12 print:hidden text-red-600 bg-red-50">Hapus</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[11px]">
                    {mutasiBukuTerpilih.map((row: any, idx: number) => {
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
                          <td className="border-x border-slate-800 py-1.5 px-2 text-center">{new Date(row.tgl).toLocaleDateString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-center">{noBukti}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 font-sans">{r.uraian}</td>
                          <td className={`border-x border-slate-800 py-1.5 px-1 text-center font-bold text-sm ${isPengurangan ? 'text-red-600' : 'text-emerald-700'}`}>
                            {isPengurangan ? '-' : '+'}
                          </td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-right">{r.pokok > 0 ? r.pokok.toLocaleString('id-ID') : '-'}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-right">{r.wajib > 0 ? r.wajib.toLocaleString('id-ID') : '-'}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-right">{r.sukarela > 0 ? r.sukarela.toLocaleString('id-ID') : '-'}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-right">{r.lain > 0 ? r.lain.toLocaleString('id-ID') : '-'}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-right font-bold">{row.saldo.toLocaleString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-1.5 px-2 text-center font-sans text-[10px] text-slate-500">Paraf</td>

                          <td className="border-x border-slate-800 py-1.5 px-1 text-center print:hidden font-sans">
                            <div className="flex flex-col gap-1 justify-center items-center">
                              <button
                                onClick={() =>
                                  setKuitansiModal({
                                    noKuitansi: noBukti,
                                    tanggal: new Date(row.tgl).toLocaleDateString('id-ID'),
                                    namaAnggota: anggotaTerpilih.namaLengkap,
                                    noAnggota: anggotaTerpilih.noAnggota,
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
                                className="inline-flex justify-center items-center bg-emerald-100 hover:bg-emerald-200 text-emerald-800 p-1.5 rounded transition"
                                title="Cetak Kuitansi"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                              </button>
                              {role === 'ADMIN' && row.sandi !== 'ANGSURAN' && row.sandi !== 'JASA_05' && (
                                <button
                                  onClick={() =>
                                    setEditMutasiModal({
                                      id: row.id,
                                      tgl: new Date(row.tgl).toISOString().slice(0, 10),
                                      ket: r.uraian,
                                      kredit: row.kredit,
                                      debet: row.debet,
                                      anggotaId: anggotaTerpilih.id,
                                    })
                                  }
                                  className="inline-flex justify-center items-center bg-amber-100 hover:bg-amber-200 text-amber-800 p-1.5 rounded transition"
                                  title="Edit Mutasi Simpanan / Setoran Awal"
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
                                  setIsPending(false)
                                }}
                              >
                                <input type="hidden" name="bukuTabunganId" value={row.id} />
                                <input type="hidden" name="anggotaId" value={anggotaTerpilih.id} />
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="inline-flex justify-center items-center bg-red-50 hover:bg-red-200 text-red-600 p-1.5 rounded transition disabled:opacity-50"
                                  title="Hapus Riwayat Ini"
                                  onClick={(e) => {
                                    if (row.sandi === 'AWAL' || row.keterangan?.includes('Setoran Awal')) {
                                      alert('Setoran Awal tidak dapat dihapus. Jika ingin mengubah nominal/tanggalnya, silakan klik tombol Edit (pensil kuning).')
                                      e.preventDefault()
                                      return
                                    }
                                    if (!confirm(`Hapus mutasi simpanan: "${r.uraian}" ?\nPerhatian: Menghapus baris ini akan merubah saldo tabungan anggota ini.`))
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
                        showToast('Mutasi simpanan berhasil diperbarui! Saldo dihitung ulang otomatis.', 'success')
                        setEditMutasiModal(null)
                      }
                      setIsPending(false)
                    }}
                    className="space-y-4"
                  >
                    <input type="hidden" name="mutasiId" value={editMutasiModal.id} />
                    <input type="hidden" name="anggotaId" value={editMutasiModal.anggotaId} />
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal</label>
                      <input type="date" name="tglBaru" defaultValue={editMutasiModal.tgl} required className="w-full border rounded-lg px-3 py-2 text-sm font-mono" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Uraian / Keterangan</label>
                      <input type="text" name="uraianBaru" defaultValue={editMutasiModal.ket} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1 text-emerald-700">Kredit (Uang Masuk)</label>
                        <input type="number" name="kreditBaru" defaultValue={editMutasiModal.kredit} min={0} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1 text-red-700">Debet (Uang Keluar)</label>
                        <input type="number" name="debetBaru" defaultValue={editMutasiModal.debet} min={0} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setEditMutasiModal(null)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold transition">
                        Batal
                      </button>
                      <button type="submit" disabled={isPending} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition disabled:opacity-50">
                        {isPending ? 'Menyimpan...' : 'Simpan'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==============================================
            TAB 5: TABEL SIMPANAN JASA 0,5%
        ============================================== */}
        {activeTab === 'TABEL_JASA_05' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex flex-wrap justify-between items-center gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Buku Tabel Simpanan Sukarela (Berjasa 0,5% / Bulan)</h2>
              </div>
              <div className="flex flex-wrap gap-2 w-full md:w-auto mt-3 md:mt-0">
                <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={sortJasa}
                    onChange={(e) => setSortJasa(e.target.value as 'noAnggota' | 'terbaru')}
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="noAnggota">Urut No Anggota</option>
                    <option value="terbaru">Baru Saja Masuk</option>
                  </select>
                </div>
                <input
                  type="month"
                  value={filterBulanJasa}
                  onChange={(e) => setFilterBulanJasa(e.target.value)}
                  title="Filter Bulan & Tahun Mutasi Sukarela"
                  className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono"
                />
                {filterBulanJasa && (
                  <button onClick={() => setFilterBulanJasa('')} className="text-xs text-red-600 font-bold">
                    Reset
                  </button>
                )}
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    placeholder="Cari Nama/No..."
                    value={searchJasaQuery}
                    onChange={(e) => setSearchJasaQuery(e.target.value)}
                    className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-full md:w-44 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={resortJasaTabelForm}
                  onChange={(e) => setResortJasaTabelForm(e.target.value)}
                  className="w-full md:w-44 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Semua Resort --</option>
                  {daftarResortMode.map((r, i) => (
                    <option key={i} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {role === 'ADMIN' && (
                <form
                  action={async () => {
                    setIsPending(true)
                    await prosesBungaSukarelaBulanan()
                    showToast('Jasa 0,5% bulanan berhasil dibagikan ke seluruh anggota aktif!', 'success')
                    setIsPending(false)
                  }}
                  className="w-full md:w-auto"
                >
                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full md:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-lg text-xs shadow transition disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" /> {isPending ? 'Memproses Jasa...' : 'Tambahkan Jasa +0,5% Bulan Ini'}
                  </button>
                </form>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border-2 border-slate-400 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b-2 border-slate-500 text-slate-800">
                    <th className="border-r border-slate-400 py-3 px-4 w-56">No & Nama Anggota</th>
                    <th className="border-r border-slate-400 py-3 px-4 w-32 text-center">Resort</th>
                    <th className="border-r border-slate-400 py-3 px-4 w-44 text-right">Saldo Simpanan (Rp)</th>
                    <th className="border-r border-slate-400 py-3 px-4 w-36 text-right bg-blue-50 text-blue-900">Jasa 0,5% / Bln</th>
                    <th className="py-3 px-4">Catatan Mutasi Tanggal & Saldo Akhir</th>
                    {role === 'ADMIN' && <th className="py-3 px-4 text-center w-36 print:hidden">Aksi Manual</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300 font-mono text-xs">
                  {daftarJasaTabel
                    .slice((pageJasa - 1) * PER_PAGE, pageJasa * PER_PAGE)
                    .map((a) => {
                      const jasaBulanan = Math.round(a.simpananSukarela * 0.005)
                      let mutasiSukarela = a.bukuTabungan.filter(
                        (m: any) =>
                          m.sandi !== 'WAJIB' &&
                          !m.keterangan?.includes('Simpanan Wajib Bulanan') &&
                          !m.keterangan?.includes('Bayar Angsuran')
                      )
                      if (filterBulanJasa !== '') {
                        mutasiSukarela = mutasiSukarela.filter(
                          (m: any) => new Date(m.tgl).toISOString().slice(0, 7) === filterBulanJasa
                        )
                      }
                      const mutasiTerakhir = a.bukuTabungan[a.bukuTabungan.length - 1]
                      const adaJasaBisaDihapus = mutasiTerakhir && mutasiTerakhir.sandi === 'JASA_05'

                      return (
                        <tr key={a.id} className="hover:bg-amber-50/30">
                          <td className="border-r border-slate-400 py-3 px-4 font-sans font-bold text-slate-800">
                            <button
                              onClick={() => setDetailAnggotaModal(a)}
                              className="hover:text-emerald-700 underline decoration-dotted underline-offset-4 text-left"
                            >
                              <span className="font-mono text-emerald-700 mr-1.5">{a.noAnggota}</span>- {a.namaLengkap}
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
                              {mutasiSukarela.map((m: any, i: number) => {
                                const tglObj = new Date(m.tgl)
                                const tglPendek = `${tglObj.getDate()}/${tglObj.getMonth() + 1}/${String(tglObj.getFullYear()).slice(-2)}`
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
                                    <span>{isTarik ? '-' : '+'} {nominal.toLocaleString('id-ID')}</span>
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
                                        : 'bg-blue-100 text-blue-700 hover:bg-blue-200 hover:text-blue-900'
                                    }`}
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </form>
                                <form
                                  action={async (formData) => {
                                    setLoadingAksiJasa(`hapus-${a.id}`)
                                    await hapusJasaSatuAnggota(formData)
                                    showToast(`Jasa 0,5% terakhir dari ${a.namaLengkap} dihapus`, 'success')
                                    setLoadingAksiJasa(null)
                                  }}
                                >
                                  <input type="hidden" name="anggotaId" value={a.id} />
                                  <button
                                    type="submit"
                                    disabled={loadingAksiJasa === `hapus-${a.id}` || !adaJasaBisaDihapus}
                                    title="Hapus riwayat Jasa 0,5% terakhir dari anggota ini"
                                    onClick={(e) => {
                                      if (!confirm(`Hapus mutasi Jasa 0,5% terakhir dari ${a.namaLengkap}?`)) e.preventDefault()
                                    }}
                                    className={`p-1.5 rounded transition ${
                                      loadingAksiJasa === `hapus-${a.id}` || !adaJasaBisaDihapus
                                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                        : 'bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-800'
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
                    })}
                </tbody>
              </table>
              <PaginationBar
                page={pageJasa}
                totalItems={daftarJasaTabel.length}
                perPage={PER_PAGE}
                onPageChange={setPageJasa}
              />
            </div>
          </div>
        )}

        {/* ==============================================
            TAB 6: INPUT SIMPANAN (SETOR / TARIK)
        ============================================== */}
        {activeTab === 'INPUT_TRANSAKSI' && (
          <div className="space-y-6">
            {role === 'ADMIN' && (
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-2xl">
                <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-emerald-600" /> Input Setoran / Penarikan Simpanan
                </h2>
                <form
                  action={async (formData) => {
                    setIsPending(true)
                    try {
                      await transaksiSimpanan(formData)
                      showToast('Transaksi simpanan berhasil disimpan ke buku anggota!', 'success')
                    } catch (err: any) {
                      showToast(err.message || 'Gagal menyimpan transaksi simpanan.', 'error')
                    }
                    setIsPending(false)
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-3 mb-3">
                    <div>
                      <label className="block text-xs font-bold text-emerald-700 mb-1">Filter Resort (Opsional)</label>
                      <select
                        value={resortTransaksiForm}
                        onChange={(e) => setResortTransaksiForm(e.target.value)}
                        className="w-full border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
                      >
                        <option value="">-- Semua Resort --</option>
                        {daftarResortMode.map((r, i) => (
                          <option key={i} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Pilih Anggota Aktif (Urut No Anggota)</label>
                      <div className="flex gap-2">
                        <div className="relative w-1/3">
                          <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                            <Search className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <input
                            type="text"
                            placeholder="Cari..."
                            value={searchFormTransaksi}
                            onChange={(e) => setSearchFormTransaksi(e.target.value)}
                            className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <select name="anggotaId" required className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm">
                          <option value="">-- Pilih Anggota --</option>
                          {daftarAnggotaAktif
                            .filter((a) => {
                              const matchR = resortTransaksiForm ? a.resort === resortTransaksiForm : true
                              const matchS =
                                searchFormTransaksi === ''
                                  ? true
                                  : a.namaLengkap.toLowerCase().includes(searchFormTransaksi.toLowerCase()) ||
                                    a.noAnggota.toLowerCase().includes(searchFormTransaksi.toLowerCase())
                              return matchR && matchS
                            })
                            .slice(0, 150)
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.noAnggota} - {a.namaLengkap} ({a.resort})
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Transaksi</label>
                      <input type="date" name="tglTransaksi" defaultValue={todayStr} required className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Kolom Jenis Simpanan</label>
                    <select name="jenis" required className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
                      <option value="WAJIB">(+) Setor Simpanan Wajib (Rp 5.000/bln)</option>
                      <option value="SUKARELA_SETOR">(+) Setor Simpanan Sukarela (Jasa 0,5%)</option>
                      <option value="SUKARELA_TARIK">(-) Tarik Simpanan Sukarela</option>
                      <option value="LAIN_LAIN">(+) Setor Simpanan Lain-lain</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Nominal (Rp)</label>
                      <input type="number" name="nominal" defaultValue={5000} min={500} required className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Uraian Tambahan (Opsional)</label>
                      <input type="text" name="catatan" placeholder="Misal: Bulan November" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 rounded-lg text-sm transition disabled:opacity-50"
                  >
                    {isPending ? 'Menyimpan Transaksi...' : 'Simpan ke Buku Simpanan Anggota'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </main>

      {/* =========================================================================
          MODAL TABEL KARTU ANGSURAN LENGKAP
      ========================================================================= */}
      {kartuPinjamanModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 md:p-6 print:static print:bg-white print:p-0 overflow-y-auto">
          <div className="bg-sky-50 rounded-2xl shadow-2xl max-w-7xl w-full p-5 md:p-8 border-2 border-sky-300 print:shadow-none print:border-2 print:border-slate-900 print:bg-white max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-sky-200 print:hidden">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
                <FileText className="w-5 h-5 text-sky-700" /> Kartu Angsuran Pinjaman Anggota
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-1.5 rounded-lg text-xs font-semibold shadow"
                >
                  <Printer className="w-4 h-4" /> Cetak Kartu
                </button>
                <button onClick={() => setKartuPinjamanModal(null)} className="bg-slate-200 hover:bg-slate-300 text-slate-800 p-1.5 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b-2 border-slate-800 pb-4 mb-5 text-xs">
              <div className="space-y-1">
                <p className="font-bold text-sm uppercase text-slate-900">KOPERASI SIMPAN PINJAM &ldquo;MULYA BUDI MANDIRI&rdquo;</p>
                <p className="text-slate-600">Alamat: Soko Bagelen, Purworejo • Sistem Bunga Putus</p>
                <p className="text-slate-600">
                  Tenor: <strong>{kartuPinjamanModal.tenorBulan} Bulan</strong> • Jasa: <strong>{kartuPinjamanModal.bungaPersen}% / bulan</strong>
                </p>
              </div>
              <div className="space-y-1.5 font-mono text-xs bg-white/80 p-3 rounded-lg border border-sky-200">
                <div className="flex"><span className="w-28 font-bold">NAMA</span><span>: {kartuPinjamanModal.namaAnggota} ({kartuPinjamanModal.noAnggota})</span></div>
                <div className="flex"><span className="w-28 font-bold">ALAMAT</span><span>: {kartuPinjamanModal.alamatAnggota || '-'}</span></div>
                <div className="flex"><span className="w-28 font-bold">TGL PINJAM</span><span>: {new Date(kartuPinjamanModal.tglPencairan).toLocaleDateString('id-ID')}</span></div>
                <div className="flex"><span className="w-28 font-bold">PINJAMAN</span><span className="font-extrabold text-emerald-800">: Rp {kartuPinjamanModal.jumlahPinjaman.toLocaleString('id-ID')}</span></div>
              </div>
            </div>

            <div className="overflow-x-auto bg-white border-2 border-slate-900">
              <table className="w-full border-collapse text-[11px] font-mono">
                <thead>
                  <tr className="bg-sky-100 text-slate-900 border-b-2 border-slate-900">
                    <th className="border border-slate-800 py-2 px-2 text-center">Tanggal</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Pokok</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Jasa</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Jumlah Setor</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Jasa yang<br />belum dibayar</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Tunggakan<br />Pokok</th>
                    <th className="border border-slate-800 py-2 px-2 text-center">Cicilan</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">Sisa Pinjaman</th>
                    <th className="border border-slate-800 py-2 px-2 text-center">Tanda Tangan<br />Anggota</th>
                    <th className="border border-slate-800 py-2 px-1 text-center print:hidden bg-slate-100 text-slate-700">Kuitansi / Edit</th>
                    {role === 'ADMIN' && <th className="border border-slate-800 py-2 px-1 text-center print:hidden bg-red-50 text-red-700">Hapus</th>}
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50 border-b border-slate-400">
                    <td className="border-x border-slate-800 py-1.5 px-2 text-center">{new Date(kartuPinjamanModal.tglPencairan).toLocaleDateString('id-ID')}</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-center">Awal</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-right font-bold">{kartuPinjamanModal.jumlahPinjaman.toLocaleString('id-ID')}</td>
                    <td className="border-x border-slate-800 py-1.5 px-2 text-center text-[10px] text-slate-400">-</td>
                    <td className="border-x border-slate-800 py-1.5 px-1 text-center print:hidden font-sans bg-slate-50">
                      <button
                        onClick={() =>
                          setKuitansiModal({
                            noKuitansi: `KW-AWL-${kartuPinjamanModal.id.slice(0, 5).toUpperCase()}`,
                            tanggal: new Date(kartuPinjamanModal.tglPencairan).toLocaleDateString('id-ID'),
                            namaAnggota: kartuPinjamanModal.namaAnggota,
                            noAnggota: kartuPinjamanModal.noAnggota,
                            jenisTransaksi: 'PENCAIRAN PINJAMAN',
                            nominal: kartuPinjamanModal.jumlahPinjaman,
                            keterangan: `Pencairan Pokok Pinjaman Tenor ${kartuPinjamanModal.tenorBulan} Bulan (Jasa ${kartuPinjamanModal.bungaPersen}%/bln).`,
                          })
                        }
                        className="inline-flex justify-center items-center bg-emerald-100 hover:bg-emerald-200 text-emerald-800 p-1.5 rounded"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                      </button>
                    </td>
                    {role === 'ADMIN' && <td className="border-x border-slate-800 py-1.5 px-1 print:hidden bg-slate-50"></td>}
                  </tr>

                  {(() => {
                    const riwayatSorted = [...(kartuPinjamanModal.riwayatAngsuran || [])].sort(
                      (a, b) => new Date(a.tglBayar).getTime() - new Date(b.tglBayar).getTime()
                    )
                    let runningJasaPaid = 0
                    let runningPokokPaid = 0
                    const tglPencairan = new Date(kartuPinjamanModal.tglPencairan)
                    const targetJasaBulanan = Math.round(kartuPinjamanModal.jumlahPinjaman * (kartuPinjamanModal.bungaPersen / 100))
                    const targetPokokBulanan = Math.round(kartuPinjamanModal.jumlahPinjaman / kartuPinjamanModal.tenorBulan)

                    return riwayatSorted.map((ang: any, idx: number) => {
                      const jumlahSetoran = (ang.bayarPokok || 0) + (ang.bayarJasa || 0)
                      runningJasaPaid += ang.bayarJasa || 0
                      runningPokokPaid += ang.bayarPokok || 0

                      const tglBayar = new Date(ang.tglBayar)
                      let blnDiff = (tglBayar.getFullYear() - tglPencairan.getFullYear()) * 12 + (tglBayar.getMonth() - tglPencairan.getMonth())
                      if (tglBayar.getDate() < tglPencairan.getDate()) blnDiff -= 1
                      const bulanTarget = Math.min(Math.max(1, blnDiff), kartuPinjamanModal.tenorBulan)

                      const tunggakanRowJasa = targetJasaBulanan * bulanTarget - runningJasaPaid
                      const tunggakanRowPokok = targetPokokBulanan * bulanTarget - runningPokokPaid
                      const displayTunggakanJasa = kartuPinjamanModal.status === 'Lunas' || tunggakanRowJasa <= 0 ? 0 : tunggakanRowJasa
                      const displayTunggakanPokok = kartuPinjamanModal.status === 'Lunas' || tunggakanRowPokok <= 0 ? 0 : tunggakanRowPokok

                      return (
                        <tr key={ang.id} className="border-b border-slate-400 hover:bg-sky-50/50">
                          <td className="border-x border-slate-800 py-2 px-2 text-center">{new Date(ang.tglBayar).toLocaleDateString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right text-amber-800 font-semibold">{(ang.bayarPokok || 0).toLocaleString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right text-blue-800 font-semibold">{(ang.bayarJasa || 0).toLocaleString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right font-bold text-emerald-800">{jumlahSetoran.toLocaleString('id-ID')}</td>
                          <td className={`border-x border-slate-800 py-2 px-2 text-right font-semibold ${displayTunggakanJasa > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                            {displayTunggakanJasa > 0 ? displayTunggakanJasa.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className={`border-x border-slate-800 py-2 px-2 text-right font-semibold ${displayTunggakanPokok > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                            {displayTunggakanPokok > 0 ? displayTunggakanPokok.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="border-x border-slate-800 py-2 px-2 text-center font-bold">Ke-{idx + 1}</td>
                          <td className="border-x border-slate-800 py-2 px-2 text-right font-extrabold">{(ang.sisaPokok || 0).toLocaleString('id-ID')}</td>
                          <td className="border-x border-slate-800 py-2 px-2 text-center text-[10px] font-sans text-slate-600">✓ {kartuPinjamanModal.namaAnggota}</td>
                          <td className="border-x border-slate-800 py-2 px-1 text-center print:hidden font-sans bg-slate-50">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <button
                                onClick={() =>
                                  setKuitansiModal({
                                    noKuitansi: `KW-ANG-${ang.id.slice(0, 5).toUpperCase()}`,
                                    tanggal: new Date(ang.tglBayar).toLocaleDateString('id-ID'),
                                    namaAnggota: kartuPinjamanModal.namaAnggota,
                                    noAnggota: kartuPinjamanModal.noAnggota,
                                    jenisTransaksi: `PEMBAYARAN ANGSURAN KE-${idx + 1}`,
                                    nominal: jumlahSetoran,
                                    keterangan: `Bayar Pokok Rp ${(ang.bayarPokok || 0).toLocaleString('id-ID')} + Jasa Rp ${(ang.bayarJasa || 0).toLocaleString('id-ID')}. Sisa Pokok: Rp ${(ang.sisaPokok || 0).toLocaleString('id-ID')}.`,
                                  })
                                }
                                className="inline-flex justify-center items-center bg-amber-100 hover:bg-amber-200 text-amber-900 p-1 rounded"
                                title="Cetak Kuitansi Angsuran"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                              </button>
                              {role === 'ADMIN' && (
                                <button
                                  onClick={() =>
                                    setEditAngsuranModal({
                                      id: ang.id,
                                      pinjamanId: kartuPinjamanModal.id,
                                      tgl: new Date(ang.tglBayar).toISOString().slice(0, 10),
                                      pokok: ang.bayarPokok,
                                      jasa: ang.bayarJasa,
                                    })
                                  }
                                  className="inline-flex justify-center items-center bg-blue-100 hover:bg-blue-200 text-blue-800 p-1 rounded"
                                  title="Edit Tanggal & Nominal Angsuran"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          {role === 'ADMIN' && (
                            <td className="border-x border-slate-800 py-2 px-1 text-center print:hidden font-sans bg-slate-50">
                              <form
                                action={async (formData) => {
                                  setIsPending(true)
                                  await hapusRiwayatAngsuran(formData)
                                  showToast('Riwayat angsuran berhasil dihapus.', 'success')
                                  setKartuPinjamanModal(null)
                                  setIsPending(false)
                                }}
                              >
                                <input type="hidden" name="angsuranId" value={ang.id} />
                                <input type="hidden" name="pinjamanId" value={kartuPinjamanModal.id} />
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="inline-flex justify-center items-center bg-red-50 hover:bg-red-200 text-red-600 p-1 rounded transition disabled:opacity-50"
                                  onClick={(e) => {
                                    if (!confirm('Yakin ingin membatalkan/menghapus pembayaran angsuran ini secara permanen? Sisa hutang akan dihitung ulang secara otomatis.'))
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
                  })()}

                  {Array.from({ length: Math.max(0, 6 - (kartuPinjamanModal.riwayatAngsuran?.length || 0)) }).map((_, emptyIdx) => (
                    <tr key={`empty-${emptyIdx}`} className="border-b border-slate-300 h-7">
                      <td className="border-x border-slate-800 px-2 text-center text-slate-300">
                        {(kartuPinjamanModal.riwayatAngsuran?.length || 0) + emptyIdx + 1}
                      </td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800"></td>
                      <td className="border-x border-slate-800 print:hidden"></td>
                      {role === 'ADMIN' && <td className="border-x border-slate-800 print:hidden"></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap justify-between items-center text-xs text-slate-600 print:hidden">
              <span>*Sistem Bunga Putus: Apabila sisa pinjaman sudah lunas, jasa bulan berikutnya tidak ditagihkan.</span>
              <button onClick={() => setKartuPinjamanModal(null)} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-1.5 rounded-lg font-semibold">
                Tutup Kartu Angsuran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT ANGSURAN */}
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
                  showToast('Angsuran berhasil diubah! Sisa Pokok dan Status Lunas telah dikalkulasi ulang.', 'success')
                  setEditAngsuranModal(null)
                  setKartuPinjamanModal(null)
                }
                setIsPending(false)
              }}
              className="space-y-4"
            >
              <input type="hidden" name="angsuranId" value={editAngsuranModal.id} />
              <input type="hidden" name="pinjamanId" value={editAngsuranModal.pinjamanId} />
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Bayar</label>
                <input type="date" name="tglBaru" defaultValue={editAngsuranModal.tgl} required className="w-full border rounded-lg px-3 py-2 text-sm font-mono" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Pokok (Rp)</label>
                  <input type="number" name="pokokBaru" defaultValue={editAngsuranModal.pokok} min={0} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Jasa (Rp)</label>
                  <input type="number" name="jasaBaru" defaultValue={editAngsuranModal.jasa} min={0} required className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditAngsuranModal(null)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold transition">
                  Batal
                </button>
                <button type="submit" disabled={isPending} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow transition disabled:opacity-50">
                  {isPending ? 'Menyimpan...' : 'Simpan'}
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
              <button onClick={() => setDetailAnggotaModal(null)} className="text-emerald-200 hover:text-white p-1 rounded-lg">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-emerald-800">Jumlah Simpanan Dimiliki</span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                    Rp {(detailAnggotaModal.simpananPokok + detailAnggotaModal.simpananWajib + detailAnggotaModal.simpananSukarela).toLocaleString('id-ID')}
                  </p>
                  <div className="mt-3 pt-2 border-t border-emerald-200 text-xs space-y-1">
                    <div className="flex justify-between"><span>Simpanan Pokok:</span><span className="font-semibold">Rp {detailAnggotaModal.simpananPokok.toLocaleString('id-ID')}</span></div>
                    <div className="flex justify-between"><span>Simpanan Wajib:</span><span className="font-semibold">Rp {detailAnggotaModal.simpananWajib.toLocaleString('id-ID')}</span></div>
                    <div className="flex justify-between text-blue-800 font-bold">
                      <span className="max-w-[130px] leading-tight mt-1">Simpanan Sukarela (Jasa 0,5%):</span>
                      <span className="mt-1">Rp {detailAnggotaModal.simpananSukarela.toLocaleString('id-ID')}</span>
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
                    <div className={`rounded-xl p-4 border ${totalSisaPokok > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase text-amber-900">Sisa Pokok Hutang</span>
                        <AlertCircle className={`w-5 h-5 ${totalSisaPokok > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
                      </div>
                      <p className="text-2xl font-extrabold text-amber-700 mt-1">Rp {totalSisaPokok.toLocaleString('id-ID')}</p>
                      <div className="mt-3 pt-2 border-t border-amber-200 text-xs space-y-1">
                        <div className="flex justify-between text-blue-800 font-semibold"><span>Jasa Sudah Dibayar:</span><span>Rp {totalJasaMasuk.toLocaleString('id-ID')}</span></div>
                        <div className="flex justify-between mt-1"><span>Sistem Bunga:</span><span className="font-bold">Bunga Putus</span></div>
                      </div>
                    </div>
                  )
                })()}
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                <button
                  onClick={() => exportSatuAnggotaCSV(detailAnggotaModal)}
                  className="flex items-center gap-2 bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold"
                >
                  <Download className="w-4 h-4" /> Unduh CSV Anggota Ini
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setSelectedAnggotaId(detailAnggotaModal.id)
                      setDetailAnggotaModal(null)
                      pindahTab('BUKU_TABUNGAN')
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2 rounded-lg text-xs font-semibold"
                  >
                    Lihat Buku Simpanan
                  </button>
                  <button onClick={() => setDetailAnggotaModal(null)} className="bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CETAK KUITANSI */}
      {kuitansiModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-slate-300 print:shadow-none print:border-2 print:border-slate-900">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200 print:hidden">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-700" /> Cetak Kuitansi Resmi
              </h3>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="bg-emerald-700 text-white px-4 py-1.5 rounded-lg text-xs font-semibold">
                  Print / PDF
                </button>
                <button onClick={() => setKuitansiModal(null)} className="bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg text-xs font-semibold">
                  Tutup
                </button>
              </div>
            </div>
            <div className="border-2 border-slate-800 p-6 font-mono text-xs space-y-4">
              <div className="flex justify-between border-b-2 border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold">KOPERASI MULYA BUDI MANDIRI</h2>
                  <p className="text-[11px]">Bagelen • Bukti Transaksi Sah</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">NO BUKTI: {kuitansiModal.noKuitansi}</p>
                  <p>Tgl: {kuitansiModal.tanggal}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <p><strong>Nama Anggota:</strong> {kuitansiModal.namaAnggota} ({kuitansiModal.noAnggota})</p>
                <p><strong>Jenis Transaksi:</strong> {kuitansiModal.jenisTransaksi}</p>
                <p><strong>Uraian:</strong> {kuitansiModal.keterangan}</p>
              </div>
              <div className="bg-slate-100 border border-slate-800 p-3 flex justify-between items-center font-bold">
                <span>NOMINAL DIBAYAR:</span>
                <span className="text-base text-emerald-800">Rp {kuitansiModal.nominal.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}