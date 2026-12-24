'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  CreditCard,
  Receipt,
  Search,
  Calendar,
  ArrowUpDown,
  Edit2,
  Trash2,
  FileText,
  Printer,
  X,
  CheckSquare,
  Square,
  Loader2,
  BookOpen,
  PenTool,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Target,
  Wallet,
} from 'lucide-react'
import {
  ajukanPinjaman,
  bayarAngsuran,
  hapusRiwayatPinjaman,
  hapusRiwayatAngsuran,
  editPinjamanLengkap,
  editAngsuranLengkap,
} from '@/app/actions'
import {
  getPinjamanPaginated,
  getRiwayatAngsuranPaginated,
  getKartuAngsuranDetail,
  toggleTtdAngsuran,
  toggleTalanganLunas,
  cariAnggotaDropdown,
  cariPinjamanAktifDropdown,
  getBukuTalanganPaginated,
} from '@/app/actions-query'
import { hitungPinjaman, OPSI_TENOR_PINJAMAN } from '@/lib/kalkulator'
import { cekStatusTenorPinjaman, formatTanggalPendek } from '@/lib/statusTenor'
import {
  PaginationBar,
  keTanggalKeyWIB,
  getBulanSekarangWIB,
  type KuitansiData,
} from '@/components/shared/KoperasiHelpers'

function hitungInfoJasa(p: {
  jumlahPinjaman: number
  tenorBulan: number
  bungaPersen: number
  jasaTerbayar?: number
  status?: string
}) {
  const jasaBulanan = Math.round(p.jumlahPinjaman * (p.bungaPersen / 100))
  const targetTotalJasa = jasaBulanan * p.tenorBulan
  const jasaTerbayar = Number(p.jasaTerbayar || 0)
  const sisaTargetJasa = Math.max(0, targetTotalJasa - jasaTerbayar)
  const jasaSudahLunas =
    p.status === 'Lunas' || (targetTotalJasa > 0 && jasaTerbayar >= targetTotalJasa)

  return {
    jasaBulanan,
    targetTotalJasa,
    jasaTerbayar,
    sisaTargetJasa,
    jasaSudahLunas,
  }
}

function formatLabelBulan(bulanKey: string) {
  const [t, b] = String(bulanKey || '').split('-').map(Number)
  if (!t || !b) return 'Bulan Ini'
  return new Date(t, b - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  })
}

type KonfirmasiModalState =
  | {
      tipe: 'PENCAIRAN'
      anggotaId: string
      namaAnggota: string
      noAnggota: string
      resort: string
      tglPencairan: string
      jumlahPinjaman: number
      paketTenor: string
      tenorBulan: number
      bungaPersen: number
      jasaBulanan: number
    }
  | {
      tipe: 'ANGSURAN'
      pinjamanId: string
      namaAnggota: string
      noAnggota: string
      resort: string
      tglBayar: string
      bayarPokok: number
      bayarJasa: number
      sisaSebelumnya: number
      isDanaTalangan: boolean
      jasaSudahLunas: boolean
      sisaTargetJasa: number
    }

export default function TabPinjaman({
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
  const [subView, setSubView] = useState<'UTAMA' | 'BUKU_TALANGAN'>('UTAMA')
  const [isPending, setIsPending] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  const submitLockRef = useRef(false)
  const [konfirmasiModal, setKonfirmasiModal] = useState<KonfirmasiModalState | null>(null)

  const todayStr = new Date().toISOString().slice(0, 10)

  // --- FORM PENCAIRAN ---
  const [resortPinjamForm, setResortPinjamForm] = useState('')
  const [searchFormPencairan, setSearchFormPencairan] = useState('')
  const [opsiAnggotaCair, setOpsiAnggotaCair] = useState<any[]>([])
  const [peminjamIdForm, setPeminjamIdForm] = useState('')
  const [simPinjaman, setSimPinjaman] = useState(5000000)
  const [paketTenor, setPaketTenor] = useState('12-2.5')
  const [tglPencairanForm, setTglPencairanForm] = useState(todayStr)
  const [tenorNum, bungaNum] = paketTenor.split('-').map(Number)

  // --- FORM BAYAR ANGSURAN (+ PENA MERAH KHUSUS JASA) ---
  const [resortBayarForm, setResortBayarForm] = useState('')
  const [searchFormAngsuran, setSearchFormAngsuran] = useState('')
  const [opsiPinjamanBayar, setOpsiPinjamanBayar] = useState<any[]>([])
  const [selectedPinjamanBayarId, setSelectedPinjamanBayarId] = useState('')
  const [inputBayarPokok, setInputBayarPokok] = useState(0)
  const [inputBayarJasa, setInputBayarJasa] = useState(0)
  const [tglBayarForm, setTglBayarForm] = useState(todayStr)
  const [pakaiPenaMerah, setPakaiPenaMerah] = useState(false)

  // --- TABEL 1: DAFTAR HUTANG PINJAMAN (FILTER TENOR + TARGET POKOK & JASA) ---
  const [resortPinj, setResortPinj] = useState('')
  const [bulanPinj, setBulanPinj] = useState('')
  const [searchPinj, setSearchPinj] = useState('')
  const [sortPinj, setSortPinj] = useState<
    'terbaru' | 'terlama' | 'noAnggota' | 'tenorMacet' | 'tenorHijau'
  >('tenorMacet')
  const [statusPinj, setStatusPinj] = useState<'SEMUA' | 'Aktif' | 'Lunas'>('Aktif')
  const [filterTenor, setFilterTenor] = useState<'SEMUA' | 'HIJAU' | 'KUNING' | 'MERAH'>('SEMUA')
  const [modeTarget, setModeTarget] = useState<'BULANAN' | 'GLOBAL'>('BULANAN')
  const [bulanTarget, setBulanTarget] = useState<string>(() => getBulanSekarangWIB())
  const [pagePinj, setPagePinj] = useState(1)
  const [dataPinj, setDataPinj] = useState<Awaited<ReturnType<typeof getPinjamanPaginated>> | null>(null)
  const [loadingPinj, setLoadingPinj] = useState(false)

  // --- TABEL 2: RIWAYAT BAYAR (PER BULAN / GLOBAL + TOTAL ANGSURAN MASUK) ---
  const [resortAngs, setResortAngs] = useState('')
  const [modeAngs, setModeAngs] = useState<'BULANAN' | 'GLOBAL'>('BULANAN')
  const [bulanAngs, setBulanAngs] = useState<string>(() => getBulanSekarangWIB())
  const [searchAngs, setSearchAngs] = useState('')
  const [sortAngs, setSortAngs] = useState<'terbaru' | 'terlama' | 'noAnggota'>('terbaru')
  const [pageAngs, setPageAngs] = useState(1)
  const [dataAngs, setDataAngs] = useState<Awaited<ReturnType<typeof getRiwayatAngsuranPaginated>> | null>(null)
  const [loadingAngs, setLoadingAngs] = useState(false)

  // --- SUB-TAB: BUKU TALANGAN (KHUSUS JASA) ---
  const [resortTal, setResortTal] = useState('')
  const [statusTal, setStatusTal] = useState<'SEMUA' | 'BELUM' | 'LUNAS'>('BELUM')
  const [bulanTal, setBulanTal] = useState('')
  const [searchTal, setSearchTal] = useState('')
  const [pageTal, setPageTal] = useState(1)
  const [dataTal, setDataTal] = useState<Awaited<ReturnType<typeof getBukuTalanganPaginated>> | null>(null)
  const [loadingTal, setLoadingTal] = useState(false)
  const [loadingToggleTalId, setLoadingToggleTalId] = useState<string | null>(null)

  // --- MODALS ---
  const [editPinjamanModal, setEditPinjamanModal] = useState<any | null>(null)
  const [editAngsuranModal, setEditAngsuranModal] = useState<any | null>(null)
  const [kartuModal, setKartuModal] = useState<any | null>(null)
  const [riwayatKartu, setRiwayatKartu] = useState<any[]>([])
  const [loadingKartu, setLoadingKartu] = useState(false)
  const [loadingTtdId, setLoadingTtdId] = useState<string | null>(null)

  useEffect(() => {
    onPrintModalChange(Boolean(kartuModal))
    return () => onPrintModalChange(false)
  }, [kartuModal, onPrintModalChange])

  // Dropdown Form Pencairan
  useEffect(() => {
    if (role !== 'ADMIN' || subView !== 'UTAMA') return
    const t = setTimeout(() => {
      cariAnggotaDropdown(resortPinjamForm, searchFormPencairan, true).then(setOpsiAnggotaCair)
    }, 300)
    return () => clearTimeout(t)
  }, [role, subView, resortPinjamForm, searchFormPencairan, refreshTick])

  // Dropdown Form Bayar Angsuran
  useEffect(() => {
    if (role !== 'ADMIN' || subView !== 'UTAMA') return
    const t = setTimeout(() => {
      cariPinjamanAktifDropdown(resortBayarForm, searchFormAngsuran).then(setOpsiPinjamanBayar)
    }, 300)
    return () => clearTimeout(t)
  }, [role, subView, resortBayarForm, searchFormAngsuran, refreshTick])

  // Fetch Tabel 1: Daftar Pinjaman (+ Target Pokok & Jasa)
  useEffect(() => {
    if (subView !== 'UTAMA') return
    const t = setTimeout(() => {
      setLoadingPinj(true)
      getPinjamanPaginated({
        page: pagePinj,
        perPage: 50,
        resort: resortPinj,
        bulan: bulanPinj,
        bulanTarget,
        search: searchPinj,
        sort: sortPinj,
        filterStatus: statusPinj,
        filterTenor,
      })
        .then(setDataPinj)
        .finally(() => setLoadingPinj(false))
    }, 250)
    return () => clearTimeout(t)
  }, [
    subView,
    pagePinj,
    resortPinj,
    bulanPinj,
    bulanTarget,
    searchPinj,
    sortPinj,
    statusPinj,
    filterTenor,
    refreshTick,
  ])

  // Fetch Tabel 2: Riwayat Angsuran (+ Total Angsuran Masuk Per Bulan / Global)
  useEffect(() => {
    if (subView !== 'UTAMA') return
    const t = setTimeout(() => {
      setLoadingAngs(true)
      getRiwayatAngsuranPaginated({
        page: pageAngs,
        perPage: 50,
        resort: resortAngs,
        bulan: modeAngs === 'BULANAN' ? bulanAngs : '',
        search: searchAngs,
        sort: sortAngs,
      })
        .then(setDataAngs)
        .finally(() => setLoadingAngs(false))
    }, 250)
    return () => clearTimeout(t)
  }, [subView, pageAngs, resortAngs, modeAngs, bulanAngs, searchAngs, sortAngs, refreshTick])

  // Fetch Sub-tab: Buku Talangan
  useEffect(() => {
    if (subView !== 'BUKU_TALANGAN') return
    const t = setTimeout(() => {
      setLoadingTal(true)
      getBukuTalanganPaginated({
        page: pageTal,
        perPage: 50,
        resort: resortTal,
        statusTalangan: statusTal,
        bulan: bulanTal,
        search: searchTal,
      })
        .then(setDataTal)
        .finally(() => setLoadingTal(false))
    }, 250)
    return () => clearTimeout(t)
  }, [subView, pageTal, resortTal, statusTal, bulanTal, searchTal, refreshTick])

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

  const handleToggleTtd = async (ang: any) => {
    if (role !== 'ADMIN' || !kartuModal) return
    const baru = !ang.sudahTtd
    const nowIso = baru ? new Date().toISOString() : null

    setLoadingTtdId(ang.id)
    const riwayatOptimistik = riwayatKartu.map((r) =>
      r.id === ang.id ? { ...r, sudahTtd: baru, ttdPada: nowIso } : r
    )
    setRiwayatKartu(riwayatOptimistik)

    const sinkronPenandaTabel = (listRiwayat: any[]) => {
      const bulanAktif = dataPinj?.bulanSekarangKey || getBulanSekarangWIB()
      const adaCeklisBulanIni = listRiwayat.some(
        (r) => r.sudahTtd && r.ttdPada && keTanggalKeyWIB(r.ttdPada).slice(0, 7) === bulanAktif
      )
      setDataPinj((prev) =>
        prev
          ? {
              ...prev,
              rows: prev.rows.map((row) =>
                row.id === kartuModal.id
                  ? { ...row, sudahDiperbaruiBulanIni: adaCeklisBulanIni }
                  : row
              ),
            }
          : prev
      )
    }

    try {
      const updated = await toggleTtdAngsuran(ang.id, baru)
      const riwayatFinal = riwayatKartu.map((r) =>
        r.id === ang.id
          ? { ...r, sudahTtd: updated.sudahTtd, ttdPada: updated.ttdPada }
          : r
      )
      setRiwayatKartu(riwayatFinal)
      sinkronPenandaTabel(riwayatFinal)
    } catch {
      setRiwayatKartu(riwayatKartu)
      showToast('Gagal menyimpan status ceklis.', 'error')
    } finally {
      setLoadingTtdId(null)
    }
  }

  const handleToggleTalanganLunas = async (angsuranId: string, lunasSaatIni: boolean) => {
    if (role !== 'ADMIN') return
    setLoadingToggleTalId(angsuranId)
    try {
      await toggleTalanganLunas(angsuranId, !lunasSaatIni)
      showToast(
        !lunasSaatIni
          ? 'Talangan jasa ditandai sudah diganti anggota.'
          : 'Status talangan dikembalikan ke belum diganti.',
        'success'
      )
      setRefreshTick((n) => n + 1)
    } catch {
      showToast('Gagal memperbarui status talangan.', 'error')
    } finally {
      setLoadingToggleTalId(null)
    }
  }

  const pinjamanBayarTerpilih = opsiPinjamanBayar.find(
    (item) => item.id === selectedPinjamanBayarId
  )
  const infoJasaTerpilih = pinjamanBayarTerpilih
    ? hitungInfoJasa(pinjamanBayarTerpilih)
    : null

  const handlePilihPinjamanBayar = (pinjamanId: string) => {
    setSelectedPinjamanBayarId(pinjamanId)
    const p = opsiPinjamanBayar.find((item) => item.id === pinjamanId)
    if (p) {
      const infoJasa = hitungInfoJasa(p)
      const saranPokok = Math.min(p.sisaPinjaman, Math.round(p.jumlahPinjaman / p.tenorBulan))
      const saranJasa = infoJasa.jasaSudahLunas
        ? 0
        : Math.min(infoJasa.jasaBulanan, infoJasa.sisaTargetJasa)
      setInputBayarPokok(pakaiPenaMerah ? 0 : saranPokok)
      setInputBayarJasa(saranJasa)
    } else {
      setInputBayarPokok(0)
      setInputBayarJasa(0)
    }
  }

  const handleTogglePenaMerah = (aktif: boolean) => {
    setPakaiPenaMerah(aktif)
    const p = opsiPinjamanBayar.find((item) => item.id === selectedPinjamanBayarId)
    if (aktif) {
      setInputBayarPokok(0)
      if (p && inputBayarJasa <= 0) {
        const infoJasa = hitungInfoJasa(p)
        if (!infoJasa.jasaSudahLunas) {
          setInputBayarJasa(Math.min(infoJasa.jasaBulanan, infoJasa.sisaTargetJasa))
        }
      }
    } else if (p) {
      setInputBayarPokok(Math.min(p.sisaPinjaman, Math.round(p.jumlahPinjaman / p.tenorBulan)))
    }
  }

  const peminjamTerpilih = opsiAnggotaCair.find((a) => a.id === peminjamIdForm)
  const saldoSimpananPeminjam = peminjamTerpilih
    ? peminjamTerpilih.simpananPokok + peminjamTerpilih.simpananWajib + peminjamTerpilih.simpananSukarela
    : 0
  const hasilSimulasi = hitungPinjaman(simPinjaman, tenorNum, bungaNum, saldoSimpananPeminjam)

  const handleMintaVerifikasiPencairan = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isPending) return
    if (!peminjamIdForm || !peminjamTerpilih) {
      showToast('Silakan pilih anggota terlebih dahulu.', 'error')
      return
    }
    if (simPinjaman < 100000) {
      showToast('Jumlah pinjaman minimal Rp 100.000.', 'error')
      return
    }
    setKonfirmasiModal({
      tipe: 'PENCAIRAN',
      anggotaId: peminjamTerpilih.id,
      namaAnggota: peminjamTerpilih.namaLengkap,
      noAnggota: peminjamTerpilih.noAnggota,
      resort: peminjamTerpilih.resort,
      tglPencairan: tglPencairanForm,
      jumlahPinjaman: simPinjaman,
      paketTenor,
      tenorBulan: tenorNum,
      bungaPersen: bungaNum,
      jasaBulanan: hasilSimulasi.jasaBulanan,
    })
  }

  const handleMintaVerifikasiAngsuran = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isPending) return
    const pTerpilih = opsiPinjamanBayar.find((item) => item.id === selectedPinjamanBayarId)
    if (!selectedPinjamanBayarId || !pTerpilih) {
      showToast('Silakan pilih pinjaman aktif terlebih dahulu.', 'error')
      return
    }
    const pokokFinal = pakaiPenaMerah ? 0 : inputBayarPokok
    if (pakaiPenaMerah && inputBayarJasa <= 0) {
      showToast('Dana talangan khusus untuk jasa. Nominal jasa harus lebih dari Rp 0.', 'error')
      return
    }
    if (pokokFinal + inputBayarJasa <= 0) {
      showToast('Nominal pokok atau jasa harus lebih dari Rp 0.', 'error')
      return
    }
    const infoJasa = hitungInfoJasa(pTerpilih)
    setKonfirmasiModal({
      tipe: 'ANGSURAN',
      pinjamanId: pTerpilih.id,
      namaAnggota: pTerpilih.namaAnggota,
      noAnggota: pTerpilih.noAnggota,
      resort: pTerpilih.resortAnggota,
      tglBayar: tglBayarForm,
      bayarPokok: pokokFinal,
      bayarJasa: inputBayarJasa,
      sisaSebelumnya: pTerpilih.sisaPinjaman,
      isDanaTalangan: pakaiPenaMerah,
      jasaSudahLunas: infoJasa.jasaSudahLunas,
      sisaTargetJasa: infoJasa.sisaTargetJasa,
    })
  }

  const handleEksekusiKonfirmasi = async () => {
    if (!konfirmasiModal || submitLockRef.current) return
    submitLockRef.current = true
    setIsPending(true)

    try {
      if (konfirmasiModal.tipe === 'PENCAIRAN') {
        const fd = new FormData()
        fd.set('anggotaId', konfirmasiModal.anggotaId)
        fd.set('tglPencairan', konfirmasiModal.tglPencairan)
        fd.set('jumlahPinjaman', String(konfirmasiModal.jumlahPinjaman))
        fd.set('paketTenor', konfirmasiModal.paketTenor)

        const res = await ajukanPinjaman(fd)
        if (res?.error) {
          showToast(res.error, 'error')
        } else {
          showToast(
            `Sukses! Pinjaman Rp ${konfirmasiModal.jumlahPinjaman.toLocaleString('id-ID')} untuk ${konfirmasiModal.namaAnggota} berhasil dicairkan.`,
            'success'
          )
          setPeminjamIdForm('')
          setSimPinjaman(5000000)
          setKonfirmasiModal(null)
          setRefreshTick((n) => n + 1)
        }
      } else {
        const fd = new FormData()
        fd.set('pinjamanId', konfirmasiModal.pinjamanId)
        fd.set('tglBayar', konfirmasiModal.tglBayar)
        fd.set('bayarPokok', String(konfirmasiModal.bayarPokok))
        fd.set('bayarJasa', String(konfirmasiModal.bayarJasa))
        fd.set('isDanaTalangan', konfirmasiModal.isDanaTalangan ? 'true' : 'false')

        const res: any = await bayarAngsuran(fd)
        if (res?.error) {
          showToast(res.error, 'error')
        } else {
          const total = konfirmasiModal.bayarPokok + konfirmasiModal.bayarJasa
          const tambahanLunasJasa =
            res?.jasaSudahLunas && res?.statusBaru !== 'Lunas'
              ? ' • Pemberitahuan: Jasa pinjaman ini sudah LUNAS!'
              : res?.statusBaru === 'Lunas'
              ? ' • Pinjaman LUNAS (otomatis masuk ke Tab Arsip)!'
              : ''

          showToast(
            konfirmasiModal.isDanaTalangan
              ? `Dana Talangan Jasa Rp ${konfirmasiModal.bayarJasa.toLocaleString('id-ID')} (${konfirmasiModal.namaAnggota}) dicatat!${tambahanLunasJasa}`
              : `Pembayaran Rp ${total.toLocaleString('id-ID')} (${konfirmasiModal.namaAnggota}) berhasil!${tambahanLunasJasa}`,
            'success'
          )
          setSelectedPinjamanBayarId('')
          setInputBayarPokok(0)
          setInputBayarJasa(0)
          setPakaiPenaMerah(false)
          setKonfirmasiModal(null)
          setRefreshTick((n) => n + 1)
        }
      }
    } catch {
      showToast('Terjadi kesalahan saat memproses transaksi.', 'error')
    } finally {
      submitLockRef.current = false
      setIsPending(false)
    }
  }

  const labelBulanIniPendek = (() => {
    const key = dataPinj?.bulanSekarangKey || getBulanSekarangWIB()
    const [t, b] = key.split('-').map(Number)
    if (!t || !b) return 'Bln Ini'
    return new Date(t, b - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
  })()

  const labelBulanTarget = formatLabelBulan(dataPinj?.bulanTargetKey || bulanTarget)
  const labelBulanAngs = formatLabelBulan(bulanAngs)

  // Hitung ringkasan Target Pokok, Jasa, & Total Angsuran Masuk di Tabel 1 (BULANAN vs GLOBAL)
  const totalSudahPokok =
    modeTarget === 'BULANAN'
      ? dataPinj?.totals.pokokTerbayarBulanIni ?? 0
      : dataPinj?.totals.pokokTerbayarGlobal ?? 0
  const totalTargetPokok =
    modeTarget === 'BULANAN'
      ? dataPinj?.totals.targetPokokBulanan ?? 0
      : dataPinj?.totals.pokokAwal ?? 0
  const persenPokok =
    totalTargetPokok > 0 ? Math.min(100, Math.round((totalSudahPokok / totalTargetPokok) * 100)) : 0
  const kurangPokok = Math.max(0, totalTargetPokok - totalSudahPokok)

  const totalSudahJasa =
    modeTarget === 'BULANAN'
      ? dataPinj?.totals.jasaTerbayarBulanIni ?? 0
      : dataPinj?.totals.jasaTerbayar ?? 0
  const totalTargetJasa =
    modeTarget === 'BULANAN'
      ? dataPinj?.totals.jasaBulanan ?? 0
      : dataPinj?.totals.totalJasaEstimasi ?? 0
  const persenJasa =
    totalTargetJasa > 0 ? Math.min(100, Math.round((totalSudahJasa / totalTargetJasa) * 100)) : 0
  const kurangJasa = Math.max(0, totalTargetJasa - totalSudahJasa)

  const totalSudahAngsuran = totalSudahPokok + totalSudahJasa
  const totalTargetAngsuran = totalTargetPokok + totalTargetJasa
  const persenAngsuran =
    totalTargetAngsuran > 0
      ? Math.min(100, Math.round((totalSudahAngsuran / totalTargetAngsuran) * 100))
      : 0
  const kurangAngsuran = Math.max(0, totalTargetAngsuran - totalSudahAngsuran)

  // Hitung status jasa lunas live untuk Kartu Angsuran
  const infoJasaKartu = kartuModal
    ? hitungInfoJasa({
        ...kartuModal,
        jasaTerbayar: loadingKartu
          ? kartuModal.jasaTerbayar
          : riwayatKartu.reduce((sum, r) => sum + Number(r.bayarJasa || 0), 0),
      })
    : null

  return (
    <div className="space-y-6">
      {/* SUB-TAB NAVIGASI: PINJAMAN UTAMA vs BUKU TALANGAN */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubView('UTAMA')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition ${
              subView === 'UTAMA'
                ? 'bg-emerald-700 text-white shadow'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4" /> Pinjaman &amp; Angsuran
          </button>
          <button
            type="button"
            onClick={() => setSubView('BUKU_TALANGAN')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition ${
              subView === 'BUKU_TALANGAN'
                ? 'bg-red-600 text-white shadow'
                : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
            }`}
          >
            <BookOpen className="w-4 h-4" /> Buku Talangan Jasa (Pena Merah)
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
            Hijau: Dalam Tenor
          </span>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
            Kuning: Keluar Tenor (≤ 1 Thn)
          </span>
          <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
            Merah: Macet (&gt; 1 Thn)
          </span>
        </div>
      </div>

      {/* =================================================
          SUB-VIEW 1: PINJAMAN & ANGSURAN UTAMA
      ================================================= */}
      {subView === 'UTAMA' && (
        <>
          {role === 'ADMIN' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* FORM 1: PENCAIRAN PINJAMAN */}
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-700" /> Pencairan Pinjaman Baru
                </h2>
                <form onSubmit={handleMintaVerifikasiPencairan} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-emerald-700 mb-1">Filter Resort</label>
                    <select
                      value={resortPinjamForm}
                      onChange={(e) => {
                        setResortPinjamForm(e.target.value)
                        setPeminjamIdForm('')
                      }}
                      className="w-full border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
                    >
                      <option value="">-- Semua Resort --</option>
                      {daftarResort.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Pilih Anggota Aktif</label>
                    <div className="flex gap-2">
                      <div className="relative w-1/3">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        <input
                          type="text"
                          placeholder="Cari..."
                          value={searchFormPencairan}
                          onChange={(e) => setSearchFormPencairan(e.target.value)}
                          className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full"
                        />
                      </div>
                      <select
                        name="anggotaId"
                        value={peminjamIdForm}
                        onChange={(e) => setPeminjamIdForm(e.target.value)}
                        required
                        className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      >
                        <option value="">-- Pilih Anggota ({opsiAnggotaCair.length}) --</option>
                        {opsiAnggotaCair.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.noAnggota} - {a.namaLengkap} ({a.resort})
                          </option>
                        ))}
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
                      <label className="block text-sm font-medium text-slate-700 mb-1">Tenor &amp; Jasa</label>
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

                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-xs space-y-1.5 text-emerald-950">
                    <div className="flex justify-between">
                      <span>Pokok Diterima Bersih:</span>
                      <strong className="text-sm">Rp {hasilSimulasi.jumlahPinjaman.toLocaleString('id-ID')}</strong>
                    </div>
                    <div className="flex justify-between text-blue-800">
                      <span>Target Jasa ({hasilSimulasi.bungaPersen}%) / Bln:</span>
                      <strong>Rp {hasilSimulasi.jasaBulanan.toLocaleString('id-ID')} / bln</strong>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-50"
                  >
                    {isPending ? 'Memproses...' : 'Cairkan Pinjaman'}
                  </button>
                </form>
              </div>

              {/* FORM 2: PEMBAYARAN ANGSURAN */}
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-amber-600" /> Pembayaran Angsuran
                </h2>
                <form onSubmit={handleMintaVerifikasiAngsuran} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-amber-700 mb-1">Filter Resort</label>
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
                      {daftarResort.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Pilih Pinjaman Aktif</label>
                    <div className="flex gap-2">
                      <div className="relative w-1/3">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        <input
                          type="text"
                          placeholder="Cari..."
                          value={searchFormAngsuran}
                          onChange={(e) => setSearchFormAngsuran(e.target.value)}
                          className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full"
                        />
                      </div>
                      <select
                        name="pinjamanId"
                        value={selectedPinjamanBayarId}
                        onChange={(e) => handlePilihPinjamanBayar(e.target.value)}
                        required
                        className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      >
                        <option value="">-- Pilih Pinjaman ({opsiPinjamanBayar.length}) --</option>
                        {opsiPinjamanBayar.map((p) => {
                          const ij = hitungInfoJasa(p)
                          return (
                            <option key={p.id} value={p.id}>
                              {p.noAnggota} - {p.namaAnggota} (Sisa: Rp{p.sisaPinjaman.toLocaleString('id-ID')}
                              {ij.jasaSudahLunas ? ' • JASA LUNAS' : ''})
                            </option>
                          )
                        })}
                      </select>
                    </div>
                  </div>

                  {infoJasaTerpilih && (
                    infoJasaTerpilih.jasaSudahLunas ? (
                      <div className="bg-emerald-50 border-2 border-emerald-400 rounded-xl p-3 flex items-start gap-2.5 text-emerald-900">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <p className="font-extrabold text-emerald-800">
                            Pemberitahuan: Jasa Sudah Lunas!
                          </p>
                          <p className="mt-0.5 text-emerald-800/90">
                            Jasa terbayar{' '}
                            <strong>Rp {infoJasaTerpilih.jasaTerbayar.toLocaleString('id-ID')}</strong>{' '}
                            dari target{' '}
                            <strong>Rp {infoJasaTerpilih.targetTotalJasa.toLocaleString('id-ID')}</strong>.
                            Kolom jasa otomatis diset Rp 0 — cukup bayar sisa pokok saja.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-[11px] text-blue-900 flex flex-wrap justify-between gap-1">
                        <span>
                          Jasa terbayar:{' '}
                          <strong>Rp {infoJasaTerpilih.jasaTerbayar.toLocaleString('id-ID')}</strong> /{' '}
                          Rp {infoJasaTerpilih.targetTotalJasa.toLocaleString('id-ID')}
                        </span>
                        <span>
                          Sisa target jasa:{' '}
                          <strong className="text-blue-700">
                            Rp {infoJasaTerpilih.sisaTargetJasa.toLocaleString('id-ID')}
                          </strong>
                        </span>
                      </div>
                    )
                  )}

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

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Bayar Pokok (Rp)
                      </label>
                      <input
                        type="number"
                        name="bayarPokok"
                        value={pakaiPenaMerah ? 0 : inputBayarPokok}
                        onChange={(e) => {
                          if (!pakaiPenaMerah) setInputBayarPokok(Number(e.target.value))
                        }}
                        readOnly={pakaiPenaMerah}
                        min={0}
                        required
                        className={`w-full border rounded-lg px-3 py-2 text-sm font-bold ${
                          pakaiPenaMerah
                            ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'border-slate-300 text-amber-800'
                        }`}
                      />
                      {pakaiPenaMerah && (
                        <span className="block text-[10px] text-slate-500 mt-1">
                          Terkunci Rp 0 (Dana talangan hanya untuk jasa)
                        </span>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center justify-between">
                        <span>Bayar Jasa (Rp)</span>
                        {infoJasaTerpilih?.jasaSudahLunas && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                            Sudah Lunas
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        name="bayarJasa"
                        value={inputBayarJasa}
                        onChange={(e) => setInputBayarJasa(Number(e.target.value))}
                        min={pakaiPenaMerah ? 1 : 0}
                        required
                        className={`w-full border rounded-lg px-3 py-2 text-sm font-bold ${
                          pakaiPenaMerah
                            ? 'border-red-400 text-red-600 bg-red-50/40'
                            : infoJasaTerpilih?.jasaSudahLunas && inputBayarJasa === 0
                            ? 'border-emerald-300 bg-emerald-50/40 text-emerald-700'
                            : 'border-slate-300 text-blue-800'
                        }`}
                      />
                    </div>
                  </div>

                  <label
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border-2 cursor-pointer transition ${
                      pakaiPenaMerah
                        ? 'bg-red-50 border-red-400 text-red-700'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={pakaiPenaMerah}
                        onChange={(e) => handleTogglePenaMerah(e.target.checked)}
                        className="w-4 h-4 accent-red-600"
                      />
                      <div>
                        <span className="text-xs font-extrabold flex items-center gap-1">
                          <PenTool className="w-3.5 h-3.5 text-red-600" />
                          Dana Talangan Jasa (Pena Merah)
                        </span>
                        <span className="block text-[11px] opacity-80">
                          Hanya untuk jasa (pokok terkunci Rp 0). Hanya angka jasa yang berwarna merah &amp; masuk Buku Talangan.
                        </span>
                      </div>
                    </div>
                  </label>

                  {selectedPinjamanBayarId && (
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg flex flex-wrap justify-between items-center gap-2 text-xs">
                      <span>
                        Total:{' '}
                        <strong className="text-sm text-emerald-800">
                          Rp {((pakaiPenaMerah ? 0 : inputBayarPokok) + inputBayarJasa).toLocaleString('id-ID')}
                        </strong>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {!infoJasaTerpilih?.jasaSudahLunas && (
                          <button
                            type="button"
                            onClick={() => {
                              if (pinjamanBayarTerpilih && infoJasaTerpilih) {
                                setInputBayarPokok(0)
                                setInputBayarJasa(
                                  Math.min(infoJasaTerpilih.jasaBulanan, infoJasaTerpilih.sisaTargetJasa)
                                )
                              }
                            }}
                            className="bg-blue-100 hover:bg-blue-200 text-blue-900 px-2 py-1 rounded font-semibold"
                          >
                            Jasa Saja
                          </button>
                        )}
                        {!pakaiPenaMerah && (
                          <button
                            type="button"
                            onClick={() => {
                              if (pinjamanBayarTerpilih) {
                                setInputBayarPokok(pinjamanBayarTerpilih.sisaPinjaman)
                              }
                            }}
                            className="bg-amber-200 hover:bg-amber-300 text-amber-950 px-2.5 py-1 rounded font-semibold"
                          >
                            Isi Lunas Sisa Pokok
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isPending}
                    className={`w-full text-white font-semibold py-2.5 rounded-lg text-sm transition disabled:opacity-50 ${
                      pakaiPenaMerah ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {isPending
                      ? 'Memproses...'
                      : pakaiPenaMerah
                      ? 'Simpan Talangan Jasa (Pena Merah)'
                      : 'Simpan Pembayaran'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TABEL 1: DAFTAR HUTANG PINJAMAN (+ FILTER TENOR + TARGET & TOTAL ANGSURAN MASUK PER BULAN / GLOBAL) */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
            <div className="p-4 bg-emerald-900 text-white flex flex-wrap justify-between items-center gap-3">
              <h3 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
                1. Tabel Daftar Hutang Pinjaman Anggota
                {loadingPinj && <Loader2 className="w-4 h-4 animate-spin text-emerald-300" />}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusPinj}
                  onChange={(e) => {
                    setStatusPinj(e.target.value as any)
                    setFilterTenor('SEMUA')
                    setPagePinj(1)
                  }}
                  className="bg-emerald-800 border border-emerald-700 text-white rounded-lg px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="Aktif" className="bg-white text-slate-800">Aktif Saja</option>
                  <option value="SEMUA" className="bg-white text-slate-800">Semua Status</option>
                  <option value="Lunas" className="bg-white text-slate-800">Lunas (Arsip)</option>
                </select>
                <div className="flex items-center gap-1 bg-emerald-800 border border-emerald-700 rounded-lg px-2 py-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300" />
                  <select
                    value={sortPinj}
                    onChange={(e) => {
                      setSortPinj(e.target.value as any)
                      setPagePinj(1)
                    }}
                    className="bg-transparent text-white text-xs font-semibold focus:outline-none"
                  >
                    <option value="tenorMacet" className="bg-white text-slate-800">
                      Urut: Macet → Keluar → Dalam
                    </option>
                    <option value="tenorHijau" className="bg-white text-slate-800">
                      Urut: Dalam → Keluar → Macet
                    </option>
                    <option value="noAnggota" className="bg-white text-slate-800">
                      Urut No Anggota
                    </option>
                    <option value="terbaru" className="bg-white text-slate-800">
                      Baru Saja Cair
                    </option>
                    <option value="terlama" className="bg-white text-slate-800">
                      Terlama Dicairkan
                    </option>
                  </select>
                </div>
                <input
                  type="month"
                  title="Filter bulan pencairan pinjaman"
                  value={bulanPinj}
                  onChange={(e) => {
                    setBulanPinj(e.target.value)
                    setPagePinj(1)
                  }}
                  className="bg-emerald-800 border border-emerald-700 text-white rounded-lg px-2 py-1.5 text-xs font-mono"
                />
                {bulanPinj && (
                  <button
                    onClick={() => {
                      setBulanPinj('')
                      setPagePinj(1)
                    }}
                    className="text-xs bg-red-600 px-2 py-1 rounded font-bold"
                  >
                    X
                  </button>
                )}
                <select
                  value={resortPinj}
                  onChange={(e) => {
                    setResortPinj(e.target.value)
                    setPagePinj(1)
                  }}
                  className="bg-emerald-800 border border-emerald-700 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="" className="bg-white text-slate-800">-- All Resort --</option>
                  {daftarResort.map((r) => (
                    <option key={r} value={r} className="bg-white text-slate-800">{r}</option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-emerald-300 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Cari Peminjam..."
                    value={searchPinj}
                    onChange={(e) => {
                      setSearchPinj(e.target.value)
                      setPagePinj(1)
                    }}
                    className="pl-8 pr-3 py-1.5 bg-emerald-800 border border-emerald-700 text-white placeholder-emerald-300 rounded-lg text-xs w-40"
                  />
                </div>
                <span className="text-xs bg-emerald-800 px-3 py-1.5 rounded-full border border-emerald-700 font-bold">
                  {dataPinj?.total ?? 0} Data
                </span>
              </div>
            </div>

            {/* BAR FILTER CEPAT: SEMUA AKTIF / DALAM TENOR / KELUAR TENOR / MACET */}
            <div className="p-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setStatusPinj('Aktif')
                  setFilterTenor('SEMUA')
                  setPagePinj(1)
                }}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  filterTenor === 'SEMUA' && statusPinj === 'Aktif'
                    ? 'bg-slate-800 text-white border-slate-800 shadow'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                }`}
              >
                <span className="text-[11px] font-bold uppercase block opacity-80">
                  Semua Aktif
                </span>
                <span className="text-lg font-extrabold block mt-0.5">
                  {dataPinj?.tenorCounts?.aktif ?? 0} Orang
                </span>
                <span className="text-[11px] opacity-80">
                  Gabungan seluruh pinjaman aktif
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusPinj('Aktif')
                  setFilterTenor('HIJAU')
                  setPagePinj(1)
                }}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  filterTenor === 'HIJAU'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:border-emerald-400'
                }`}
              >
                <span className="text-[11px] font-bold uppercase block opacity-85">
                  Dalam Tenor (Hijau)
                </span>
                <span className="text-lg font-extrabold block mt-0.5">
                  {dataPinj?.tenorCounts?.hijau ?? 0} Orang
                </span>
                <span className="text-[11px] opacity-85">
                  Sisa: Rp {(dataPinj?.tenorCounts?.sisaHijau ?? 0).toLocaleString('id-ID')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusPinj('Aktif')
                  setFilterTenor('KUNING')
                  setPagePinj(1)
                }}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  filterTenor === 'KUNING'
                    ? 'bg-amber-500 text-white border-amber-600 shadow'
                    : 'bg-amber-50 text-amber-950 border-amber-200 hover:border-amber-400'
                }`}
              >
                <span className="text-[11px] font-bold uppercase block opacity-85">
                  Keluar Tenor (≤ 1 Thn)
                </span>
                <span className="text-lg font-extrabold block mt-0.5">
                  {dataPinj?.tenorCounts?.kuning ?? 0} Orang
                </span>
                <span className="text-[11px] opacity-85">
                  Sisa: Rp {(dataPinj?.tenorCounts?.sisaKuning ?? 0).toLocaleString('id-ID')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusPinj('Aktif')
                  setFilterTenor('MERAH')
                  setPagePinj(1)
                }}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  filterTenor === 'MERAH'
                    ? 'bg-rose-600 text-white border-rose-700 shadow'
                    : 'bg-rose-50 text-rose-900 border-rose-200 hover:border-rose-400'
                }`}
              >
                <span className="text-[11px] font-bold uppercase block opacity-85">
                  Macet (&gt; 1 Thn)
                </span>
                <span className="text-lg font-extrabold block mt-0.5">
                  {dataPinj?.tenorCounts?.merah ?? 0} Orang
                </span>
                <span className="text-[11px] opacity-85">
                  Sisa: Rp {(dataPinj?.tenorCounts?.sisaMerah ?? 0).toLocaleString('id-ID')}
                </span>
              </button>
            </div>

            {/* PANEL TOTAL ANGSURAN MASUK + TARGET POKOK & JASA (PER BULAN / GLOBAL) */}
            <div className="p-3.5 bg-white border-b border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-700" />
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    Total Angsuran Masuk &amp; Target (Pokok + Jasa)
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                    {modeTarget === 'BULANAN' ? `Bulan ${labelBulanTarget}` : 'Global (Total Tenor)'}
                    {resortPinj ? ` • ${resortPinj}` : ' • Semua Resort'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setModeTarget('BULANAN')}
                      className={`px-3 py-1 rounded-md transition ${
                        modeTarget === 'BULANAN'
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Per Bulan
                    </button>
                    <button
                      type="button"
                      onClick={() => setModeTarget('GLOBAL')}
                      className={`px-3 py-1 rounded-md transition ${
                        modeTarget === 'GLOBAL'
                          ? 'bg-slate-800 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Global
                    </button>
                  </div>

                  {modeTarget === 'BULANAN' && (
                    <input
                      type="month"
                      title="Pilih bulan target angsuran"
                      value={bulanTarget}
                      onChange={(e) => {
                        if (e.target.value) setBulanTarget(e.target.value)
                      }}
                      className="border border-emerald-300 bg-emerald-50 text-emerald-950 rounded-lg px-2.5 py-1 text-xs font-mono font-bold"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* KARTU 1: TOTAL ANGSURAN MASUK (POKOK + JASA) */}
                <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase text-emerald-900 flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                      Total Angsuran Masuk ({modeTarget === 'BULANAN' ? labelBulanTarget : 'Global'})
                    </span>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-950">
                      {persenAngsuran}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm md:text-base font-extrabold text-slate-900 font-mono">
                    <span className="text-emerald-700">
                      Rp {totalSudahAngsuran.toLocaleString('id-ID')}
                    </span>
                    <span className="text-slate-400 mx-1.5">/</span>
                    <span className="text-emerald-950">
                      Rp {totalTargetAngsuran.toLocaleString('id-ID')}
                    </span>
                  </p>
                  <div className="w-full h-2 bg-emerald-200/80 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${persenAngsuran}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-emerald-900/90 mt-1.5">
                    <span>Pokok + Jasa masuk</span>
                    <span className="font-bold">
                      {kurangAngsuran > 0
                        ? `Kurang: Rp ${kurangAngsuran.toLocaleString('id-ID')}`
                        : '✓ Target Tercapai'}
                    </span>
                  </div>
                </div>

                {/* KARTU 2: TARGET POKOK */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase text-amber-900">
                      Target Pokok ({modeTarget === 'BULANAN' ? labelBulanTarget : 'Global'})
                    </span>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950">
                      {persenPokok}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm md:text-base font-extrabold text-slate-900 font-mono">
                    <span className="text-emerald-700">
                      Rp {totalSudahPokok.toLocaleString('id-ID')}
                    </span>
                    <span className="text-slate-400 mx-1.5">/</span>
                    <span className="text-amber-900">
                      Rp {totalTargetPokok.toLocaleString('id-ID')}
                    </span>
                  </p>
                  <div className="w-full h-2 bg-amber-200/80 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-amber-600 transition-all duration-300"
                      style={{ width: `${persenPokok}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-amber-900/90 mt-1.5">
                    <span>Pokok dibayar</span>
                    <span className="font-bold">
                      {kurangPokok > 0
                        ? `Kurang: Rp ${kurangPokok.toLocaleString('id-ID')}`
                        : '✓ Target Pokok Tercapai'}
                    </span>
                  </div>
                </div>

                {/* KARTU 3: TARGET JASA */}
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase text-blue-900">
                      Target Jasa ({modeTarget === 'BULANAN' ? labelBulanTarget : 'Global'})
                    </span>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-blue-200 text-blue-950">
                      {persenJasa}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm md:text-base font-extrabold text-slate-900 font-mono">
                    <span className="text-emerald-700">
                      Rp {totalSudahJasa.toLocaleString('id-ID')}
                    </span>
                    <span className="text-slate-400 mx-1.5">/</span>
                    <span className="text-blue-900">
                      Rp {totalTargetJasa.toLocaleString('id-ID')}
                    </span>
                  </p>
                  <div className="w-full h-2 bg-blue-200/80 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-blue-600 transition-all duration-300"
                      style={{ width: `${persenJasa}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-blue-900/90 mt-1.5">
                    <span>Jasa dibayar</span>
                    <span className="font-bold">
                      {kurangJasa > 0
                        ? `Kurang: Rp ${kurangJasa.toLocaleString('id-ID')}`
                        : '✓ Target Jasa Tercapai'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Tgl Pinjam</th>
                  <th className="py-3 px-4">Anggota</th>
                  <th className="py-3 px-3 text-center">Resort</th>
                  <th className="py-3 px-3 text-right">
                    {modeTarget === 'BULANAN' ? 'Pokok (Bayar / Target Bln)' : 'Pokok (Bayar / Global)'}
                  </th>
                  <th className="py-3 px-3 text-right">
                    {modeTarget === 'BULANAN' ? 'Jasa (Bayar / Target Bln)' : 'Jasa (Bayar / Global)'}
                  </th>
                  <th className="py-3 px-3 text-center">Status Tenor</th>
                  <th className="py-3 px-3 text-right text-amber-800">Sisa Pokok</th>
                  <th className="py-3 px-3 text-center">Kartu</th>
                  {role === 'ADMIN' && <th className="py-3 px-3 text-center text-red-600">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!dataPinj || dataPinj.rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      {loadingPinj ? 'Memuat data pinjaman...' : 'Tidak ada data pinjaman yang cocok.'}
                    </td>
                  </tr>
                ) : (
                  dataPinj.rows.map((p) => {
                    const infoJasa = hitungInfoJasa(p)
                    const st = cekStatusTenorPinjaman(p)

                    const targetPokokBln = Math.round(p.jumlahPinjaman / Math.max(1, p.tenorBulan))
                    const pokokSudah =
                      modeTarget === 'BULANAN' ? p.pokokBulanIni : p.pokokTerbayarGlobal
                    const pokokTarget =
                      modeTarget === 'BULANAN' ? targetPokokBln : p.jumlahPinjaman
                    const pokokTercapai = pokokTarget > 0 && pokokSudah >= pokokTarget

                    const jasaSudah =
                      modeTarget === 'BULANAN' ? p.jasaBulanIni : infoJasa.jasaTerbayar
                    const jasaTarget =
                      modeTarget === 'BULANAN' ? infoJasa.jasaBulanan : infoJasa.targetTotalJasa
                    const jasaTercapai = jasaTarget > 0 && jasaSudah >= jasaTarget

                    return (
                      <tr key={p.id} className={`transition ${st.rowClass}`}>
                        <td className="py-3 px-4 font-mono text-xs cursor-pointer" onClick={() => bukaKartuPinjaman(p)}>
                          {new Date(p.tglPencairan).toLocaleDateString('id-ID')}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 cursor-pointer" onClick={() => bukaKartuPinjaman(p)}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>
                              {p.noAnggota} - {p.namaAnggota}
                            </span>
                            {p.sudahDiperbaruiBulanIni && (
                              <span
                                title={`Data bulan ${labelBulanIniPendek} sudah diceklis di kartu angsuran. Tanda ini otomatis hilang saat masuk bulan berikutnya.`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-sm"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Diperbarui ({labelBulanIniPendek})
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] font-normal text-slate-600">
                            {p.tenorBulan} Bln ({p.bungaPersen}%)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="bg-white/80 text-emerald-900 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-200">
                            {p.resortAnggota}
                          </span>
                        </td>

                        {/* KOLOM POKOK: SUDAH BAYAR / TARGET */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="font-mono text-xs font-extrabold">
                            <span
                              className={
                                pokokTercapai
                                  ? 'text-emerald-700'
                                  : pokokSudah > 0
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                              }
                            >
                              Rp {pokokSudah.toLocaleString('id-ID')}
                            </span>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className="text-slate-800">
                              Rp {pokokTarget.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            Pinjaman: Rp {p.jumlahPinjaman.toLocaleString('id-ID')}
                          </span>
                        </td>

                        {/* KOLOM JASA: SUDAH BAYAR / TARGET */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="font-mono text-xs font-extrabold">
                            <span
                              className={
                                jasaTercapai || infoJasa.jasaSudahLunas
                                  ? 'text-emerald-700'
                                  : jasaSudah > 0
                                  ? 'text-blue-700'
                                  : 'text-slate-500'
                              }
                            >
                              Rp {jasaSudah.toLocaleString('id-ID')}
                            </span>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className="text-blue-900">
                              Rp {jasaTarget.toLocaleString('id-ID')}
                            </span>
                          </div>
                          {infoJasa.jasaSudahLunas ? (
                            <span
                              title={`Total jasa terbayar Rp ${infoJasa.jasaTerbayar.toLocaleString('id-ID')} dari target Rp ${infoJasa.targetTotalJasa.toLocaleString('id-ID')}`}
                              className="block mt-0.5"
                            >
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" /> Jasa Lunas
                              </span>
                            </span>
                          ) : modeTarget === 'BULANAN' && jasaTercapai ? (
                            <span className="block mt-0.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 text-[10px] font-bold">
                                ✓ Lunas Bln Ini
                              </span>
                            </span>
                          ) : null}
                        </td>

                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${st.badgeClass}`}>
                            {st.label}
                          </span>
                          {st.tglJatuhTempo && (
                            <span className="block text-[10px] text-slate-600 mt-0.5">
                              JT: {formatTanggalPendek(st.tglJatuhTempo)} • {st.keterangan}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-amber-800 whitespace-nowrap">
                          {p.status === 'Lunas' ? 'LUNAS' : `Rp ${p.sisaPinjaman.toLocaleString('id-ID')}`}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => bukaKartuPinjaman(p)}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded text-xs font-semibold"
                          >
                            Buka Kartu
                          </button>
                        </td>
                        {role === 'ADMIN' && (
                          <td className="py-3 px-3 text-center">
                            <div className="flex justify-center gap-1">
                              <button
                                type="button"
                                className="text-amber-700 hover:bg-amber-100 p-1.5 rounded"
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
                                  else {
                                    showToast('Pinjaman dihapus!', 'success')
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
                                    if (!confirm('HAPUS PINJAMAN INI BESERTA SELURUH ANGSURANNYA?'))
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
                {dataPinj && dataPinj.rows.length > 0 && (
                  <tr className="bg-slate-200 font-extrabold text-slate-800 border-t-2 border-slate-400 text-xs font-mono">
                    <td colSpan={3} className="py-3 px-4 text-right uppercase font-sans">
                      Total Filter ({modeTarget === 'BULANAN' ? labelBulanTarget : 'Global'}):
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="text-emerald-800">
                        Rp {totalSudahPokok.toLocaleString('id-ID')}
                      </span>
                      <span className="text-slate-500 mx-1">/</span>
                      <span>Rp {totalTargetPokok.toLocaleString('id-ID')}</span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="text-emerald-800">
                        Rp {totalSudahJasa.toLocaleString('id-ID')}
                      </span>
                      <span className="text-slate-500 mx-1">/</span>
                      <span className="text-blue-900">
                        Rp {totalTargetJasa.toLocaleString('id-ID')}
                      </span>
                    </td>
                    <td />
                    <td className="py-3 px-3 text-right text-amber-900 whitespace-nowrap">
                      Rp {dataPinj.totals.sisaPokok.toLocaleString('id-ID')}
                    </td>
                    <td colSpan={2} />
                  </tr>
                )}
              </tbody>
            </table>
            <PaginationBar
              page={pagePinj}
              totalItems={dataPinj?.total ?? 0}
              perPage={50}
              onPageChange={setPagePinj}
            />
          </div>

          {/* TABEL 2: RIWAYAT BAYAR HUTANG (+ TOTAL ANGSURAN MASUK PER BULAN / GLOBAL) */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
            <div className="p-4 bg-amber-700 text-white flex flex-wrap justify-between items-center gap-3">
              <h3 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
                2. Tabel Riwayat Bayar Hutang
                {loadingAngs && <Loader2 className="w-4 h-4 animate-spin text-amber-200" />}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {/* TOGGLE PER BULAN / GLOBAL */}
                <div className="inline-flex rounded-lg border border-amber-500 bg-amber-800 p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setModeAngs('BULANAN')
                      setPageAngs(1)
                    }}
                    className={`px-2.5 py-1 rounded-md transition ${
                      modeAngs === 'BULANAN'
                        ? 'bg-white text-amber-900 shadow-sm'
                        : 'text-amber-100 hover:text-white'
                    }`}
                  >
                    Per Bulan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModeAngs('GLOBAL')
                      setPageAngs(1)
                    }}
                    className={`px-2.5 py-1 rounded-md transition ${
                      modeAngs === 'GLOBAL'
                        ? 'bg-white text-amber-900 shadow-sm'
                        : 'text-amber-100 hover:text-white'
                    }`}
                  >
                    Global
                  </button>
                </div>

                {modeAngs === 'BULANAN' && (
                  <input
                    type="month"
                    value={bulanAngs}
                    onChange={(e) => {
                      if (e.target.value) {
                        setBulanAngs(e.target.value)
                        setPageAngs(1)
                      }
                    }}
                    className="bg-amber-800 border border-amber-500 text-white rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                )}

                <select
                  value={sortAngs}
                  onChange={(e) => {
                    setSortAngs(e.target.value as any)
                    setPageAngs(1)
                  }}
                  className="bg-amber-800 border border-amber-600 text-white rounded-lg px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="terbaru" className="bg-white text-slate-800">Baru Saja Masuk</option>
                  <option value="terlama" className="bg-white text-slate-800">Terlama Masuk</option>
                  <option value="noAnggota" className="bg-white text-slate-800">Urut No Anggota</option>
                </select>
                <select
                  value={resortAngs}
                  onChange={(e) => {
                    setResortAngs(e.target.value)
                    setPageAngs(1)
                  }}
                  className="bg-amber-800 border border-amber-600 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="" className="bg-white text-slate-800">-- All Resort --</option>
                  {daftarResort.map((r) => (
                    <option key={r} value={r} className="bg-white text-slate-800">{r}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Cari Nasabah..."
                  value={searchAngs}
                  onChange={(e) => {
                    setSearchAngs(e.target.value)
                    setPageAngs(1)
                  }}
                  className="px-3 py-1.5 bg-amber-800 border border-amber-600 text-white placeholder-amber-200 rounded-lg text-xs w-40"
                />
                <span className="text-xs bg-amber-800 px-3 py-1.5 rounded-full border border-amber-600 font-bold">
                  {dataAngs?.total ?? 0} Transaksi
                </span>
              </div>
            </div>

            {/* RINGKASAN TOTAL ANGSURAN YANG SUDAH MASUK (PER BULAN / GLOBAL) */}
            <div className="p-3.5 bg-amber-50/50 border-b border-amber-200 grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase text-emerald-900 flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                    Total Angsuran Masuk
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-950">
                    {modeAngs === 'BULANAN' ? labelBulanAngs : 'Global (Semua Waktu)'}
                  </span>
                </div>
                <p className="text-lg md:text-xl font-extrabold text-emerald-700 font-mono mt-1">
                  Rp {(dataAngs?.totals?.totalAngsuranMasuk ?? 0).toLocaleString('id-ID')}
                </p>
                <span className="text-[11px] text-emerald-800/80">
                  {dataAngs?.total ?? 0} pembayaran masuk{resortAngs ? ` • ${resortAngs}` : ' • Semua Resort'}
                </span>
              </div>

              <div className="bg-white border border-amber-200 rounded-xl p-3.5">
                <span className="text-[11px] font-extrabold uppercase text-amber-900 block">
                  Total Pokok Masuk ({modeAngs === 'BULANAN' ? labelBulanAngs : 'Global'})
                </span>
                <p className="text-lg md:text-xl font-extrabold text-amber-800 font-mono mt-1">
                  Rp {(dataAngs?.totals?.totalPokokMasuk ?? 0).toLocaleString('id-ID')}
                </p>
                <span className="text-[11px] text-slate-500">
                  Akumulasi setoran pokok pinjaman
                </span>
              </div>

              <div className="bg-white border border-blue-200 rounded-xl p-3.5">
                <span className="text-[11px] font-extrabold uppercase text-blue-900 block">
                  Total Jasa Masuk ({modeAngs === 'BULANAN' ? labelBulanAngs : 'Global'})
                </span>
                <p className="text-lg md:text-xl font-extrabold text-blue-800 font-mono mt-1">
                  Rp {(dataAngs?.totals?.totalJasaMasuk ?? 0).toLocaleString('id-ID')}
                </p>
                <span className="text-[11px] text-slate-500">
                  Akumulasi setoran jasa / bunga pinjaman
                </span>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Tanggal Bayar</th>
                  <th className="py-3 px-4">Nasabah / Anggota</th>
                  <th className="py-3 px-3 text-center">Resort</th>
                  <th className="py-3 px-3 text-right">Bayar Pokok</th>
                  <th className="py-3 px-3 text-right">Bayar Jasa</th>
                  <th className="py-3 px-3 text-right font-bold">Total Setoran</th>
                  <th className="py-3 px-4 text-right">Sisa Pokok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!dataAngs || dataAngs.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Tidak ada riwayat angsuran pada periode ini.
                    </td>
                  </tr>
                ) : (
                  dataAngs.rows.map((b) => {
                    const merah = b.isDanaTalangan
                    return (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs text-slate-800">
                          {new Date(b.tglBayar).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {b.noAnggota} - {b.namaAnggota}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            {b.resortAnggota}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-amber-800">
                          Rp {b.bayarPokok.toLocaleString('id-ID')}
                        </td>
                        <td className={`py-3 px-3 text-right font-bold ${merah ? 'text-red-600' : 'text-blue-800'}`}>
                          Rp {b.bayarJasa.toLocaleString('id-ID')}
                          {merah && (
                            <span className="block text-[10px] font-semibold text-red-600">
                              {b.talanganLunas ? 'Talangan ✓' : 'Dana Talangan'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                          Rp {(b.bayarPokok + b.bayarJasa).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                          {b.sisaPokok === 0 ? (
                            <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-xs font-bold">
                              LUNAS
                            </span>
                          ) : (
                            `Rp ${b.sisaPokok.toLocaleString('id-ID')}`
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}

                {dataAngs && dataAngs.rows.length > 0 && (
                  <tr className="bg-amber-100/80 font-extrabold text-slate-900 border-t-2 border-amber-400 text-xs font-mono">
                    <td colSpan={3} className="py-3 px-4 text-right uppercase font-sans">
                      Total Angsuran Masuk ({modeAngs === 'BULANAN' ? labelBulanAngs : 'Global'}):
                    </td>
                    <td className="py-3 px-3 text-right text-amber-900 whitespace-nowrap">
                      Rp {(dataAngs.totals?.totalPokokMasuk ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right text-blue-900 whitespace-nowrap">
                      Rp {(dataAngs.totals?.totalJasaMasuk ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-800 whitespace-nowrap">
                      Rp {(dataAngs.totals?.totalAngsuranMasuk ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
            <PaginationBar
              page={pageAngs}
              totalItems={dataAngs?.total ?? 0}
              perPage={50}
              onPageChange={setPageAngs}
            />
          </div>
        </>
      )}

      {/* =================================================
          SUB-VIEW 2: BUKU TALANGAN JASA (PENA MERAH)
      ================================================= */}
      {subView === 'BUKU_TALANGAN' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-5">
              <span className="text-xs font-bold uppercase text-red-800">
                Total Talangan Jasa Belum Diganti ({resortTal || 'Semua Resort'})
              </span>
              <p className="text-2xl font-extrabold text-red-600 mt-1">
                Rp {(dataTal?.ringkasan.totalBelum ?? 0).toLocaleString('id-ID')}
              </p>
              <p className="text-xs text-red-700 mt-1">
                {dataTal?.ringkasan.jumlahBelum ?? 0} catatan pena merah belum diganti anggota
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <span className="text-xs font-bold uppercase text-emerald-800">
                Talangan Jasa Sudah Diganti ({resortTal || 'Semua Resort'})
              </span>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                Rp {(dataTal?.ringkasan.totalSudah ?? 0).toLocaleString('id-ID')}
              </p>
              <p className="text-xs text-emerald-700 mt-1">
                {dataTal?.ringkasan.jumlahSudah ?? 0} catatan talangan sudah dikembalikan
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-red-200 overflow-x-auto">
            <div className="p-4 bg-red-700 text-white flex flex-wrap justify-between items-center gap-3">
              <h3 className="font-bold text-sm uppercase tracking-wider flex items-center gap-2">
                <PenTool className="w-4 h-4" /> Buku Talangan Jasa (Daftar Anggota Pena Merah)
                {loadingTal && <Loader2 className="w-4 h-4 animate-spin" />}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusTal}
                  onChange={(e) => {
                    setStatusTal(e.target.value as any)
                    setPageTal(1)
                  }}
                  className="bg-red-800 border border-red-600 text-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="BELUM" className="bg-white text-slate-800">Belum Diganti Saja</option>
                  <option value="LUNAS" className="bg-white text-slate-800">Sudah Diganti Saja</option>
                  <option value="SEMUA" className="bg-white text-slate-800">Semua Catatan Talangan</option>
                </select>
                <select
                  value={resortTal}
                  onChange={(e) => {
                    setResortTal(e.target.value)
                    setPageTal(1)
                  }}
                  className="bg-red-800 border border-red-600 text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="" className="bg-white text-slate-800">-- Semua Resort --</option>
                  {daftarResort.map((r) => (
                    <option key={r} value={r} className="bg-white text-slate-800">{r}</option>
                  ))}
                </select>
                <input
                  type="month"
                  value={bulanTal}
                  onChange={(e) => {
                    setBulanTal(e.target.value)
                    setPageTal(1)
                  }}
                  className="bg-red-800 border border-red-600 text-white rounded-lg px-2 py-1.5 text-xs font-mono"
                />
                {bulanTal && (
                  <button
                    onClick={() => {
                      setBulanTal('')
                      setPageTal(1)
                    }}
                    className="bg-slate-900 px-2 py-1 rounded text-xs font-bold"
                  >
                    X
                  </button>
                )}
                <input
                  type="text"
                  placeholder="Cari Nama / No..."
                  value={searchTal}
                  onChange={(e) => {
                    setSearchTal(e.target.value)
                    setPageTal(1)
                  }}
                  className="px-3 py-1.5 bg-red-800 border border-red-600 text-white placeholder-red-200 rounded-lg text-xs w-44"
                />
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Anggota</th>
                  <th className="py-3 px-3 text-center">Resort</th>
                  <th className="py-3 px-3 text-right text-red-700">Jasa Ditalangi</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!dataTal || dataTal.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      {loadingTal ? 'Memuat Buku Talangan...' : 'Belum ada catatan talangan jasa pada filter ini.'}
                    </td>
                  </tr>
                ) : (
                  dataTal.rows.map((item) => (
                    <tr key={item.id} className={item.talanganLunas ? 'bg-slate-50/70' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4 font-mono text-xs text-slate-800">
                        {new Date(item.tglBayar).toLocaleDateString('id-ID')}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">
                          {item.noAnggota} - {item.namaAnggota}
                        </span>
                        <span className="text-[11px] text-slate-500">{item.alamatAnggota}</span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                          {item.resortAnggota}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-red-600">
                        Rp {item.bayarJasa.toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {item.talanganLunas ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Diganti
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-red-100 text-red-700 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                            Belum Diganti
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => bukaKartuPinjaman(item.pinjaman)}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-xs font-semibold"
                          >
                            Kartu
                          </button>
                          {role === 'ADMIN' && (
                            <button
                              type="button"
                              disabled={loadingToggleTalId === item.id}
                              onClick={() => handleToggleTalanganLunas(item.id, item.talanganLunas)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold transition disabled:opacity-50 ${
                                item.talanganLunas
                                  ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {item.talanganLunas ? (
                                <>
                                  <RotateCcw className="w-3 h-3" /> Batal
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Tandai Diganti
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <PaginationBar
              page={pageTal}
              totalItems={dataTal?.total ?? 0}
              perPage={50}
              onPageChange={setPageTal}
            />
          </div>
        </div>
      )}

      {/* =================================================
          MODAL VERIFIKASI TRANSAKSI (ANTI KLIK 2X + INFO JASA LUNAS)
      ================================================= */}
      {konfirmasiModal && (
        <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div
              className={`px-5 py-4 flex items-center gap-3 text-white ${
                konfirmasiModal.tipe === 'PENCAIRAN'
                  ? 'bg-emerald-800'
                  : konfirmasiModal.isDanaTalangan
                  ? 'bg-red-700'
                  : 'bg-amber-600'
              }`}
            >
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <h3 className="font-extrabold text-sm">
                  {konfirmasiModal.tipe === 'PENCAIRAN'
                    ? 'Verifikasi Pencairan Pinjaman'
                    : konfirmasiModal.isDanaTalangan
                    ? 'Verifikasi Dana Talangan Jasa (Pena Merah)'
                    : 'Verifikasi Pembayaran Angsuran'}
                </h3>
                <p className="text-[11px] opacity-90">
                  Periksa kembali data sebelum menyimpan agar tidak tercatat ganda.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <p className="text-slate-700 font-medium">
                {konfirmasiModal.tipe === 'PENCAIRAN'
                  ? 'Apakah Anda yakin akan mengajukan pencairan pinjaman dengan rincian berikut?'
                  : konfirmasiModal.isDanaTalangan
                  ? 'Apakah Anda yakin akan mencatat pembayaran Dana Talangan Jasa (Pena Merah) ini?'
                  : 'Apakah Anda yakin akan menyimpan pembayaran angsuran dengan rincian berikut?'}
              </p>

              {konfirmasiModal.tipe === 'ANGSURAN' && konfirmasiModal.jasaSudahLunas && (
                <div
                  className={`rounded-xl p-3 text-xs border flex items-start gap-2 ${
                    konfirmasiModal.bayarJasa > 0
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  }`}
                >
                  {konfirmasiModal.bayarJasa > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {konfirmasiModal.bayarJasa > 0
                      ? `Perhatian: Jasa pinjaman ini sebenarnya sudah LUNAS, tetapi Anda tetap mengisi Bayar Jasa Rp ${konfirmasiModal.bayarJasa.toLocaleString('id-ID')}. Pastikan memang disengaja.`
                      : 'Pemberitahuan: Jasa pinjaman ini sudah LUNAS.'}
                  </span>
                </div>
              )}

              {konfirmasiModal.tipe === 'ANGSURAN' &&
                !konfirmasiModal.jasaSudahLunas &&
                konfirmasiModal.sisaTargetJasa > 0 &&
                konfirmasiModal.bayarJasa >= konfirmasiModal.sisaTargetJasa && (
                  <div className="rounded-xl p-3 text-xs border bg-emerald-50 border-emerald-300 text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Dengan pembayaran ini, <strong>Jasa pinjaman langsung LUNAS</strong>.
                    </span>
                  </div>
                )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Anggota:</span>
                  <strong className="text-slate-900 text-right">
                    {konfirmasiModal.noAnggota} - {konfirmasiModal.namaAnggota}
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Resort:</span>
                  <strong className="text-emerald-800">{konfirmasiModal.resort}</strong>
                </div>

                {konfirmasiModal.tipe === 'PENCAIRAN' ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tanggal Pinjam:</span>
                      <strong className="font-mono">
                        {new Date(konfirmasiModal.tglPencairan).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tenor &amp; Jasa:</span>
                      <strong>
                        {konfirmasiModal.tenorBulan} Bulan ({konfirmasiModal.bungaPersen}% / bln)
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Target Jasa / Bln:</span>
                      <strong className="text-blue-700">
                        Rp {konfirmasiModal.jasaBulanan.toLocaleString('id-ID')}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm">
                      <span className="font-bold text-slate-700">Pokok Pinjaman:</span>
                      <strong className="text-emerald-700 font-extrabold">
                        Rp {konfirmasiModal.jumlahPinjaman.toLocaleString('id-ID')}
                      </strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tanggal Bayar:</span>
                      <strong className="font-mono">
                        {new Date(konfirmasiModal.tglBayar).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Bayar Pokok:</span>
                      <strong className="text-amber-800">
                        Rp {konfirmasiModal.bayarPokok.toLocaleString('id-ID')}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Bayar Jasa:</span>
                      <strong className={konfirmasiModal.isDanaTalangan ? 'text-red-600' : 'text-blue-800'}>
                        Rp {konfirmasiModal.bayarJasa.toLocaleString('id-ID')}
                        {konfirmasiModal.isDanaTalangan ? ' (Talangan)' : ''}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Sisa Pokok Setelah Bayar:</span>
                      <strong className="text-slate-800">
                        Rp {Math.max(0, konfirmasiModal.sisaSebelumnya - konfirmasiModal.bayarPokok).toLocaleString('id-ID')}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm">
                      <span className="font-bold text-slate-700">Total Setoran:</span>
                      <strong className="text-emerald-700 font-extrabold">
                        Rp {(konfirmasiModal.bayarPokok + konfirmasiModal.bayarJasa).toLocaleString('id-ID')}
                      </strong>
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setKonfirmasiModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold disabled:opacity-50"
                >
                  Batal / Cek Lagi
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleEksekusiKonfirmasi}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow transition disabled:opacity-50 ${
                    konfirmasiModal.tipe === 'PENCAIRAN'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : konfirmasiModal.isDanaTalangan
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isPending
                    ? 'Menyimpan...'
                    : konfirmasiModal.tipe === 'PENCAIRAN'
                    ? 'Ya, Cairkan Sekarang'
                    : 'Ya, Bayar Sekarang'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================
          MODAL KARTU ANGSURAN (+ BANNER JASA SUDAH LUNAS)
      ================================================= */}
      {kartuModal && (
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
                <p className="text-slate-600">Alamat: Soko Bagelen, Purworejo • Sistem Bunga Putus</p>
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
                    : Rp {kartuModal.jumlahPinjaman.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            </div>

            {!loadingKartu && infoJasaKartu?.jasaSudahLunas && (
              <div className="mb-4 bg-emerald-100 border-2 border-emerald-500 text-emerald-900 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  PEMBERITAHUAN: JASA PINJAMAN INI SUDAH LUNAS
                </span>
                <span className="font-semibold">
                  Jasa terbayar Rp {infoJasaKartu.jasaTerbayar.toLocaleString('id-ID')} dari target Rp{' '}
                  {infoJasaKartu.targetTotalJasa.toLocaleString('id-ID')}
                </span>
              </div>
            )}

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
                      <th className="border border-slate-800 py-2 px-2 text-right">
                        Jasa yang<br />belum dibayar
                      </th>
                      <th className="border border-slate-800 py-2 px-2 text-right">
                        Tunggakan<br />Pokok
                      </th>
                      <th className="border border-slate-800 py-2 px-2 text-center">Cicilan</th>
                      <th className="border border-slate-800 py-2 px-2 text-right">Sisa Pinjaman</th>
                      <th className="border border-slate-800 py-2 px-2 text-center">
                        Tanda Tangan<br />Anggota
                      </th>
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
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right">-</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center">Awal</td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-right font-bold">
                        {kartuModal.jumlahPinjaman.toLocaleString('id-ID')}
                      </td>
                      <td className="border-x border-slate-800 py-1.5 px-2 text-center text-[10px] text-slate-400">
                        -
                      </td>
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

                    {(() => {
                      let runningJasaPaid = 0
                      let runningPokokPaid = 0
                      const tglPencairan = new Date(kartuModal.tglPencairan)
                      const targetJasaBulanan = Math.round(
                        kartuModal.jumlahPinjaman * (kartuModal.bungaPersen / 100)
                      )
                      const targetPokokBulanan = Math.round(
                        kartuModal.jumlahPinjaman / kartuModal.tenorBulan
                      )

                      return riwayatKartu.map((ang, idx) => {
                        const jumlahSetoran = (ang.bayarPokok || 0) + (ang.bayarJasa || 0)
                        runningJasaPaid += ang.bayarJasa || 0
                        runningPokokPaid += ang.bayarPokok || 0

                        const tglBayar = new Date(ang.tglBayar)
                        let blnDiff =
                          (tglBayar.getFullYear() - tglPencairan.getFullYear()) * 12 +
                          (tglBayar.getMonth() - tglPencairan.getMonth())
                        if (tglBayar.getDate() < tglPencairan.getDate()) blnDiff -= 1
                        const bulanTargetIdx = Math.min(Math.max(1, blnDiff), kartuModal.tenorBulan)

                        const tungJasa = targetJasaBulanan * bulanTargetIdx - runningJasaPaid
                        const tungPokok = targetPokokBulanan * bulanTargetIdx - runningPokokPaid
                        const dispJasa = kartuModal.status === 'Lunas' || tungJasa <= 0 ? 0 : tungJasa
                        const dispPokok = kartuModal.status === 'Lunas' || tungPokok <= 0 ? 0 : tungPokok

                        const merah = Boolean(ang.isDanaTalangan)

                        return (
                          <tr key={ang.id} className="border-b border-slate-400 hover:bg-sky-50/50">
                            <td className="border-x border-slate-800 py-2 px-2 text-center text-slate-900">
                              {new Date(ang.tglBayar).toLocaleDateString('id-ID')}
                            </td>
                            <td className="border-x border-slate-800 py-2 px-2 text-right font-semibold text-slate-900">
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
                            <td className="border-x border-slate-800 py-2 px-2 text-right font-bold text-slate-900">
                              {jumlahSetoran.toLocaleString('id-ID')}
                            </td>
                            <td
                              className={`border-x border-slate-800 py-2 px-2 text-right font-semibold ${
                                dispJasa > 0 ? 'text-red-600' : 'text-slate-800'
                              }`}
                            >
                              {dispJasa > 0 ? dispJasa.toLocaleString('id-ID') : '-'}
                            </td>
                            <td
                              className={`border-x border-slate-800 py-2 px-2 text-right font-semibold ${
                                dispPokok > 0 ? 'text-red-600' : 'text-slate-800'
                              }`}
                            >
                              {dispPokok > 0 ? dispPokok.toLocaleString('id-ID') : '-'}
                            </td>
                            <td className="border-x border-slate-800 py-2 px-2 text-center font-bold">
                              Ke-{idx + 1}
                            </td>
                            <td className="border-x border-slate-800 py-2 px-2 text-right font-extrabold">
                              {(ang.sisaPokok || 0).toLocaleString('id-ID')}
                            </td>

                            <td className="border-x border-slate-800 py-2 px-2 text-center font-sans">
                              <button
                                type="button"
                                disabled={role !== 'ADMIN' || loadingTtdId === ang.id}
                                onClick={() => handleToggleTtd(ang)}
                                title={
                                  ang.sudahTtd
                                    ? 'Sudah diceklis (klik untuk batal)'
                                    : 'Klik untuk ceklis tanda tangan & tandai data bulan ini sudah diperbarui'
                                }
                                className={`print:hidden inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition ${
                                  ang.sudahTtd
                                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-white border-slate-300 text-slate-500 hover:border-emerald-400 hover:text-emerald-700'
                                } disabled:opacity-60`}
                              >
                                {loadingTtdId === ang.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : ang.sudahTtd ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate max-w-[120px]">
                                  {ang.sudahTtd ? kartuModal.namaAnggota : 'Belum ceklis'}
                                </span>
                              </button>
                              <span className="hidden print:inline text-[10px] text-slate-800">
                                {ang.sudahTtd ? `✓ ${kartuModal.namaAnggota}` : ''}
                              </span>
                            </td>

                            <td className="border-x border-slate-800 py-2 px-1 text-center print:hidden font-sans bg-slate-50">
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  onClick={() =>
                                    onOpenKuitansi({
                                      noKuitansi: `KW-ANG-${ang.id.slice(0, 5).toUpperCase()}`,
                                      tanggal: new Date(ang.tglBayar).toLocaleDateString('id-ID'),
                                      namaAnggota: kartuModal.namaAnggota,
                                      noAnggota: kartuModal.noAnggota,
                                      jenisTransaksi: `PEMBAYARAN ANGSURAN KE-${idx + 1}${merah ? ' (TALANGAN JASA)' : ''}`,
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
                                    showToast('Riwayat angsuran berhasil dihapus.', 'success')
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
                                      if (!confirm('Hapus pembayaran angsuran ini secara permanen?'))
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

                    {Array.from({ length: Math.max(0, 6 - riwayatKartu.length) }).map((_, i) => (
                      <tr key={`empty-${i}`} className="border-b border-slate-300 h-7">
                        <td className="border-x border-slate-800 px-2 text-center text-slate-300">
                          {riwayatKartu.length + i + 1}
                        </td>
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800" />
                        <td className="border-x border-slate-800 print:hidden" />
                        {role === 'ADMIN' && <td className="border-x border-slate-800 print:hidden" />}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex flex-wrap justify-between items-center text-xs text-slate-600 print:hidden">
              <span>
                *Angka warna <strong className="text-red-600">merah</strong> di kolom Jasa menandakan Dana Talangan Jasa.
              </span>
              <button
                onClick={() => setKartuModal(null)}
                className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-1.5 rounded-lg font-semibold"
              >
                Tutup Kartu Angsuran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT PINJAMAN */}
      {editPinjamanModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 border border-slate-300">
            <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-amber-600" /> Edit Data Pinjaman
            </h3>
            <p className="text-xs text-slate-600 mb-4 border-b pb-2">
              <strong>{editPinjamanModal.nama} ({editPinjamanModal.noAnggota})</strong>
            </p>
            <form
              action={async (formData) => {
                setIsPending(true)
                const res = await editPinjamanLengkap(formData)
                if (res?.error) showToast(res.error, 'error')
                else {
                  showToast('Data pinjaman berhasil diubah!', 'success')
                  setEditPinjamanModal(null)
                  setRefreshTick((n) => n + 1)
                }
                setIsPending(false)
              }}
              className="space-y-3"
            >
              <input type="hidden" name="pinjamanId" value={editPinjamanModal.id} />
              <div>
                <label className="block text-xs font-bold mb-1">Tanggal Pencairan</label>
                <input
                  type="date"
                  name="tglBaru"
                  defaultValue={editPinjamanModal.tglSaatIni}
                  required
                  className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Pokok Pinjaman Awal (Rp)</label>
                <input
                  type="number"
                  name="pokokAwalBaru"
                  defaultValue={editPinjamanModal.pokokAwal}
                  required
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Tenor &amp; Bunga</label>
                <select
                  name="paketTenor"
                  defaultValue={editPinjamanModal.paketTenorSekarang}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  {OPSI_TENOR_PINJAMAN.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditPinjamanModal(null)}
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

      {/* MODAL EDIT ANGSURAN (POKOK TERKUNCI 0 JIKA DANA TALANGAN) */}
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
                    className={`w-full border rounded-lg px-3 py-2 text-sm ${
                      editAngsuranModal.isDanaTalangan ? 'border-red-400 text-red-600 font-bold' : ''
                    }`}
                  />
                </div>
              </div>
              {editAngsuranModal.isDanaTalangan && (
                <p className="text-[11px] text-red-600">
                  *Catatan Dana Talangan: Pokok dikunci Rp 0, hanya Jasa yang bisa diubah.
                </p>
              )}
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