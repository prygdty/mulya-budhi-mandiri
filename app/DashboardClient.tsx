'use client'

import React, { useState, useTransition } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import {
  Wallet,
  CreditCard,
  BookOpen,
  ShieldCheck,
  Eye,
  BookMarked,
  LayoutDashboard,
  UserPlus,
  LogOut,
  Lock,
  ClipboardList,
  RefreshCw,
  Archive,
} from 'lucide-react'
import {
  getInitialDashboardData,
  type DashboardSummary,
} from './actions-query'
import {
  ToastNotification,
  ModalKuitansi,
  compareNoAnggota,
  type KuitansiData,
} from '@/components/shared/KoperasiHelpers'
import TabRingkasan from '@/components/tabs/TabRingkasan'
import TabLaporanHarian from '@/components/tabs/TabLaporanHarian'
import TabAnggota from '@/components/tabs/TabAnggota'
import TabPinjaman from '@/components/tabs/TabPinjaman'
import TabArsip from '@/components/tabs/TabArsip'
import TabBukuTabungan from '@/components/tabs/TabBukuTabungan'
import TabJasa05 from '@/components/tabs/TabJasa05'
import TabInputSimpanan from '@/components/tabs/TabInputSimpanan'

export type TabKey =
  | 'RINGKASAN'
  | 'LAPORAN_HARIAN'
  | 'ANGGOTA'
  | 'PINJAMAN'
  | 'ARSIP'
  | 'BUKU_TABUNGAN'
  | 'TABEL_JASA_05'
  | 'INPUT_TRANSAKSI'

const INITIAL_TAB_VERSIONS: Record<TabKey, number> = {
  RINGKASAN: 0,
  LAPORAN_HARIAN: 0,
  ANGGOTA: 0,
  PINJAMAN: 0,
  ARSIP: 0,
  BUKU_TABUNGAN: 0,
  TABEL_JASA_05: 0,
  INPUT_TRANSAKSI: 0,
}

export default function DashboardClient({
  initialSummary,
  initialResorts,
}: {
  initialSummary: DashboardSummary
  initialResorts: string[]
}) {
  const { data: session, status } = useSession()
  const [isKetuaMode, setIsKetuaMode] = useState(false)
  const role: 'ADMIN' | 'KETUA' | null = session ? 'ADMIN' : isKetuaMode ? 'KETUA' : null

  const [summary, setSummary] = useState<DashboardSummary>(initialSummary)
  const [activeTab, setActiveTab] = useState<TabKey>('RINGKASAN')
  const [visitedTabs, setVisitedTabs] = useState<TabKey[]>(['RINGKASAN'])
  const [tabVersions, setTabVersions] = useState<Record<TabKey, number>>(INITIAL_TAB_VERSIONS)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isSwitchingTab, startTabTransition] = useTransition()

  const [daftarResortMode, setDaftarResortMode] = useState<string[]>(initialResorts)
  const [selectedAnggotaBukuId, setSelectedAnggotaBukuId] = useState<string>('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [kuitansiModal, setKuitansiModal] = useState<KuitansiData | null>(null)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const pindahTab = (tab: TabKey) => {
    startTabTransition(() => {
      setVisitedTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]))
      setActiveTab(tab)
    })
  }

  const segarkanTabAktif = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    try {
      if (activeTab === 'RINGKASAN' || activeTab === 'ARSIP') {
        const res = await getInitialDashboardData()
        setSummary(res.summary)
        setDaftarResortMode(res.daftarResort)
      }
      setTabVersions((prev) => ({
        ...prev,
        [activeTab]: prev[activeTab] + 1,
      }))
      showToast('Data tab berhasil disegarkan.', 'success')
    } catch {
      showToast('Gagal menyegarkan data tab.', 'error')
    } finally {
      setIsRefreshing(false)
    }
  }

  const bukaBukuAnggota = (anggotaId: string) => {
    setSelectedAnggotaBukuId(anggotaId)
    pindahTab('BUKU_TABUNGAN')
  }

  const tambahResortBaru = (namaResort: string) => {
    const bersih = namaResort.trim()
    if (!bersih || daftarResortMode.includes(bersih)) return
    setDaftarResortMode((prev) => [...prev, bersih].sort(compareNoAnggota))
    showToast(`Resort "${bersih}" ditambahkan ke daftar.`, 'success')
  }

  const handleLogout = () => {
    setVisitedTabs(['RINGKASAN'])
    setActiveTab('RINGKASAN')
    if (role === 'ADMIN') signOut()
    else setIsKetuaMode(false)
  }

  if (!role && status !== 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-900 to-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-8 md:p-12 max-w-md w-full text-center relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-32 h-32 bg-emerald-100 rounded-full blur-3xl opacity-60" />
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-blue-100 rounded-full blur-3xl opacity-60" />
          <div className="relative z-10">
            <div className="bg-emerald-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <ShieldCheck className="w-10 h-10 text-emerald-700" />
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 tracking-tight mb-2">
              Koperasi Mulya Budi
            </h1>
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
              <div className="flex-grow border-t border-slate-200" />
              <span className="flex-shrink-0 mx-4 text-slate-400 text-xs font-semibold uppercase tracking-widest">
                atau
              </span>
              <div className="flex-grow border-t border-slate-200" />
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
      <ToastNotification
        message={toast?.message || ''}
        type={toast?.type || 'success'}
        onClose={() => setToast(null)}
      />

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
              {role === 'ADMIN'
                ? `Super Admin (${session?.user?.name || 'Aktif'})`
                : 'Mode Monitoring (Pak Ketua)'}
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-semibold text-sm shadow transition"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      {role === 'KETUA' && (
        <div className="bg-amber-100 border-b border-amber-300 text-amber-900 px-6 py-2.5 text-center text-sm font-medium print:hidden">
          <Lock className="w-4 h-4 inline-block mr-1" />
          Mode Pantau Aktif (Pak Ketua): Hak akses untuk menambah, menghapus, atau mengubah transaksi sedang dikunci.
        </div>
      )}

      {/* MENU NAVIGASI TAB */}
      <div className="max-w-7xl mx-auto px-6 pt-6 print:hidden">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 items-center">
          {[
            { id: 'RINGKASAN' as const, label: 'Dashboard', icon: LayoutDashboard },
            { id: 'LAPORAN_HARIAN' as const, label: 'Laporan Kerja Harian', icon: ClipboardList },
            {
              id: 'ANGGOTA' as const,
              label: `Data Resort & Anggota (${summary.totalAnggotaAktifCount})`,
              icon: UserPlus,
            },
            { id: 'PINJAMAN' as const, label: 'Pinjaman & Angsuran', icon: CreditCard },
            {
              id: 'ARSIP' as const,
              label: `Arsip (${summary.jumlahPinjamanLunas})`,
              icon: Archive,
            },
            { id: 'BUKU_TABUNGAN' as const, label: 'Buku Simpanan', icon: BookOpen },
            { id: 'TABEL_JASA_05' as const, label: 'Tabel Jasa 0,5%', icon: BookMarked },
            { id: 'INPUT_TRANSAKSI' as const, label: 'Input Simpanan', icon: Wallet },
          ].map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => pindahTab(item.id)}
                className={`flex-auto flex items-center justify-center whitespace-nowrap gap-1.5 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === item.id
                    ? 'bg-emerald-700 text-white shadow'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" /> {item.label}
              </button>
            )
          })}

          <button
            type="button"
            onClick={segarkanTabAktif}
            disabled={isRefreshing}
            title="Muat ulang data terbaru pada tab yang sedang dibuka"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-700' : ''}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        </div>
      </div>

      {/* KONTEN TAB (KEEP-ALIVE) */}
      <main
        className={`max-w-7xl mx-auto px-6 py-6 transition-opacity ${
          isSwitchingTab ? 'opacity-70' : 'opacity-100'
        } ${kuitansiModal || isPrintModalOpen ? 'print:hidden' : ''}`}
      >
        {visitedTabs.includes('RINGKASAN') && (
          <div className={activeTab === 'RINGKASAN' ? '' : 'hidden'}>
            <TabRingkasan
              key={tabVersions.RINGKASAN}
              summary={summary}
              daftarResort={daftarResortMode}
              onPindahTab={pindahTab}
            />
          </div>
        )}

        {visitedTabs.includes('LAPORAN_HARIAN') && (
          <div className={activeTab === 'LAPORAN_HARIAN' ? '' : 'hidden'}>
            <TabLaporanHarian
              key={tabVersions.LAPORAN_HARIAN}
              daftarResort={daftarResortMode}
            />
          </div>
        )}

        {visitedTabs.includes('ANGGOTA') && (
          <div className={activeTab === 'ANGGOTA' ? '' : 'hidden'}>
            <TabAnggota
              key={tabVersions.ANGGOTA}
              role={role}
              daftarResort={daftarResortMode}
              onTambahResort={tambahResortBaru}
              onBukaBuku={bukaBukuAnggota}
              showToast={showToast}
            />
          </div>
        )}

        {visitedTabs.includes('PINJAMAN') && (
          <div className={activeTab === 'PINJAMAN' ? '' : 'hidden'}>
            <TabPinjaman
              key={tabVersions.PINJAMAN}
              role={role}
              daftarResort={daftarResortMode}
              showToast={showToast}
              onOpenKuitansi={setKuitansiModal}
              onPrintModalChange={setIsPrintModalOpen}
            />
          </div>
        )}

        {visitedTabs.includes('ARSIP') && (
          <div className={activeTab === 'ARSIP' ? '' : 'hidden'}>
            <TabArsip
              key={tabVersions.ARSIP}
              role={role}
              daftarResort={daftarResortMode}
              showToast={showToast}
              onOpenKuitansi={setKuitansiModal}
              onPrintModalChange={setIsPrintModalOpen}
            />
          </div>
        )}

        {visitedTabs.includes('BUKU_TABUNGAN') && (
          <div className={activeTab === 'BUKU_TABUNGAN' ? '' : 'hidden'}>
            <TabBukuTabungan
              key={tabVersions.BUKU_TABUNGAN}
              role={role}
              daftarResort={daftarResortMode}
              initialAnggotaId={selectedAnggotaBukuId}
              showToast={showToast}
              onOpenKuitansi={setKuitansiModal}
            />
          </div>
        )}

        {visitedTabs.includes('TABEL_JASA_05') && (
          <div className={activeTab === 'TABEL_JASA_05' ? '' : 'hidden'}>
            <TabJasa05
              key={tabVersions.TABEL_JASA_05}
              role={role}
              daftarResort={daftarResortMode}
              showToast={showToast}
              onBukaBuku={bukaBukuAnggota}
            />
          </div>
        )}

        {visitedTabs.includes('INPUT_TRANSAKSI') && (
          <div className={activeTab === 'INPUT_TRANSAKSI' ? '' : 'hidden'}>
            <TabInputSimpanan
              key={tabVersions.INPUT_TRANSAKSI}
              role={role}
              daftarResort={daftarResortMode}
              showToast={showToast}
            />
          </div>
        )}
      </main>

      <ModalKuitansi kuitansi={kuitansiModal} onClose={() => setKuitansiModal(null)} />
    </div>
  )
}