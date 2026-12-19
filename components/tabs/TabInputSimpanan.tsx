'use client'

import React, { useState, useEffect } from 'react'
import { PlusCircle, Search, Lock } from 'lucide-react'
import { transaksiSimpanan } from '@/app/actions'
import { cariAnggotaDropdown } from '@/app/actions-query'

export default function TabInputSimpanan({
  role,
  daftarResort,
  showToast,
}: {
  role: 'ADMIN' | 'KETUA' | null
  daftarResort: string[]
  showToast: (msg: string, type?: 'success' | 'error') => void
}) {
  const todayStr = new Date().toISOString().slice(0, 10)
  const [resortTransaksiForm, setResortTransaksiForm] = useState('')
  const [searchFormTransaksi, setSearchFormTransaksi] = useState('')
  const [opsiAnggota, setOpsiAnggota] = useState<any[]>([])
  const [isPending, setIsPending] = useState(false)

  useEffect(() => {
    if (role !== 'ADMIN') return
    const t = setTimeout(() => {
      cariAnggotaDropdown(resortTransaksiForm, searchFormTransaksi, true).then(setOpsiAnggota)
    }, 250)
    return () => clearTimeout(t)
  }, [role, resortTransaksiForm, searchFormTransaksi])

  if (role !== 'ADMIN') {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 max-w-xl text-sm text-amber-900 flex items-center gap-3">
        <Lock className="w-5 h-5 shrink-0" />
        <span>Mode Monitoring (Pak Ketua) hanya dapat melihat data dan tidak dapat menginput simpanan.</span>
      </div>
    )
  }

  return (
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
            showToast(err?.message || 'Gagal menyimpan transaksi simpanan.', 'error')
          }
          setIsPending(false)
        }}
        className="space-y-4"
      >
        <div className="border-b border-slate-100 pb-3">
          <label className="block text-xs font-bold text-emerald-700 mb-1">
            Filter Resort (Opsional)
          </label>
          <select
            value={resortTransaksiForm}
            onChange={(e) => setResortTransaksiForm(e.target.value)}
            className="w-full border border-emerald-200 bg-emerald-50 rounded-lg px-3 py-2 text-sm text-emerald-900"
          >
            <option value="">-- Semua Resort --</option>
            {daftarResort.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Pilih Anggota Aktif (Urut No Anggota)
            </label>
            <div className="flex gap-2">
              <div className="relative w-1/3">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari..."
                  value={searchFormTransaksi}
                  onChange={(e) => setSearchFormTransaksi(e.target.value)}
                  className="pl-8 pr-2 py-2 border border-slate-300 rounded-lg text-sm w-full"
                />
              </div>
              <select
                name="anggotaId"
                required
                className="w-2/3 border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Anggota ({opsiAnggota.length}) --</option>
                {opsiAnggota.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.noAnggota} - {a.namaLengkap} ({a.resort})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Tanggal Transaksi
            </label>
            <input
              type="date"
              name="tglTransaksi"
              defaultValue={todayStr}
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Kolom Jenis Simpanan
          </label>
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
            <input
              type="number"
              name="nominal"
              defaultValue={5000}
              min={500}
              required
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Uraian Tambahan (Opsional)
            </label>
            <input
              type="text"
              name="catatan"
              placeholder="Misal: Bulan Desember"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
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
  )
}