'use client'

import { Store } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { buttonVariants } from '@/components/ui/button'
import { Banner, EmptyState } from '@/components/ui/feedback'
import { toastApiError } from '@/components/ui/toaster'
import { DashboardCashierDiscrepancy } from '@/features/admin/dashboard/components/DashboardCashierDiscrepancy'
import { DashboardCharts } from '@/features/admin/dashboard/components/DashboardCharts'
import { DashboardCriticalItems } from '@/features/admin/dashboard/components/DashboardCriticalItems'
import { DashboardMetrics } from '@/features/admin/dashboard/components/DashboardMetrics'
import { DashboardQuickStart } from '@/features/admin/dashboard/components/DashboardQuickStart'
import { DashboardTopProducts } from '@/features/admin/dashboard/components/DashboardTopProducts'
import { useCategories } from '@/features/admin/categories/hooks/useCategories'
import { useOpnameLogs, useWasteLogs } from '@/features/admin/inventory/hooks/useInventoryOps'
import { useRawMaterials } from '@/features/admin/inventory/hooks/useRawMaterials'
import { useActiveOutlet, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { useProducts } from '@/features/admin/products/hooks/useProducts'
import { DateRangePicker } from '@/features/admin/reports/components/DateRangePicker'
import {
  useDashboard,
  useDateRange,
  useReportPlanPolicy,
  useShiftReconciliation,
  useTransactionReport,
} from '@/features/admin/reports/hooks/useReports'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { isRangeWithinLimit } from '@/lib/time'

/** D-03 Dashboard — docs/06 §3.8. */
export function DashboardScreen() {
  const { data: outlets, isPending } = useOutlets()
  const activeOutlet = useActiveOutlet()

  if (!isPending && !outlets?.length) {
    return (
      <EmptyState
        icon={Store}
        title="Belum ada outlet"
        description="Outlet adalah wadah bagi seluruh kategori, produk, bahan baku, dan staff. Buat satu outlet untuk mulai memakai dashboard."
        action={
          <Link href="/admin/outlets/new" className={buttonVariants({ variant: 'primary' })}>
            Tambah Outlet
          </Link>
        }
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description={
          activeOutlet
            ? `Ringkasan performa dan kesehatan inventori di outlet ${activeOutlet.name}.`
            : 'Ringkasan performa dan inventori bisnis Anda.'
        }
      />

      <OutletGuard>{(outletId) => <DashboardContent outletId={outletId} />}</OutletGuard>
    </div>
  )
}

function DashboardContent({ outletId }: { outletId: string }) {
  const [range, setRange] = useDateRange(7)
  const activeOutlet = useActiveOutlet()
  const { maxHistoryDays } = useReportPlanPolicy()

  // 1. Core Dashboard Stats
  const {
    data: dashboard,
    isPending: isDashboardPending,
    error: dashboardError,
  } = useDashboard(outletId, range, maxHistoryDays)

  // 2. Transactions Report (Payment distribution & categories)
  const {
    data: transactions,
    isPending: isTxPending,
  } = useTransactionReport(outletId, range, maxHistoryDays)

  // 3. Shift Reconciliations (Cashier minus detection)
  const {
    data: shiftReconciliations,
    isPending: isShiftPending,
  } = useShiftReconciliation(outletId, range, maxHistoryDays)

  // 4. Raw Materials (Stock inventory health & asset value)
  const {
    data: rawMaterials,
    isPending: isRMPending,
  } = useRawMaterials(outletId)

  // 5. Products & Categories (For category sales breakdown)
  const { data: products } = useProducts(outletId)
  const { data: categories } = useCategories(outletId)

  // 6. Opname & Waste Logs (For minus opname & waste discrepancy)
  const {
    data: opnameLogs,
    isPending: isOpnamePending,
  } = useOpnameLogs(outletId)
  const {
    data: wasteLogs,
    isPending: isWastePending,
  } = useWasteLogs(outletId)

  React.useEffect(() => {
    if (dashboardError) toastApiError(dashboardError, 'Gagal memuat dashboard')
  }, [dashboardError])

  const rangeValid = isRangeWithinLimit(range, maxHistoryDays)
  const showQuickStart = !isDashboardPending && dashboard?.totalTransactions === 0

  // Negative Opnames Count for Metrics Badge
  const negativeOpnameCount = React.useMemo(() => {
    return (opnameLogs ?? []).filter((l) => l.difference < 0).length
  }, [opnameLogs])

  return (
    <div className="flex flex-col gap-5">
      {showQuickStart ? <DashboardQuickStart key={outletId} outletId={outletId} /> : null}

      {/* ── 1. KPI Metrics Grid ────────────────────────────────────────── */}
      <div data-tour="dashboard-metrics">
        <DashboardMetrics
          dashboard={dashboard}
          rawMaterials={rawMaterials}
          negativeOpnameCount={negativeOpnameCount}
          isPending={isDashboardPending || isRMPending}
        />
      </div>

      {/* ── 2. Analisis & Visualisasi ─────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-pos-md font-semibold text-fg">Analisis & Visualisasi</h2>
            <p className="text-pos-xs text-fg-muted">
              Grafik metode pembayaran, penjualan per kategori, dan kesehatan stok
            </p>
          </div>
          <div data-tour="dashboard-date-range" className="shrink-0">
            <DateRangePicker
              value={range}
              onChange={setRange}
              maxDays={maxHistoryDays}
              inlinePresets
            />
          </div>
        </div>


        {!rangeValid ? (
          <Banner tone="warning">
            Persempit rentang tanggal untuk memuat data dashboard (maksimal {maxHistoryDays ?? 30} hari pada paket Gratis).
          </Banner>
        ) : (
          <div data-tour="dashboard-charts">
            <DashboardCharts
              transactions={transactions}
              rawMaterials={rawMaterials}
              products={products}
              categories={categories}
              isPending={isTxPending || isRMPending}
            />
          </div>
        )}
      </div>

          {/* ── 3. Top Products & Cashier Minus Detection ───────────────────── */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div data-tour="dashboard-top-products">
              <DashboardTopProducts
                products={dashboard?.topProducts ?? []}
                isPending={isDashboardPending}
              />
            </div>

            <div data-tour="dashboard-cashier-discrepancy">
              <DashboardCashierDiscrepancy
                shifts={shiftReconciliations ?? []}
                isPending={isShiftPending}
              />
            </div>
          </div>

          {/* ── 4. Critical Items & Negative Discrepancies ─────────────────── */}
          <div data-tour="dashboard-critical-items">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-pos-md font-semibold text-fg">Pemeriksaan Inventori & Selisih</h2>
              <span className="text-pos-xs text-fg-subtle">
                Berdasarkan data stok, opname, dan waste {activeOutlet?.name ?? ''}
              </span>
            </div>
            <DashboardCriticalItems
              opnameLogs={opnameLogs}
              rawMaterials={rawMaterials}
              wasteLogs={wasteLogs}
              isPending={isOpnamePending || isRMPending || isWastePending}
            />
          </div>
    </div>
  )
}
