'use client'

import { DollarSign, Package, Receipt } from 'lucide-react'
import * as React from 'react'

import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Money, Num } from '@/components/ui/money'
import type { DashboardView } from '@/lib/api/endpoints/reports'
import type { RawMaterialView } from '@/lib/types/domain'

export function DashboardMetrics({
  dashboard,
  rawMaterials = [],
  isPending = false,
}: {
  dashboard?: DashboardView
  rawMaterials?: RawMaterialView[]
  negativeOpnameCount?: number
  isPending?: boolean
}) {
  const totalRevenue = dashboard?.totalRevenueMinor ?? 0
  const totalTx = dashboard?.totalTransactions ?? 0

  const totalInventoryValueMinor = React.useMemo(() => {
    return rawMaterials.reduce((sum, rm) => {
      const stock = rm.stock ?? 0
      if (stock <= 0) return sum
      return sum + Math.round(stock * rm.cost_per_unit_minor)
    }, 0)
  }, [rawMaterials])

  const lowStockCount = React.useMemo(() => {
    return rawMaterials.filter((rm) => (rm.stock ?? 0) <= 10).length
  }, [rawMaterials])

  const aovMinor = totalTx > 0 ? Math.round(totalRevenue / totalTx) : 0

  if (isPending) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-[132px] w-full rounded-2xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {/* 1. Total Penjualan */}
      <Card className="flex min-h-[132px] flex-col justify-between rounded-2xl p-5 transition-all hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <span className="text-pos-xs font-semibold uppercase tracking-wide text-fg-muted">
            Total Penjualan
          </span>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-brand-cobalt">
            <DollarSign className="size-4.5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3">
          <Money minor={totalRevenue} size="xl" className="tnum block leading-tight" />
          <p className="mt-1.5 text-pos-xs text-fg-subtle">Transaksi selesai</p>
        </div>
      </Card>

      {/* 2. Jumlah Transaksi */}
      <Card className="flex min-h-[132px] flex-col justify-between rounded-2xl p-5 transition-all hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <span className="text-pos-xs font-semibold uppercase tracking-wide text-fg-muted">
            Jumlah Transaksi
          </span>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-accent">
            <Receipt className="size-4.5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3">
          <Num className="tnum block text-pos-xl font-bold leading-tight text-fg">{totalTx}</Num>
          <p className="mt-1.5 text-pos-xs text-fg-subtle">
            Rata-rata: <Money minor={aovMinor} size="sm" />
          </p>
        </div>
      </Card>

      {/* 3. Nilai Stok Bahan */}
      <Card className="flex min-h-[132px] flex-col justify-between rounded-2xl p-5 transition-all hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <span className="text-pos-xs font-semibold uppercase tracking-wide text-fg-muted">
            Nilai Stok Bahan
          </span>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-brand-teal">
            <Package className="size-4.5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3">
          <Money minor={totalInventoryValueMinor} size="xl" className="tnum block leading-tight" />
          <p className="mt-1.5 text-pos-xs text-fg-subtle">
            {rawMaterials.length} bahan baku aktif
            {lowStockCount > 0 ? ` • ${lowStockCount} perlu restock` : ''}
          </p>
        </div>
      </Card>
    </div>
  )
}
