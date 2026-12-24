'use server'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { cekStatusTenorPinjaman } from '@/lib/statusTenor'

const DEFAULT_RESORTS = [
  'Resort 1', 'Resort 2', 'Resort 3', 'Resort 4', 'Resort 5',
  'Resort 6', 'Resort 7', 'Resort 8', 'Resort 9', 'Resort 10',
]

// Natural sort angka di PostgreSQL: 01, 1, 2, 3, ..., 9, 10, 12, 23, 34
const ORDER_NO_ANGGOTA_SQL = Prisma.sql`
  CASE WHEN regexp_replace(a."noAnggota", '[^0-9]', '', 'g') = '' THEN 1 ELSE 0 END ASC,
  LENGTH(LTRIM(regexp_replace(a."noAnggota", '[^0-9]', '', 'g'), '0')) ASC,
  LTRIM(regexp_replace(a."noAnggota", '[^0-9]', '', 'g'), '0') ASC,
  a."noAnggota" ASC,
  LENGTH(LTRIM(regexp_replace(a."resort", '[^0-9]', '', 'g'), '0')) ASC,
  LTRIM(regexp_replace(a."resort", '[^0-9]', '', 'g'), '0') ASC,
  a."id" ASC
`

function compareNatural(a: string, b: string) {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

function urutkanSesuaiIds<T extends { id: string }>(rows: T[], ids: string[]): T[] {
  const map = new Map(rows.map((r) => [r.id, r]))
  const hasil: T[] = []
  for (const id of ids) {
    const item = map.get(id)
    if (item) hasil.push(item)
  }
  return hasil
}

function getBatasBulanWIB(bulanTahun: string) {
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(bulanTahun)
  const key = valid
    ? bulanTahun
    : new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
      }).format(new Date())

  const [tahun, bulan] = key.split('-').map(Number)
  const thnNext = bulan === 12 ? tahun + 1 : tahun
  const blnNext = bulan === 12 ? 1 : bulan + 1

  return {
    bulanKey: key,
    mulai: new Date(`${key}-01T00:00:00+07:00`),
    akhir: new Date(
      `${thnNext}-${String(blnNext).padStart(2, '0')}-01T00:00:00+07:00`
    ),
  }
}

// ======================================================
// 1. RINGKASAN AWAL UNTUK app/page.tsx (SUPER RINGAN ~1 KB)
// ======================================================
export async function getInitialDashboardData() {
  const [
    totalAnggotaAktifCount,
    aggSimpanan,
    groupedPinjamanAktif,
    jumlahPinjamanLunas,
    aggJasaMasuk,
    resortRows,
  ] = await Promise.all([
    prisma.anggota.count({ where: { statusAnggota: { not: 'Keluar' } } }),
    prisma.anggota.aggregate({
      where: { statusAnggota: { not: 'Keluar' } },
      _sum: {
        simpananPokok: true,
        simpananWajib: true,
        simpananSukarela: true,
      },
    }),
    prisma.pinjaman.groupBy({
      by: ['bungaPersen'],
      where: { status: 'Aktif' },
      _count: { id: true },
      _sum: { sisaPinjaman: true, jumlahPinjaman: true },
    }),
    prisma.pinjaman.count({ where: { status: 'Lunas' } }),
    prisma.pinjaman.aggregate({
      _sum: { jasaTerbayar: true },
    }),
    prisma.anggota.findMany({
      distinct: ['resort'],
      select: { resort: true },
    }),
  ])

  const totalSimpananPokok = Number(aggSimpanan._sum.simpananPokok ?? 0)
  const totalSimpananWajib = Number(aggSimpanan._sum.simpananWajib ?? 0)
  const totalSimpananSukarela = Number(aggSimpanan._sum.simpananSukarela ?? 0)

  let jumlahPinjamanAktif = 0
  let totalSisaPokokPiutangGlobal = 0
  let totalJasaBerjalanBulanIniGlobal = 0

  for (const g of groupedPinjamanAktif) {
    jumlahPinjamanAktif += g._count.id
    totalSisaPokokPiutangGlobal += Number(g._sum.sisaPinjaman ?? 0)
    totalJasaBerjalanBulanIniGlobal += Math.round(
      Number(g._sum.jumlahPinjaman ?? 0) * (Number(g.bungaPersen) / 100)
    )
  }

  const daftarResort = Array.from(
    new Set([
      ...DEFAULT_RESORTS,
      ...resortRows.map((r) => r.resort).filter((r): r is string => Boolean(r)),
    ])
  ).sort(compareNatural)

  return {
    summary: {
      totalAnggotaAktifCount,
      totalSimpananPokok,
      totalSimpananWajib,
      totalSimpananSukarela,
      totalSeluruhSimpanan:
        totalSimpananPokok + totalSimpananWajib + totalSimpananSukarela,
      jumlahPinjamanAktif,
      jumlahPinjamanLunas,
      totalSisaPokokPiutangGlobal,
      totalJasaBerjalanBulanIniGlobal,
      totalJasaSudahMasukGlobal: Number(aggJasaMasuk._sum.jasaTerbayar ?? 0),
    },
    daftarResort,
  }
}

export type DashboardSummary = Awaited<
  ReturnType<typeof getInitialDashboardData>
>['summary']

// ======================================================
// 2. TAB ANGGOTA: RINGKASAN PER RESORT & TABEL PAGINASI
// ======================================================
export async function getRingkasanResortServer() {
  const [groupAnggota, pinjamanSemua] = await Promise.all([
    prisma.anggota.groupBy({
      by: ['resort'],
      where: { statusAnggota: 'Aktif' },
      _count: { id: true },
      _sum: {
        simpananPokok: true,
        simpananWajib: true,
        simpananSukarela: true,
      },
    }),
    prisma.pinjaman.findMany({
      where: { anggota: { statusAnggota: 'Aktif' } },
      select: {
        status: true,
        sisaPinjaman: true,
        jumlahPinjaman: true,
        bungaPersen: true,
        tenorBulan: true,
        anggota: { select: { resort: true } },
      },
    }),
  ])

  const pinjMap = new Map<
    string,
    {
      totalPeminjam: number
      totalSisaPokok: number
      targetJasa: number
      tagihanJasaBln: number
    }
  >()

  for (const p of pinjamanSemua) {
    const r = p.anggota.resort || 'Tanpa Resort'
    if (!pinjMap.has(r)) {
      pinjMap.set(r, {
        totalPeminjam: 0,
        totalSisaPokok: 0,
        targetJasa: 0,
        tagihanJasaBln: 0,
      })
    }
    const item = pinjMap.get(r)!
    const jasaBln = Math.round(
      Number(p.jumlahPinjaman) * (Number(p.bungaPersen) / 100)
    )
    item.targetJasa += jasaBln * Number(p.tenorBulan)
    if (p.status === 'Aktif') {
      item.totalPeminjam += 1
      item.totalSisaPokok += Number(p.sisaPinjaman)
      item.tagihanJasaBln += jasaBln
    }
  }

  return groupAnggota
    .map((g) => {
      const rName = g.resort || 'Tanpa Resort'
      const pInfo = pinjMap.get(rName) ?? {
        totalPeminjam: 0,
        totalSisaPokok: 0,
        targetJasa: 0,
        tagihanJasaBln: 0,
      }
      return {
        resortName: rName,
        jumlahAnggota: g._count.id,
        totalSimpanan:
          Number(g._sum.simpananPokok ?? 0) +
          Number(g._sum.simpananWajib ?? 0) +
          Number(g._sum.simpananSukarela ?? 0),
        ...pInfo,
      }
    })
    .filter((r) => r.jumlahAnggota > 0)
    .sort((a, b) => compareNatural(a.resortName, b.resortName))
}

export async function getAnggotaPaginated({
  page = 1,
  perPage = 50,
  status = 'Aktif',
  resort = '',
  bulan = '',
  search = '',
  sort = 'noAnggota',
}: {
  page?: number
  perPage?: number
  status?: 'Aktif' | 'Keluar'
  resort?: string
  bulan?: string
  search?: string
  sort?: 'noAnggota' | 'terbaru'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    statusAnggota: status === 'Keluar' ? 'Keluar' : { not: 'Keluar' },
    ...(resort ? { resort } : {}),
    ...(kw
      ? {
          OR: [
            { namaLengkap: { contains: kw, mode: 'insensitive' } },
            { noAnggota: { contains: kw, mode: 'insensitive' } },
            { noKtp: { contains: kw, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null
  if (batasBulan) {
    where.tglBergabung = { gte: batasBulan.mulai, lt: batasBulan.akhir }
  }

  const anggotaSelect = {
    id: true,
    noAnggota: true,
    namaLengkap: true,
    noKtp: true,
    alamat: true,
    resort: true,
    statusAnggota: true,
    simpananPokok: true,
    simpananWajib: true,
    simpananSukarela: true,
    tglBergabung: true,
    pinjaman: {
      select: {
        status: true,
        sisaPinjaman: true,
        jasaTerbayar: true,
        jumlahPinjaman: true,
        bungaPersen: true,
      },
    },
  } satisfies Prisma.AnggotaSelect

  const fetchRows = async () => {
    if (sort === 'terbaru') {
      return prisma.anggota.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBergabung: 'desc' }, { noAnggota: 'desc' }],
        select: anggotaSelect,
      })
    }

    const conds: Prisma.Sql[] = [
      status === 'Keluar'
        ? Prisma.sql`a."statusAnggota" = 'Keluar'`
        : Prisma.sql`a."statusAnggota" <> 'Keluar'`,
    ]
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like} OR a."noKtp" ILIKE ${like})`
      )
    }
    if (batasBulan) {
      conds.push(
        Prisma.sql`a."tglBergabung" >= ${batasBulan.mulai} AND a."tglBergabung" < ${batasBulan.akhir}`
      )
    }

    const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT a."id"
      FROM "Anggota" a
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.anggota.findMany({
      where: { id: { in: ids } },
      select: anggotaSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total] = await Promise.all([
    fetchRows(),
    prisma.anggota.count({ where }),
  ])

  return {
    rows: rows.map((a) => ({
      ...a,
      tglBergabung: a.tglBergabung.toISOString(),
    })),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

// ======================================================
// 3. TAB PINJAMAN & ARSIP: FILTER TENOR + TARGET POKOK & JASA (PER BULAN / GLOBAL)
// ======================================================
export async function getPinjamanPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  bulan = '',
  bulanTarget = '',
  search = '',
  sort = 'terbaru',
  filterStatus = 'Aktif',
  filterTenor = 'SEMUA',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  bulanTarget?: string
  search?: string
  sort?: 'terbaru' | 'terlama' | 'noAnggota' | 'tenorMacet' | 'tenorHijau'
  filterStatus?: 'SEMUA' | 'Aktif' | 'Lunas'
  filterTenor?: 'SEMUA' | 'HIJAU' | 'KUNING' | 'MERAH'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const {
    bulanKey: bulanSekarangKey,
    mulai: mulaiBulanIni,
    akhir: akhirBulanIni,
  } = getBatasBulanWIB('')

  // Rentang bulan untuk realisasi & target bulanan (default bulan berjalan WIB)
  const {
    bulanKey: bulanTargetKey,
    mulai: mulaiTarget,
    akhir: akhirTarget,
  } = getBatasBulanWIB(bulanTarget)

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null

  // Perhitungan tanggal jatuh tempo & batas macet (+12 bln) sesuai lib/statusTenor.ts
  const TGL_JT_SQL = Prisma.sql`((p."tglPencairan" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date + make_interval(months => GREATEST(0, p."tenorBulan")))::date`
  const TGL_MERAH_SQL = Prisma.sql`((p."tglPencairan" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date + make_interval(months => GREATEST(0, p."tenorBulan") + 12))::date`
  const HARI_INI_SQL = Prisma.sql`(NOW() AT TIME ZONE 'Asia/Jakarta')::date`

  const baseConds: Prisma.Sql[] = []
  if (resort) baseConds.push(Prisma.sql`a."resort" = ${resort}`)
  if (kw) {
    const like = `%${kw}%`
    baseConds.push(
      Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like} OR a."resort" ILIKE ${like})`
    )
  }
  if (batasBulan) {
    baseConds.push(
      Prisma.sql`p."tglPencairan" >= ${batasBulan.mulai} AND p."tglPencairan" < ${batasBulan.akhir}`
    )
  }

  const conds: Prisma.Sql[] = [...baseConds]
  if (filterTenor !== 'SEMUA') {
    conds.push(Prisma.sql`p."status" = 'Aktif' AND p."sisaPinjaman" > 0`)
    if (filterTenor === 'HIJAU') {
      conds.push(Prisma.sql`${TGL_JT_SQL} >= ${HARI_INI_SQL}`)
    } else if (filterTenor === 'KUNING') {
      conds.push(
        Prisma.sql`${TGL_JT_SQL} < ${HARI_INI_SQL} AND ${TGL_MERAH_SQL} >= ${HARI_INI_SQL}`
      )
    } else if (filterTenor === 'MERAH') {
      conds.push(Prisma.sql`${TGL_MERAH_SQL} < ${HARI_INI_SQL}`)
    }
  } else if (filterStatus !== 'SEMUA') {
    conds.push(Prisma.sql`p."status" = ${filterStatus}`)
  }

  const whereSql =
    conds.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
      : Prisma.empty

  const aktifConds: Prisma.Sql[] = [
    Prisma.sql`p."status" = 'Aktif' AND p."sisaPinjaman" > 0`,
    ...baseConds,
  ]
  const whereAktifSql = Prisma.sql`WHERE ${Prisma.join(aktifConds, ' AND ')}`

  const orderBySql =
    sort === 'terbaru'
      ? Prisma.sql`p."tglPencairan" DESC, p."id" DESC`
      : sort === 'terlama'
      ? Prisma.sql`p."tglPencairan" ASC, p."id" ASC`
      : sort === 'tenorMacet'
      ? Prisma.sql`
          CASE
            WHEN p."status" = 'Lunas' OR p."sisaPinjaman" <= 0 THEN 4
            WHEN ${TGL_MERAH_SQL} < ${HARI_INI_SQL} THEN 1
            WHEN ${TGL_JT_SQL} < ${HARI_INI_SQL} THEN 2
            ELSE 3
          END ASC,
          ${TGL_JT_SQL} ASC,
          ${ORDER_NO_ANGGOTA_SQL}
        `
      : sort === 'tenorHijau'
      ? Prisma.sql`
          CASE
            WHEN p."status" = 'Lunas' OR p."sisaPinjaman" <= 0 THEN 4
            WHEN ${TGL_JT_SQL} >= ${HARI_INI_SQL} THEN 1
            WHEN ${TGL_MERAH_SQL} >= ${HARI_INI_SQL} THEN 2
            ELSE 3
          END ASC,
          ${TGL_JT_SQL} ASC,
          ${ORDER_NO_ANGGOTA_SQL}
        `
      : Prisma.sql`${ORDER_NO_ANGGOTA_SQL}, p."tglPencairan" DESC`

  const pinjamanSelect = {
    id: true,
    tglPencairan: true,
    jumlahPinjaman: true,
    tenorBulan: true,
    bungaPersen: true,
    sisaPinjaman: true,
    jasaTerbayar: true,
    status: true,
    anggota: {
      select: {
        noAnggota: true,
        namaLengkap: true,
        alamat: true,
        resort: true,
      },
    },
    riwayatAngsuran: {
      where: {
        sudahTtd: true,
        ttdPada: { gte: mulaiBulanIni, lt: akhirBulanIni },
      },
      select: { id: true },
      take: 1,
    },
  } satisfies Prisma.PinjamanSelect

  const [idRows, summaryRows, tenorCountRows] = await Promise.all([
    prisma.$queryRaw<Array<{ id: string }>>`
      SELECT p."id"
      FROM "Pinjaman" p
      JOIN "Anggota" a ON a."id" = p."anggotaId"
      ${whereSql}
      ORDER BY ${orderBySql}
      LIMIT ${safePerPage} OFFSET ${offset}
    `,
    prisma.$queryRaw<
      Array<{
        total: number
        aktifCount: number
        pokokAwal: number
        pokokTerbayarGlobal: number
        targetPokokBulanan: number
        pokokTerbayarBulanIni: number
        jasaBulanan: number
        jasaTerbayarBulanIni: number
        totalJasaEstimasi: number
        sisaPokok: number
        jasaTerbayar: number
      }>
    >`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE p."status" = 'Aktif')::int AS "aktifCount",
        COALESCE(SUM(p."jumlahPinjaman"), 0)::double precision AS "pokokAwal",
        COALESCE(SUM(GREATEST(0, p."jumlahPinjaman" - p."sisaPinjaman")), 0)::double precision AS "pokokTerbayarGlobal",
        COALESCE(SUM(ROUND((p."jumlahPinjaman"::numeric / GREATEST(1, p."tenorBulan")))), 0)::double precision AS "targetPokokBulanan",
        COALESCE(SUM(COALESCE(pb."pokokBulanIni", 0)), 0)::double precision AS "pokokTerbayarBulanIni",
        COALESCE(SUM(ROUND((p."jumlahPinjaman" * (p."bungaPersen" / 100.0))::numeric)), 0)::double precision AS "jasaBulanan",
        COALESCE(SUM(COALESCE(pb."jasaBulanIni", 0)), 0)::double precision AS "jasaTerbayarBulanIni",
        COALESCE(SUM(ROUND((p."jumlahPinjaman" * (p."bungaPersen" / 100.0))::numeric) * p."tenorBulan"), 0)::double precision AS "totalJasaEstimasi",
        COALESCE(SUM(p."sisaPinjaman"), 0)::double precision AS "sisaPokok",
        COALESCE(SUM(p."jasaTerbayar"), 0)::double precision AS "jasaTerbayar"
      FROM "Pinjaman" p
      JOIN "Anggota" a ON a."id" = p."anggotaId"
      LEFT JOIN (
        SELECT
          pa."pinjamanId",
          COALESCE(SUM(pa."bayarPokok"), 0)::double precision AS "pokokBulanIni",
          COALESCE(SUM(pa."bayarJasa"), 0)::double precision AS "jasaBulanIni"
        FROM "PembayaranAngsuran" pa
        WHERE pa."tglBayar" >= ${mulaiTarget} AND pa."tglBayar" < ${akhirTarget}
        GROUP BY pa."pinjamanId"
      ) pb ON pb."pinjamanId" = p."id"
      ${whereSql}
    `,
    filterStatus === 'Lunas'
      ? Promise.resolve([])
      : prisma.$queryRaw<
          Array<{
            aktif: number
            hijau: number
            kuning: number
            merah: number
            sisaHijau: number
            sisaKuning: number
            sisaMerah: number
          }>
        >`
          SELECT
            COUNT(*)::int AS aktif,
            COUNT(*) FILTER (WHERE ${TGL_JT_SQL} >= ${HARI_INI_SQL})::int AS hijau,
            COUNT(*) FILTER (WHERE ${TGL_JT_SQL} < ${HARI_INI_SQL} AND ${TGL_MERAH_SQL} >= ${HARI_INI_SQL})::int AS kuning,
            COUNT(*) FILTER (WHERE ${TGL_MERAH_SQL} < ${HARI_INI_SQL})::int AS merah,
            COALESCE(SUM(p."sisaPinjaman") FILTER (WHERE ${TGL_JT_SQL} >= ${HARI_INI_SQL}), 0)::double precision AS "sisaHijau",
            COALESCE(SUM(p."sisaPinjaman") FILTER (WHERE ${TGL_JT_SQL} < ${HARI_INI_SQL} AND ${TGL_MERAH_SQL} >= ${HARI_INI_SQL}), 0)::double precision AS "sisaKuning",
            COALESCE(SUM(p."sisaPinjaman") FILTER (WHERE ${TGL_MERAH_SQL} < ${HARI_INI_SQL}), 0)::double precision AS "sisaMerah"
          FROM "Pinjaman" p
          JOIN "Anggota" a ON a."id" = p."anggotaId"
          ${whereAktifSql}
        `,
  ])

  const ids = idRows.map((r) => r.id)
  const [fetched, bayarBulanIniGroup] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          prisma.pinjaman.findMany({
            where: { id: { in: ids } },
            select: pinjamanSelect,
          }),
          filterStatus === 'Lunas'
            ? Promise.resolve([])
            : prisma.pembayaranAngsuran.groupBy({
                by: ['pinjamanId'],
                where: {
                  pinjamanId: { in: ids },
                  tglBayar: { gte: mulaiTarget, lt: akhirTarget },
                },
                _sum: { bayarPokok: true, bayarJasa: true },
              }),
        ])

  const bayarBulanIniMap = new Map(
    bayarBulanIniGroup.map((g) => [
      g.pinjamanId,
      {
        pokok: Number(g._sum.bayarPokok ?? 0),
        jasa: Number(g._sum.bayarJasa ?? 0),
      },
    ])
  )

  const rows = urutkanSesuaiIds(fetched, ids)

  const s = summaryRows[0]
  const tc = tenorCountRows[0]

  return {
    bulanSekarangKey,
    bulanTargetKey,
    rows: rows.map((p) => {
      const blnIni = bayarBulanIniMap.get(p.id)
      return {
        id: p.id,
        tglPencairan: p.tglPencairan.toISOString(),
        jumlahPinjaman: p.jumlahPinjaman,
        tenorBulan: p.tenorBulan,
        bungaPersen: p.bungaPersen,
        sisaPinjaman: p.sisaPinjaman,
        jasaTerbayar: p.jasaTerbayar,
        pokokTerbayarGlobal: Math.max(0, p.jumlahPinjaman - p.sisaPinjaman),
        pokokBulanIni: blnIni?.pokok ?? 0,
        jasaBulanIni: blnIni?.jasa ?? 0,
        status: p.status,
        namaAnggota: p.anggota.namaLengkap,
        noAnggota: p.anggota.noAnggota,
        alamatAnggota: p.anggota.alamat,
        resortAnggota: p.anggota.resort,
        sudahDiperbaruiBulanIni: p.riwayatAngsuran.length > 0,
      }
    }),
    total: Number(s?.total ?? 0),
    totals: {
      pokokAwal: Number(s?.pokokAwal ?? 0),
      pokokTerbayarGlobal: Number(s?.pokokTerbayarGlobal ?? 0),
      targetPokokBulanan: Number(s?.targetPokokBulanan ?? 0),
      pokokTerbayarBulanIni: Number(s?.pokokTerbayarBulanIni ?? 0),
      totalJasaEstimasi: Number(s?.totalJasaEstimasi ?? 0),
      jasaBulanan: Number(s?.jasaBulanan ?? 0),
      jasaTerbayarBulanIni: Number(s?.jasaTerbayarBulanIni ?? 0),
      sisaPokok: Number(s?.sisaPokok ?? 0),
      jasaTerbayar: Number(s?.jasaTerbayar ?? 0),
      aktifCount: Number(s?.aktifCount ?? 0),
    },
    tenorCounts: {
      aktif: Number(tc?.aktif ?? 0),
      hijau: Number(tc?.hijau ?? 0),
      kuning: Number(tc?.kuning ?? 0),
      merah: Number(tc?.merah ?? 0),
      sisaHijau: Number(tc?.sisaHijau ?? 0),
      sisaKuning: Number(tc?.sisaKuning ?? 0),
      sisaMerah: Number(tc?.sisaMerah ?? 0),
    },
    page: safePage,
    perPage: safePerPage,
  }
}

export async function getRiwayatAngsuranPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  bulan = '',
  search = '',
  sort = 'terbaru',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  search?: string
  sort?: 'terbaru' | 'terlama' | 'noAnggota'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    pinjaman: {
      anggota: {
        ...(resort ? { resort } : {}),
        ...(kw
          ? {
              OR: [
                { namaLengkap: { contains: kw, mode: 'insensitive' } },
                { noAnggota: { contains: kw, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    },
  }

  const batasBulan =
    bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)
      ? getBatasBulanWIB(bulan)
      : null
  if (batasBulan) {
    where.tglBayar = { gte: batasBulan.mulai, lt: batasBulan.akhir }
  }

  const angsuranSelect = {
    id: true,
    tglBayar: true,
    bayarPokok: true,
    bayarJasa: true,
    sisaPokok: true,
    isDanaTalangan: true,
    talanganLunas: true,
    pinjaman: {
      select: {
        anggota: {
          select: { noAnggota: true, namaLengkap: true, resort: true },
        },
      },
    },
  } satisfies Prisma.PembayaranAngsuranSelect

  const fetchRows = async () => {
    if (sort !== 'noAnggota') {
      return prisma.pembayaranAngsuran.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBayar: sort === 'terlama' ? 'asc' : 'desc' }],
        select: angsuranSelect,
      })
    }

    const conds: Prisma.Sql[] = []
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
      )
    }
    if (batasBulan) {
      conds.push(
        Prisma.sql`pa."tglBayar" >= ${batasBulan.mulai} AND pa."tglBayar" < ${batasBulan.akhir}`
      )
    }

    const whereSql =
      conds.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
        : Prisma.empty

    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT pa."id"
      FROM "PembayaranAngsuran" pa
      JOIN "Pinjaman" p ON p."id" = pa."pinjamanId"
      JOIN "Anggota" a ON a."id" = p."anggotaId"
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}, pa."tglBayar" DESC
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.pembayaranAngsuran.findMany({
      where: { id: { in: ids } },
      select: angsuranSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total, aggTotal] = await Promise.all([
    fetchRows(),
    prisma.pembayaranAngsuran.count({ where }),
    prisma.pembayaranAngsuran.aggregate({
      where,
      _sum: { bayarPokok: true, bayarJasa: true },
    }),
  ])

  const totalPokokMasuk = Number(aggTotal._sum.bayarPokok ?? 0)
  const totalJasaMasuk = Number(aggTotal._sum.bayarJasa ?? 0)
  const totalAngsuranMasuk = totalPokokMasuk + totalJasaMasuk

  return {
    rows: rows.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: r.bayarPokok,
      bayarJasa: r.bayarJasa,
      sisaPokok: r.sisaPokok,
      isDanaTalangan: Boolean(r.isDanaTalangan),
      talanganLunas: Boolean(r.talanganLunas),
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaAnggota: r.pinjaman.anggota.namaLengkap,
      resortAnggota: r.pinjaman.anggota.resort,
    })),
    total,
    totals: {
      totalPokokMasuk,
      totalJasaMasuk,
      totalAngsuranMasuk,
    },
    page: safePage,
    perPage: safePerPage,
  }
}

export async function getKartuAngsuranDetail(pinjamanId: string) {
  const rows = await prisma.pembayaranAngsuran.findMany({
    where: { pinjamanId },
    orderBy: [{ tglBayar: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      tglBayar: true,
      bayarPokok: true,
      bayarJasa: true,
      sisaPokok: true,
      sudahTtd: true,
      ttdPada: true,
      isDanaTalangan: true,
      talanganLunas: true,
    },
  })

  return rows.map((r) => ({
    ...r,
    tglBayar: r.tglBayar.toISOString(),
    sudahTtd: Boolean(r.sudahTtd),
    ttdPada: r.ttdPada ? r.ttdPada.toISOString() : null,
    isDanaTalangan: Boolean(r.isDanaTalangan),
    talanganLunas: Boolean(r.talanganLunas),
  }))
}

export async function toggleTtdAngsuran(angsuranId: string, sudahTtd: boolean) {
  const updated = await prisma.pembayaranAngsuran.update({
    where: { id: angsuranId },
    data: {
      sudahTtd,
      ttdPada: sudahTtd ? new Date() : null,
    },
    select: { id: true, sudahTtd: true, ttdPada: true },
  })

  return {
    id: updated.id,
    sudahTtd: Boolean(updated.sudahTtd),
    ttdPada: updated.ttdPada ? updated.ttdPada.toISOString() : null,
  }
}

export async function toggleTalanganLunas(
  angsuranId: string,
  talanganLunas: boolean
) {
  const updated = await prisma.pembayaranAngsuran.update({
    where: { id: angsuranId },
    data: { talanganLunas },
    select: { id: true, talanganLunas: true },
  })
  return { id: updated.id, talanganLunas: Boolean(updated.talanganLunas) }
}

// ======================================================
// 4. DROPDOWN PENCARIAN RINGAN (URUT ANGKA 01, 1, 2, 3..10)
// ======================================================
export async function cariAnggotaDropdown(
  resort = '',
  search = '',
  hanyaAktif = true
) {
  const kw = search.trim()
  const limit = resort ? 150 : 80
  const conds: Prisma.Sql[] = []

  if (hanyaAktif) conds.push(Prisma.sql`a."statusAnggota" <> 'Keluar'`)
  if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
  if (kw) {
    const like = `%${kw}%`
    conds.push(
      Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
    )
  }

  const whereSql =
    conds.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
      : Prisma.empty

  const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a."id"
    FROM "Anggota" a
    ${whereSql}
    ORDER BY ${ORDER_NO_ANGGOTA_SQL}
    LIMIT ${limit}
  `
  const ids = idRows.map((r) => r.id)
  if (ids.length === 0) return []

  const fetched = await prisma.anggota.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      noAnggota: true,
      namaLengkap: true,
      resort: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
    },
  })

  return urutkanSesuaiIds(fetched, ids)
}

export async function cariPinjamanAktifDropdown(resort = '', search = '') {
  const kw = search.trim()
  const limit = resort ? 150 : 80
  const conds: Prisma.Sql[] = [Prisma.sql`p."status" = 'Aktif'`]

  if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
  if (kw) {
    const like = `%${kw}%`
    conds.push(
      Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
    )
  }

  const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`

  const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT p."id"
    FROM "Pinjaman" p
    JOIN "Anggota" a ON a."id" = p."anggotaId"
    ${whereSql}
    ORDER BY ${ORDER_NO_ANGGOTA_SQL}, p."tglPencairan" DESC
    LIMIT ${limit}
  `
  const ids = idRows.map((r) => r.id)
  if (ids.length === 0) return []

  const fetched = await prisma.pinjaman.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      jumlahPinjaman: true,
      tenorBulan: true,
      bungaPersen: true,
      sisaPinjaman: true,
      jasaTerbayar: true,
      anggota: {
        select: { noAnggota: true, namaLengkap: true, resort: true },
      },
    },
  })

  return urutkanSesuaiIds(fetched, ids).map((p) => ({
    id: p.id,
    jumlahPinjaman: p.jumlahPinjaman,
    tenorBulan: p.tenorBulan,
    bungaPersen: p.bungaPersen,
    sisaPinjaman: p.sisaPinjaman,
    jasaTerbayar: p.jasaTerbayar,
    noAnggota: p.anggota.noAnggota,
    namaAnggota: p.anggota.namaLengkap,
    resortAnggota: p.anggota.resort,
  }))
}

// ======================================================
// 5. BUKU SIMPANAN (1 ANGGOTA) & TABEL JASA 0,5%
// ======================================================
export async function getBukuTabunganSatuAnggota(
  anggotaId: string,
  bulan = '',
  sort: 'terlama' | 'terbaru' = 'terlama'
) {
  const anggota = await prisma.anggota.findUnique({
    where: { id: anggotaId },
    select: {
      id: true,
      noAnggota: true,
      namaLengkap: true,
      alamat: true,
      resort: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
      pinjaman: {
        where: { status: 'Aktif' },
        select: { sisaPinjaman: true },
      },
    },
  })
  if (!anggota) return null

  const whereMutasi: any = { anggotaId }
  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    whereMutasi.tgl = { gte: mulai, lt: akhir }
  }

  const [mutasi, urutan] = await Promise.all([
    prisma.bukuTabungan.findMany({
      where: whereMutasi,
      orderBy: { tgl: sort === 'terbaru' ? 'desc' : 'asc' },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
        saldo: true,
      },
    }),
    prisma.anggota.count({
      where: { noAnggota: { lte: anggota.noAnggota } },
    }),
  ])

  return {
    ...anggota,
    indexUrut: urutan,
    bukuTabungan: mutasi.map((m) => ({
      ...m,
      tgl: m.tgl.toISOString(),
    })),
  }
}

export async function getTabelJasa05Paginated({
  page = 1,
  perPage = 30,
  resort = '',
  bulan = '',
  search = '',
  sort = 'noAnggota',
}: {
  page?: number
  perPage?: number
  resort?: string
  bulan?: string
  search?: string
  sort?: 'noAnggota' | 'terbaru'
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 50)
  const offset = (safePage - 1) * safePerPage
  const kw = search.trim()

  const where: any = {
    statusAnggota: { not: 'Keluar' },
    ...(resort ? { resort } : {}),
    ...(kw
      ? {
          OR: [
            { namaLengkap: { contains: kw, mode: 'insensitive' } },
            { noAnggota: { contains: kw, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const mutasiWhere: any = {}
  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    mutasiWhere.tgl = { gte: mulai, lt: akhir }
  }

  const jasaSelect = {
    id: true,
    noAnggota: true,
    namaLengkap: true,
    alamat: true,
    resort: true,
    simpananPokok: true,
    simpananWajib: true,
    simpananSukarela: true,
    bukuTabungan: {
      where: mutasiWhere,
      orderBy: { tgl: 'asc' as const },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
      },
    },
  } satisfies Prisma.AnggotaSelect

  const fetchRows = async () => {
    if (sort === 'terbaru') {
      return prisma.anggota.findMany({
        where,
        skip: offset,
        take: safePerPage,
        orderBy: [{ tglBergabung: 'desc' }],
        select: jasaSelect,
      })
    }

    const conds: Prisma.Sql[] = [Prisma.sql`a."statusAnggota" <> 'Keluar'`]
    if (resort) conds.push(Prisma.sql`a."resort" = ${resort}`)
    if (kw) {
      const like = `%${kw}%`
      conds.push(
        Prisma.sql`(a."namaLengkap" ILIKE ${like} OR a."noAnggota" ILIKE ${like})`
      )
    }

    const whereSql = Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}`
    const idRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT a."id"
      FROM "Anggota" a
      ${whereSql}
      ORDER BY ${ORDER_NO_ANGGOTA_SQL}
      LIMIT ${safePerPage} OFFSET ${offset}
    `
    const ids = idRows.map((r) => r.id)
    if (ids.length === 0) return []

    const fetched = await prisma.anggota.findMany({
      where: { id: { in: ids } },
      select: jasaSelect,
    })
    return urutkanSesuaiIds(fetched, ids)
  }

  const [rows, total] = await Promise.all([
    fetchRows(),
    prisma.anggota.count({ where }),
  ])

  return {
    rows: rows.map((a) => ({
      ...a,
      bukuTabungan: a.bukuTabungan.map((m) => ({
        ...m,
        tgl: m.tgl.toISOString(),
      })),
    })),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

// ======================================================
// 6. KALENDER ARUS KAS (1 BULAN) & LAPORAN HARIAN (1 BULAN)
// ======================================================
export async function getKalenderArusKasBulan(bulanTahun: string, resort = '') {
  const { bulanKey, mulai, akhir } = getBatasBulanWIB(bulanTahun)
  const filterAnggota = resort ? { resort } : {}

  const [mutasiTabungan, pencairan, angsuran] = await Promise.all([
    prisma.bukuTabungan.findMany({
      where: { tgl: { gte: mulai, lt: akhir }, anggota: filterAnggota },
      select: {
        id: true,
        tgl: true,
        sandi: true,
        keterangan: true,
        debet: true,
        kredit: true,
        anggota: { select: { noAnggota: true, namaLengkap: true, resort: true } },
      },
    }),
    prisma.pinjaman.findMany({
      where: { tglPencairan: { gte: mulai, lt: akhir }, anggota: filterAnggota },
      select: {
        id: true,
        tglPencairan: true,
        jumlahPinjaman: true,
        tenorBulan: true,
        bungaPersen: true,
        anggota: { select: { noAnggota: true, namaLengkap: true, resort: true } },
      },
    }),
    prisma.pembayaranAngsuran.findMany({
      where: {
        tglBayar: { gte: mulai, lt: akhir },
        pinjaman: { anggota: filterAnggota },
      },
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        isDanaTalangan: true,
        pinjaman: {
          select: {
            anggota: {
              select: { noAnggota: true, namaLengkap: true, resort: true },
            },
          },
        },
      },
    }),
  ])

  return {
    bulanKey,
    mutasiTabungan: mutasiTabungan.map((m) => ({
      id: m.id,
      tgl: m.tgl.toISOString(),
      sandi: String(m.sandi ?? ''),
      keterangan: String(m.keterangan ?? ''),
      debet: Number(m.debet ?? 0),
      kredit: Number(m.kredit ?? 0),
      noAnggota: m.anggota.noAnggota,
      namaLengkap: m.anggota.namaLengkap,
      resort: m.anggota.resort,
    })),
    pencairan: pencairan.map((p) => ({
      id: p.id,
      tglPencairan: p.tglPencairan.toISOString(),
      jumlahPinjaman: Number(p.jumlahPinjaman ?? 0),
      tenorBulan: p.tenorBulan,
      bungaPersen: p.bungaPersen,
      noAnggota: p.anggota.noAnggota,
      namaLengkap: p.anggota.namaLengkap,
      resort: p.anggota.resort,
    })),
    angsuran: angsuran.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: Number(r.bayarPokok ?? 0),
      bayarJasa: Number(r.bayarJasa ?? 0),
      sisaPokok: Number(r.sisaPokok ?? 0),
      isDanaTalangan: Boolean(r.isDanaTalangan),
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaLengkap: r.pinjaman.anggota.namaLengkap,
      resort: r.pinjaman.anggota.resort,
    })),
  }
}

export async function getLaporanHarianBulan(bulanTahun: string, resort = '') {
  const { bulanKey, mulai, akhir } = getBatasBulanWIB(bulanTahun)
  const filterAnggota = resort ? { resort } : {}

  const [angsuran, pinjamanAktifLite] = await Promise.all([
    prisma.pembayaranAngsuran.findMany({
      where: {
        tglBayar: { gte: mulai, lt: akhir },
        pinjaman: { anggota: filterAnggota },
      },
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        isDanaTalangan: true,
        pinjaman: {
          select: {
            tglPencairan: true,
            tenorBulan: true,
            sisaPinjaman: true,
            status: true,
            anggota: {
              select: { noAnggota: true, namaLengkap: true, resort: true },
            },
          },
        },
      },
    }),
    prisma.pinjaman.findMany({
      where: { status: 'Aktif', anggota: filterAnggota },
      select: {
        tglPencairan: true,
        tenorBulan: true,
        sisaPinjaman: true,
        status: true,
        anggota: { select: { resort: true } },
      },
    }),
  ])

  const now = new Date()
  const ringkasanTenor = {
    hijau: { jumlah: 0, sisaPokok: 0 },
    kuning: { jumlah: 0, sisaPokok: 0 },
    merah: { jumlah: 0, sisaPokok: 0 },
  }
  const tenorPerResort: Record<
    string,
    { hijau: number; kuning: number; merah: number }
  > = {}

  for (const p of pinjamanAktifLite) {
    const st = cekStatusTenorPinjaman(p, now)
    const rName = p.anggota.resort || 'Tanpa Resort'
    if (!tenorPerResort[rName]) {
      tenorPerResort[rName] = { hijau: 0, kuning: 0, merah: 0 }
    }

    if (st.kode === 'HIJAU') {
      ringkasanTenor.hijau.jumlah += 1
      ringkasanTenor.hijau.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].hijau += 1
    } else if (st.kode === 'KUNING') {
      ringkasanTenor.kuning.jumlah += 1
      ringkasanTenor.kuning.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].kuning += 1
    } else if (st.kode === 'MERAH') {
      ringkasanTenor.merah.jumlah += 1
      ringkasanTenor.merah.sisaPokok += st.sisaPinjaman
      tenorPerResort[rName].merah += 1
    }
  }

  return {
    bulanKey,
    ringkasanTenor,
    tenorPerResort,
    angsuran: angsuran.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: Number(r.bayarPokok ?? 0),
      bayarJasa: Number(r.bayarJasa ?? 0),
      sisaPokok: Number(r.sisaPokok ?? 0),
      isDanaTalangan: Boolean(r.isDanaTalangan),
      tglPencairan: r.pinjaman.tglPencairan.toISOString(),
      tenorBulan: r.pinjaman.tenorBulan,
      sisaPinjaman: Number(r.pinjaman.sisaPinjaman ?? 0),
      statusPinjaman: r.pinjaman.status,
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaLengkap: r.pinjaman.anggota.namaLengkap,
      resort: r.pinjaman.anggota.resort,
    })),
  }
}

// ======================================================
// 7. BUKU TALANGAN JASA (KHUSUS PENA MERAH)
// ======================================================
export async function getBukuTalanganPaginated({
  page = 1,
  perPage = 50,
  resort = '',
  statusTalangan = 'BELUM',
  bulan = '',
  search = '',
}: {
  page?: number
  perPage?: number
  resort?: string
  statusTalangan?: 'SEMUA' | 'BELUM' | 'LUNAS'
  bulan?: string
  search?: string
}) {
  const safePage = Math.max(1, page)
  const safePerPage = Math.min(Math.max(10, perPage), 100)
  const kw = search.trim()

  const where: any = {
    isDanaTalangan: true,
    ...(statusTalangan === 'BELUM'
      ? { talanganLunas: false }
      : statusTalangan === 'LUNAS'
      ? { talanganLunas: true }
      : {}),
    pinjaman: {
      anggota: {
        ...(resort ? { resort } : {}),
        ...(kw
          ? {
              OR: [
                { namaLengkap: { contains: kw, mode: 'insensitive' } },
                { noAnggota: { contains: kw, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    },
  }

  if (bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    const { mulai, akhir } = getBatasBulanWIB(bulan)
    where.tglBayar = { gte: mulai, lt: akhir }
  }

  const filterGlobalResort = resort
    ? { pinjaman: { anggota: { resort } } }
    : {}

  const [rows, total, aggBelum, aggSudah] = await Promise.all([
    prisma.pembayaranAngsuran.findMany({
      where,
      skip: (safePage - 1) * safePerPage,
      take: safePerPage,
      orderBy: [{ talanganLunas: 'asc' }, { tglBayar: 'desc' }],
      select: {
        id: true,
        tglBayar: true,
        bayarPokok: true,
        bayarJasa: true,
        sisaPokok: true,
        talanganLunas: true,
        pinjaman: {
          select: {
            id: true,
            jumlahPinjaman: true,
            tenorBulan: true,
            bungaPersen: true,
            sisaPinjaman: true,
            jasaTerbayar: true,
            status: true,
            tglPencairan: true,
            anggota: {
              select: {
                noAnggota: true,
                namaLengkap: true,
                alamat: true,
                resort: true,
              },
            },
          },
        },
      },
    }),
    prisma.pembayaranAngsuran.count({ where }),
    prisma.pembayaranAngsuran.aggregate({
      where: { isDanaTalangan: true, talanganLunas: false, ...filterGlobalResort },
      _count: { id: true },
      _sum: { bayarJasa: true },
    }),
    prisma.pembayaranAngsuran.aggregate({
      where: { isDanaTalangan: true, talanganLunas: true, ...filterGlobalResort },
      _count: { id: true },
      _sum: { bayarJasa: true },
    }),
  ])

  return {
    rows: rows.map((r) => ({
      id: r.id,
      tglBayar: r.tglBayar.toISOString(),
      bayarPokok: r.bayarPokok,
      bayarJasa: r.bayarJasa,
      totalTalangan: r.bayarJasa,
      sisaPokok: r.sisaPokok,
      talanganLunas: Boolean(r.talanganLunas),
      pinjamanId: r.pinjaman.id,
      noAnggota: r.pinjaman.anggota.noAnggota,
      namaAnggota: r.pinjaman.anggota.namaLengkap,
      alamatAnggota: r.pinjaman.anggota.alamat,
      resortAnggota: r.pinjaman.anggota.resort,
      pinjaman: {
        id: r.pinjaman.id,
        tglPencairan: r.pinjaman.tglPencairan.toISOString(),
        jumlahPinjaman: r.pinjaman.jumlahPinjaman,
        tenorBulan: r.pinjaman.tenorBulan,
        bungaPersen: r.pinjaman.bungaPersen,
        sisaPinjaman: r.pinjaman.sisaPinjaman,
        jasaTerbayar: r.pinjaman.jasaTerbayar,
        status: r.pinjaman.status,
        namaAnggota: r.pinjaman.anggota.namaLengkap,
        noAnggota: r.pinjaman.anggota.noAnggota,
        alamatAnggota: r.pinjaman.anggota.alamat,
        resortAnggota: r.pinjaman.anggota.resort,
      },
    })),
    total,
    page: safePage,
    perPage: safePerPage,
    ringkasan: {
      jumlahBelum: aggBelum._count.id,
      totalBelum: Number(aggBelum._sum.bayarJasa ?? 0),
      jumlahSudah: aggSudah._count.id,
      totalSudah: Number(aggSudah._sum.bayarJasa ?? 0),
    },
  }
}

// ======================================================
// 8. EXPORT CSV ON-DEMAND (HANYA DIPANGGIL SAAT DIKLIK)
// ======================================================
export async function getExportSemuaAnggotaCSVData() {
  const rows = await prisma.anggota.findMany({
    select: {
      noAnggota: true,
      namaLengkap: true,
      noKtp: true,
      alamat: true,
      resort: true,
      statusAnggota: true,
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
      pinjaman: {
        select: { status: true, sisaPinjaman: true, jasaTerbayar: true },
      },
    },
  })

  return rows.sort((a, b) => compareNatural(a.noAnggota, b.noAnggota))
}