'use client'

import { AlertTriangle, ArrowRight, CheckCircle2, Layers } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { formatIdr } from '@/lib/money'
import type { ProductView, RawMaterialView } from '@/lib/types/domain'
import type { TransactionReportRow } from '@/lib/api/endpoints/reports'
import type { Category } from '@/lib/types/api'

// Color palettes conforming to Godinov Opsi 1 visual theme
const PAYMENT_COLORS: Record<string, string> = {
  CASH: '#059669', // Emerald
  TUNAI: '#059669',
  QRIS: '#004AC6', // Godinov Cobalt
  EDC: '#2563EB', // Electric Blue
  DEBIT: '#0284C7', // Cyan
  CREDIT: '#007B71', // Godinov Teal
  TRANSFER: '#D97706', // Amber
  LAINNYA: '#64748B', // Slate
}

const CATEGORY_COLORS = [
  '#004AC6', // Godinov Cobalt
  '#2563EB', // Electric Blue
  '#007B71', // Godinov Teal
  '#059669', // Emerald
  '#D97706', // Amber
  '#0284C7', // Cyan
]

const STOCK_STATUS_COLORS = {
  safe: '#007B71', // Godinov Teal
  warning: '#D97706', // Amber
  danger: '#DC2626', // Red
}

type PaymentSummary = {
  name: string
  key: string
  value: number
  totalAmountMinor: number
  color: string
}

type CategorySummary = {
  name: string
  value: number
  percent: number
  totalAmountMinor: number
  color: string
}

type StockHealthSummary = {
  name: string
  key: 'safe' | 'warning' | 'danger'
  value: number
  color: string
  description: string
}

type TooltipPayloadItem = {
  payload: {
    name: string
    value: number
    color?: string
    totalAmountMinor?: number
  }
  color?: string
}

function PaymentEmptyIllustration() {
  return (
    <svg width="176" height="130" viewBox="0 0 190 140" fill="none" aria-hidden="true">
      <ellipse cx="95" cy="122" rx="62" ry="8" fill="#F1F5F9" />
      <circle cx="95" cy="64" r="50" fill="#F7F9FB" stroke="#E2E8F0" strokeDasharray="3 5" />
      <rect x="56" y="36" width="58" height="68" rx="7" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
      <path d="M68 51h34M68 59h24M68 67h30" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M56 88l7 5 7-5 7 5 7-5 7 5 7-5 7 5 7-5v9a7 7 0 0 1-7 7H63a7 7 0 0 1-7-7v-9Z"
        fill="#FFFFFF"
        stroke="#94A3B8"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="103" y="69" width="49" height="33" rx="6" fill="#EFF6FF" stroke="#004AC6" strokeWidth="1.5" />
      <path d="M113 79h18M113 86h9" stroke="#60A5FA" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="142" cy="86" r="4" fill="#004AC6" />
      <circle cx="123" cy="30" r="4" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.2" />
      <circle cx="156" cy="51" r="2.5" fill="#004AC6" opacity="0.55" />
      <path d="M151 27l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="#BFDBFE" />
    </svg>
  )
}

function CustomDonutTooltip({
  active,
  payload,
  isCurrency = false,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
  isCurrency?: boolean
}) {
  if (active && payload && payload.length) {
    const data = payload[0].payload
    return (
      <div className="rounded-lg border border-border bg-surface-inverse px-3 py-2 text-fg-inverse shadow-xl">
        <div className="flex items-center gap-2">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: data.color || payload[0].color }}
          />
          <span className="text-pos-xs font-semibold">{data.name}</span>
        </div>
        <p className="mt-1 text-pos-xs text-fg-inverse/90">
          Jumlah: <span className="tnum font-mono font-semibold">{data.value}</span>
        </p>
        {isCurrency && data.totalAmountMinor !== undefined ? (
          <p className="text-pos-xs text-fg-inverse/90">
            Nominal:{' '}
            <span className="tnum font-mono font-semibold">
              {formatIdr(data.totalAmountMinor)}
            </span>
          </p>
        ) : null}
      </div>
    )
  }
  return null
}

const emptySubscribe = () => () => {}

export function DashboardCharts({
  transactions = [],
  rawMaterials = [],
  products = [],
  categories = [],
  isPending = false,
}: {
  transactions?: TransactionReportRow[]
  rawMaterials?: RawMaterialView[]
  products?: ProductView[]
  categories?: Category[]
  isPending?: boolean
}) {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )

  const completedTransactions = React.useMemo(
    () => transactions.filter((t) => t.status === 'COMPLETED'),
    [transactions],
  )

  // 1. Payment Methods Breakdown
  const paymentData: PaymentSummary[] = React.useMemo(() => {
    const map = new Map<string, { count: number; totalMinor: number }>()

    for (const t of completedTransactions) {
      const rawMethod = (t.payment_method || 'LAINNYA').toUpperCase().trim()
      const current = map.get(rawMethod) || { count: 0, totalMinor: 0 }
      current.count += 1
      current.totalMinor += t.total_amount_minor
      map.set(rawMethod, current)
    }

    return Array.from(map.entries()).map(([method, item], index) => {
      let displayName = method
      if (method === 'CASH') displayName = 'Tunai (Cash)'
      else if (method === 'QRIS') displayName = 'QRIS'
      else if (method === 'EDC') displayName = 'Kartu / EDC'
      else if (method === 'TRANSFER') displayName = 'Transfer Bank'

      const color =
        PAYMENT_COLORS[method] ||
        CATEGORY_COLORS[index % CATEGORY_COLORS.length]

      return {
        name: displayName,
        key: method,
        value: item.count,
        totalAmountMinor: item.totalMinor,
        color,
      }
    })
  }, [completedTransactions])

  // 2. Sales by Category
  const { categoryData, totalCategoryMinor } = React.useMemo(() => {
    const productCategoryMap = new Map<string, string>()
    const categoryNameMap = new Map<string, string>()

    for (const c of categories) {
      categoryNameMap.set(c.id, c.name)
    }
    for (const p of products) {
      if (p.category_id) {
        productCategoryMap.set(p.id, p.category_id)
      }
    }

    const catMap = new Map<string, { count: number; totalMinor: number }>()
    let totalCount = 0
    let totalMinor = 0

    for (const t of completedTransactions) {
      for (const item of t.items) {
        const catId = (item.product_id ? productCategoryMap.get(item.product_id) : null) || 'uncategorized'
        const catName =
          catId === 'uncategorized'
            ? 'Tanpa Kategori'
            : categoryNameMap.get(catId) || 'Lainnya'

        const current = catMap.get(catName) || { count: 0, totalMinor: 0 }
        const lineMinor = item.quantity * item.unit_price_minor
        current.count += item.quantity
        current.totalMinor += lineMinor
        totalCount += item.quantity
        totalMinor += lineMinor
        catMap.set(catName, current)
      }
    }

    const list: CategorySummary[] = Array.from(catMap.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 5)
      .map(([name, item], index) => ({
        name,
        value: item.count,
        percent: totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0,
        totalAmountMinor: item.totalMinor,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
      }))

    return { categoryData: list, totalCategoryMinor: totalMinor }
  }, [completedTransactions, products, categories])

  // 3. Stock Health Breakdown
  const { stockHealthData, safeCount, restockCount, safePercent } = React.useMemo(() => {
    let safe = 0
    let warning = 0
    let danger = 0

    for (const m of rawMaterials) {
      const stock = m.stock ?? 0
      if (stock <= 0) {
        danger += 1
      } else if (stock <= 10) {
        warning += 1
      } else {
        safe += 1
      }
    }

    const res: StockHealthSummary[] = []
    if (safe > 0 || rawMaterials.length === 0) {
      res.push({
        name: 'Stok Aman (> 10)',
        key: 'safe',
        value: safe,
        color: STOCK_STATUS_COLORS.safe,
        description: 'Persediaan cukup untuk operasional',
      })
    }
    if (warning > 0) {
      res.push({
        name: 'Stok Menipis (1-10)',
        key: 'warning',
        value: warning,
        color: STOCK_STATUS_COLORS.warning,
        description: 'Perlu restock dalam waktu dekat',
      })
    }
    if (danger > 0) {
      res.push({
        name: 'Habis / Minus (≤ 0)',
        key: 'danger',
        value: danger,
        color: STOCK_STATUS_COLORS.danger,
        description: 'Segera lakukan restock atau cek fisik',
      })
    }

    const total = rawMaterials.length
    const pct = total > 0 ? Math.round((safe / total) * 100) : 100

    return {
      stockHealthData: res,
      safeCount: safe,
      restockCount: warning + danger,
      safePercent: pct,
    }
  }, [rawMaterials])

  if (!mounted || isPending) {
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Chart 1: Metode Pembayaran */}
      <Card className="flex flex-col rounded-2xl">
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle className="text-pos-md">Metode Pembayaran</CardTitle>
            <p className="mt-0.5 text-pos-xs text-fg-muted">
              Distribusi transaksi selesai
            </p>
          </div>
          <span className="tnum shrink-0 whitespace-nowrap rounded-full bg-bg-muted px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-fg-muted">
            {completedTransactions.length} transaksi
          </span>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col items-center justify-center p-5 pt-2">
          {paymentData.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
              <PaymentEmptyIllustration />
              <p className="mt-3 text-pos-sm font-semibold text-fg">
                Belum ada transaksi pada periode ini
              </p>
              <p className="mt-1 max-w-[240px] text-pos-xs leading-relaxed text-fg-subtle">
                Data metode pembayaran akan muncul otomatis setelah transaksi pertama tercatat.
              </p>
              <Link
                href="/admin/unduh-app"
                className="mt-3.5 inline-flex items-center gap-1.5 text-pos-xs font-semibold text-brand-cobalt transition-colors hover:text-brand-cobalt-hover"
              >
                <span>Lihat panduan kasir</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentData}
                    cx="50%"
                    cy="45%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {paymentData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomDonutTooltip isCurrency={true} />} />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Chart 2: Penjualan per Kategori */}
      <Card className="flex flex-col rounded-2xl">
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle className="text-pos-md">Penjualan per Kategori</CardTitle>
            <p className="mt-0.5 text-pos-xs text-fg-muted">
              Porsi kuantitas produk terjual
            </p>
          </div>
          <span className="tnum shrink-0 whitespace-nowrap rounded-full bg-bg-muted px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-fg-muted">
            {completedTransactions.length} transaksi
          </span>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between p-5 pt-3">
          {categoryData.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl border border-border bg-bg-muted text-fg-subtle">
                <Layers className="size-6" aria-hidden="true" />
              </div>
              <p className="mt-3 text-pos-sm font-semibold text-fg">
                Belum ada produk terjual
              </p>
              <p className="mt-1 max-w-[230px] text-pos-xs leading-relaxed text-fg-subtle">
                Porsi penjualan per kategori akan tampil di sini setelah ada transaksi selesai.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-1 flex-col justify-center">
                <div className="space-y-4">
                  {categoryData.map((item) => (
                    <div key={item.name}>
                      <div className="flex items-center justify-between gap-3 text-pos-xs">
                        <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="tnum shrink-0 font-mono font-bold text-fg">
                          {item.percent}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg-muted">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-xl bg-bg px-3 py-2.5">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-cobalt"
                    aria-hidden="true"
                  />
                  <p className="text-[11px] leading-relaxed text-fg-muted">
                    <span className="font-semibold text-fg">{categoryData[0].name}</span> menyumbang{' '}
                    <span className="tnum font-mono font-semibold text-fg">
                      {categoryData[0].percent}%
                    </span>{' '}
                    dari total penjualan periode ini.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <span className="text-pos-xs text-fg-muted">Total penjualan kategori</span>
                <span className="tnum font-mono text-pos-xs font-bold text-fg">
                  {formatIdr(totalCategoryMinor)}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Chart 3: Status Bahan Baku */}
      <Card className="flex flex-col rounded-2xl">
        <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
          <div>
            <CardTitle className="text-pos-md">Status Bahan Baku</CardTitle>
            <p className="mt-0.5 text-pos-xs text-fg-muted">
              Kesehatan persediaan di outlet ini
            </p>
          </div>
          <span className="tnum shrink-0 whitespace-nowrap rounded-full bg-bg-muted px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-fg-muted">
            {rawMaterials.length} bahan
          </span>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col items-center justify-between p-5 pt-2">
          {rawMaterials.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center text-pos-sm text-fg-subtle">
              <span>Belum ada bahan baku di outlet ini</span>
            </div>
          ) : (
            <>
              <div className="relative h-44 w-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stockHealthData}
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={74}
                      paddingAngle={stockHealthData.length > 1 ? 3 : 0}
                      startAngle={90}
                      endAngle={-270}
                      dataKey="value"
                      stroke="none"
                    >
                      {stockHealthData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomDonutTooltip isCurrency={false} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="tnum font-mono text-2xl font-bold leading-none text-fg">
                    {safePercent}%
                  </span>
                  <span
                    className={`mt-1 text-pos-xs font-semibold ${
                      restockCount > 0 ? 'text-warning-text' : 'text-success-text'
                    }`}
                  >
                    {restockCount > 0 ? 'Perlu Cek' : 'Aman'}
                  </span>
                </div>
              </div>

              <div className="mt-3 grid w-full grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-border bg-bg px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                      Aman
                    </span>
                  </div>
                  <p className="tnum mt-1 font-mono text-pos-sm font-bold text-fg">
                    {safeCount} bahan
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-bg px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                      Perlu restock
                    </span>
                  </div>
                  <p className="tnum mt-1 font-mono text-pos-sm font-bold text-fg">
                    {restockCount} bahan
                  </p>
                </div>
              </div>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-fg-muted">
                {restockCount === 0 ? (
                  <>
                    <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                    <span>Semua bahan baku di atas ambang minimum.</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
                    <span>{restockCount} bahan baku menipis atau habis.</span>
                  </>
                )}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
