'use client'

import React from 'react'
import { CheckCircle2, AlertCircle, X, Receipt } from 'lucide-react'

export type KuitansiData = {
  noKuitansi: string
  tanggal: string
  namaAnggota: string
  noAnggota: string
  jenisTransaksi: string
  nominal: number
  keterangan: string
}

export function compareNoAnggota(a: string, b: string) {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

export function keTanggalKeyWIB(tgl: Date | string): string {
  const d = new Date(tgl)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

export function getBulanSekarangWIB(): string {
  return keTanggalKeyWIB(new Date()).slice(0, 7)
}

export function formatRingkas(nominal: number): string {
  const abs = Math.abs(nominal)
  if (abs >= 1_000_000_000) {
    return `${(abs / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`
  }
  if (abs >= 1_000_000) {
    return `${(abs / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  }
  if (abs >= 1_000) {
    return `${Math.round(abs / 1_000).toLocaleString('id-ID')} rb`
  }
  return abs.toLocaleString('id-ID')
}

export function parseRincianSimpanan(row: any) {
  const match = row.keterangan?.match(/\(Pokok:(\d+)\|Wajib:(\d+)\|Sukarela:(\d+)\|Lain:(\d+)\)/)
  const cleanUraian =
    row.keterangan?.replace(/\s*\(Pokok:\d+\|Wajib:\d+\|Sukarela:\d+\|Lain:\d+\)/, '') ||
    row.keterangan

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

export function ToastNotification({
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

export function PaginationBar({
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

export function ModalKuitansi({
  kuitansi,
  onClose,
}: {
  kuitansi: KuitansiData | null
  onClose: () => void
}) {
  if (!kuitansi) return null
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-slate-300 print:shadow-none print:border-2 print:border-slate-900">
        <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200 print:hidden">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-emerald-700" /> Cetak Kuitansi Resmi
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="bg-emerald-700 text-white px-4 py-1.5 rounded-lg text-xs font-semibold"
            >
              Print / PDF
            </button>
            <button
              onClick={onClose}
              className="bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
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
              <p className="font-bold">NO BUKTI: {kuitansi.noKuitansi}</p>
              <p>Tgl: {kuitansi.tanggal}</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <p><strong>Nama Anggota:</strong> {kuitansi.namaAnggota} ({kuitansi.noAnggota})</p>
            <p><strong>Jenis Transaksi:</strong> {kuitansi.jenisTransaksi}</p>
            <p><strong>Uraian:</strong> {kuitansi.keterangan}</p>
          </div>
          <div className="bg-slate-100 border border-slate-800 p-3 flex justify-between items-center font-bold">
            <span>NOMINAL DIBAYAR:</span>
            <span className="text-base text-emerald-800">
              Rp {kuitansi.nominal.toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}