import { Suspense } from 'react'
import { connection } from 'next/server'
import { getInitialDashboardData } from './actions-query'
import DashboardClient from './DashboardClient'

async function DashboardLoader() {
  await connection()
  const { summary, daftarResort } = await getInitialDashboardData()

  return (
    <DashboardClient
      initialSummary={summary}
      initialResorts={daftarResort}
    />
  )
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-slate-500">
          Memuat Dashboard Koperasi Mulya Budi Mandiri...
        </div>
      }
    >
      <DashboardLoader />
    </Suspense>
  )
}