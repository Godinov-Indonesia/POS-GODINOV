'use client'

import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowDownToLine,
  Clock,
  Download,
  PackageCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Money, Num, formatQuantity } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { RestockExportModal } from '@/features/admin/inventory/components/RestockExportModal'
import {
  formatDaysCompact,
  formatUrgencyLabel,
  hasSeparatePackage,
  type ShoppingListMeta,
} from '@/features/admin/inventory/lib/restock-shopping-list'
import { useActiveOutlet } from '@/features/admin/outlets/hooks/useOutlets'
import {
  getRestockRecommendations,
  type RestockRecommendationItemView,
} from '@/lib/api/endpoints/restock-recommendations'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTimeId } from '@/lib/time'
import { cn } from '@/lib/utils/cn'

export type RestockRecommendationsPanelProps = {
  outletId: string
  onApplyToForm: (items: RestockRecommendationItemView[]) => void
  onCreatePO?: (rawMaterialIds: string[]) => void
}

export function RestockRecommendationsPanel({
  outletId,
  onApplyToForm,
  onCreatePO,
}: RestockRecommendationsPanelProps) {
  const activeOutlet = useActiveOutlet()
  const [excludedByKey, setExcludedByKey] = React.useState<Record<string, string[]>>({})
  const [exportOpen, setExportOpen] = React.useState(false)
  const [exportGeneratedAt, setExportGeneratedAt] = React.useState<string>('')
  const selectAllRef = React.useRef<HTMLInputElement>(null)

  const { data, isPending, error } = useQuery({
    queryKey: queryKeys.restockRecommendations(outletId, 'since_last_restock'),
    queryFn: () =>
      getRestockRecommendations(outletId, { mode: 'since_last_restock' }),
    enabled: Boolean(outletId),
    retry: false,
  })

  const items = React.useMemo(() => data?.items ?? [], [data?.items])
  const itemsKey = React.useMemo(
    () => `${outletId}:${items.map((it) => it.rawMaterialId).join(',')}`,
    [outletId, items],
  )
  const excludedIds = React.useMemo(
    () => excludedByKey[itemsKey] ?? [],
    [excludedByKey, itemsKey],
  )
  const excludedSet = React.useMemo(() => new Set(excludedIds), [excludedIds])
  const selectedItems = React.useMemo(
    () => items.filter((item) => !excludedSet.has(item.rawMaterialId)),
    [items, excludedSet],
  )

  const allSelected = items.length > 0 && selectedItems.length === items.length
  const someSelected = selectedItems.length > 0 && selectedItems.length < items.length

  React.useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected
    }
  }, [someSelected])

  const toggleItem = (id: string) => {
    setExcludedByKey((prev) => {
      const current = prev[itemsKey] ?? []
      const next = current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id]
      return { ...prev, [itemsKey]: next }
    })
  }

  const toggleAll = () => {
    setExcludedByKey((prev) => ({
      ...prev,
      [itemsKey]: allSelected ? items.map((it) => it.rawMaterialId) : [],
    }))
  }

  const excludedCount = data?.excludedBelowPackageCount ?? 0
  const criticalCount = data?.criticalCount ?? 0
  const soonCount = data?.soonCount ?? 0
  const priorityCount = criticalCount + soonCount

  const selectedTotalCostMinor = React.useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.estimatedTotalCostMinor, 0),
    [selectedItems],
  )
  const selectedTotalPackages = React.useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.recommendedPackages, 0),
    [selectedItems],
  )

  const scopeLabel = data?.scopeLabel || 'Mode Cerdas — Sejak Restock Terakhir'

  const handleOpenExport = () => {
    setExportGeneratedAt(new Date().toISOString())
    setExportOpen(true)
  }

  const exportMeta: ShoppingListMeta = React.useMemo(
    () => ({
      outletName: data?.outletName || activeOutlet?.name || 'Outlet',
      businessName: data?.businessName ?? null,
      outletAddress: activeOutlet?.address ?? null,
      scopeLabel,
      excludedBelowPackageCount: excludedCount,
      generatedAtIso: exportGeneratedAt || new Date().toISOString(),
    }),
    [data?.outletName, data?.businessName, activeOutlet?.name, activeOutlet?.address, scopeLabel, excludedCount, exportGeneratedAt],
  )

  return (
    <>
      <Card data-tour="restock-recommendations-panel">
        <CardHeader className="gap-3 border-b border-border pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent">
                <Sparkles className="size-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-pos-md">Rekomendasi Belanja Restock</CardTitle>
                  <Badge tone="info">Mode Cerdas</Badge>
                </div>
                <p className="mt-0.5 text-pos-xs text-fg-muted">
                  {scopeLabel} — dihitung dari penjualan, waste, dan retur sejak restock terakhir tiap bahan, dibulatkan ke kemasan utuh.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="neutral"
                size="sm"
                disabled={isPending || selectedItems.length === 0}
                onClick={handleOpenExport}
              >
                <Download className="size-4" aria-hidden="true" />
                Unduh / Cetak Daftar Belanja
              </Button>

              {onCreatePO && (
                <Button
                  variant="neutral"
                  size="sm"
                  disabled={isPending || selectedItems.length === 0}
                  onClick={() => onCreatePO(selectedItems.map((it) => it.rawMaterialId))}
                >
                  <ShoppingBag className="size-4" aria-hidden="true" />
                  Buat PO dari Pilihan
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                disabled={isPending || selectedItems.length === 0}
                onClick={() => onApplyToForm(selectedItems)}
              >
                <ArrowDownToLine className="size-4" aria-hidden="true" />
                Masukkan ke Form Restock
                {selectedItems.length > 0 && selectedItems.length < items.length
                  ? ` (${selectedItems.length})`
                  : ''}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 p-4">
          {isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : error ? (
            <Banner tone="info">
              Rekomendasi restock belum tersedia saat ini. Anda tetap dapat mengisi daftar pembelian di bawah secara manual.
            </Banner>
          ) : items.length === 0 ? (
            <div className="flex flex-col gap-1 rounded-lg border border-dashed border-border bg-bg-muted/40 p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 text-pos-sm font-medium text-fg">
                <PackageCheck className="size-4 text-success" aria-hidden="true" />
                Tidak ada rekomendasi restock kemasan penuh
              </div>
              <p className="text-pos-xs text-fg-muted">
                {excludedCount} bahan baku dengan pemakaian di bawah 1 kemasan sejak restock terakhir tidak dimasukkan.
              </p>
            </div>
          ) : (
            <>
              {/* 3-card KPI strip */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5">
                  <p className="text-pos-xs font-medium text-fg-muted">Perlu Dibeli</p>
                  <p className="mt-0.5 text-pos-lg font-semibold text-fg">
                    <Num>{items.length}</Num> bahan
                  </p>
                  <p className="text-pos-xs text-fg-subtle">
                    <Num>{selectedItems.length}</Num> dipilih · <Num>{selectedTotalPackages}</Num> kemasan
                  </p>
                </div>

                <div
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5',
                    criticalCount > 0
                      ? 'border-danger/30 bg-danger-subtle/30'
                      : soonCount > 0
                        ? 'border-warning-text/30 bg-warning-subtle/30'
                        : 'border-border bg-surface-muted/40',
                  )}
                >
                  <p className="text-pos-xs font-medium text-fg-muted">Prioritas Kritis / Segera</p>
                  <p
                    className={cn(
                      'mt-0.5 text-pos-lg font-semibold',
                      criticalCount > 0
                        ? 'text-danger'
                        : soonCount > 0
                          ? 'text-warning-text'
                          : 'text-fg',
                    )}
                  >
                    <Num>{priorityCount}</Num> bahan
                  </p>
                  <p className="text-pos-xs text-fg-subtle">
                    <Num>{criticalCount}</Num> kritis · <Num>{soonCount}</Num> segera
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5">
                  <p className="text-pos-xs font-medium text-fg-muted">Estimasi Total Belanja</p>
                  <div className="mt-0.5">
                    <Money minor={selectedTotalCostMinor} size="lg" />
                  </div>
                  <p className="text-pos-xs text-fg-subtle">
                    Dari <Num>{selectedItems.length}</Num> dari <Num>{items.length}</Num> bahan dipilih
                  </p>
                </div>
              </div>

              {/* Detail breakdown table */}
              <Table>
                <THead>
                  <TR>
                    <TH className="w-10 text-center">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        aria-label="Pilih semua bahan baku rekomendasi"
                        className="size-4 cursor-pointer rounded border-border accent-accent align-middle"
                      />
                    </TH>
                    <TH>Bahan Baku &amp; Status</TH>
                    <TH numeric>Rincian Terpakai</TH>
                    <TH numeric>Rekomendasi Beli</TH>
                    <TH numeric>Stok &amp; Ketahanan</TH>
                    <TH numeric>Est. Biaya</TH>
                  </TR>
                </THead>
                <TBody>
                  {items.map((item) => {
                    const checked = !excludedSet.has(item.rawMaterialId)
                    const separatePkg = hasSeparatePackage(item)
                    const urgencyText = formatUrgencyLabel(item)
                    const urgencyTone =
                      item.urgency === 'CRITICAL'
                        ? 'danger'
                        : item.urgency === 'SOON'
                          ? 'warning'
                          : 'neutral'
                    const urgencyIcon =
                      item.urgency === 'CRITICAL'
                        ? AlertTriangle
                        : item.urgency === 'SOON'
                          ? Clock
                          : undefined

                    return (
                      <TR
                        key={item.rawMaterialId}
                        className={cn(!checked && 'opacity-50')}
                      >
                        <TD className="w-10 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(item.rawMaterialId)}
                            aria-label={`Pilih ${item.name}`}
                            className="size-4 cursor-pointer rounded border-border accent-accent align-middle"
                          />
                        </TD>

                        {/* Bahan Baku & Status */}
                        <TD>
                          <div className="flex flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-fg">{item.name}</span>
                              <Badge tone={urgencyTone} icon={urgencyIcon}>
                                {urgencyText}
                              </Badge>
                            </div>
                            {item.sku ? (
                              <span className="font-mono text-pos-xs text-fg-subtle">
                                {item.sku}
                              </span>
                            ) : null}
                            <span className="text-pos-xs text-fg-muted">
                              {item.lastRestockAt
                                ? `Terakhir restock: ${formatDateTimeId(item.lastRestockAt)}`
                                : 'Belum pernah restock'}
                              {item.lastSupplierName ? ` · Supplier: ${item.lastSupplierName}` : ''}
                            </span>
                          </div>
                        </TD>

                        {/* Rincian Terpakai */}
                        <TD numeric>
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="font-medium text-fg">
                              <Num>{formatQuantity(item.deductedBaseUnits)}</Num>{' '}
                              <span className="text-fg-muted">{item.unit}</span>
                            </span>
                            <span className="text-pos-xs text-fg-subtle whitespace-nowrap">
                              Jual: <Num>{formatQuantity(item.soldBaseUnits)}</Num>
                              {item.wastedBaseUnits > 0 ? (
                                <span className="text-warning-text">
                                  {' · '}Waste: <Num>{formatQuantity(item.wastedBaseUnits)}</Num>
                                </span>
                              ) : null}
                              {item.returnedBaseUnits > 0 ? (
                                <span className="text-success-text">
                                  {' · '}Retur: −<Num>{formatQuantity(item.returnedBaseUnits)}</Num>
                                </span>
                              ) : null}
                            </span>
                          </div>
                        </TD>

                        {/* Rekomendasi Beli */}
                        <TD numeric>
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="font-semibold text-accent">
                              <Num>{item.recommendedPackages}</Num> {item.packageUnit}
                            </span>
                            {separatePkg ? (
                              <span className="text-pos-xs text-fg-subtle whitespace-nowrap">
                                Isi <Num>{formatQuantity(item.quantityPerPackage)}</Num>{' '}
                                {item.unit}/{item.packageUnit}
                              </span>
                            ) : null}
                            {item.remainderLooseUnits > 0 ? (
                              <span className="text-pos-xs text-fg-subtle whitespace-nowrap">
                                Sisa eceran +<Num>{formatQuantity(item.remainderLooseUnits)}</Num>{' '}
                                {item.unit}
                              </span>
                            ) : null}
                          </div>
                        </TD>

                        {/* Stok & Ketahanan */}
                        <TD numeric>
                          <div className="flex flex-col items-end gap-0.5">
                            {separatePkg &&
                            (item.currentPackageStock > 0 || item.currentLooseStock > 0) ? (
                              <span>
                                <Num>{formatQuantity(item.currentPackageStock)}</Num>{' '}
                                <span className="text-fg-muted">{item.packageUnit}</span>
                                {item.currentLooseStock > 0 ? (
                                  <>
                                    {' + '}
                                    <Num>{formatQuantity(item.currentLooseStock)}</Num>{' '}
                                    <span className="text-fg-muted">{item.unit}</span>
                                  </>
                                ) : null}
                              </span>
                            ) : (
                              <span>
                                <Num>{formatQuantity(item.currentStock)}</Num>{' '}
                                <span className="text-fg-muted">{item.unit}</span>
                              </span>
                            )}
                            {item.avgDailyUsage > 0 ? (
                              <span className="text-pos-xs text-fg-subtle whitespace-nowrap">
                                Rata-rata <Num>{formatQuantity(item.avgDailyUsage)}</Num>{' '}
                                {item.unit}/hr
                              </span>
                            ) : null}
                            {item.currentStock <= 0 ? (
                              <span className="text-pos-xs font-semibold text-danger">
                                Stok Habis
                              </span>
                            ) : item.estimatedDaysLeft != null ? (
                              <span
                                className={cn(
                                  'text-pos-xs font-medium whitespace-nowrap',
                                  item.urgency === 'CRITICAL'
                                    ? 'text-danger'
                                    : item.urgency === 'SOON'
                                      ? 'text-warning-text'
                                      : 'text-fg-muted',
                                )}
                              >
                                Habis ±<Num>{formatDaysCompact(item.estimatedDaysLeft)}</Num> hari
                              </span>
                            ) : null}
                          </div>
                        </TD>

                        {/* Est. Biaya */}
                        <TD numeric>
                          <div className="flex flex-col items-end gap-0.5">
                            <Money minor={item.estimatedTotalCostMinor} size="sm" />
                            <span className="text-pos-xs text-fg-subtle whitespace-nowrap">
                              <Money
                                minor={item.costPerPackageMinor}
                                size="sm"
                                tone="muted"
                                className="text-pos-xs font-normal"
                              />
                              /{item.packageUnit}
                            </span>
                          </div>
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-pos-xs text-fg-muted">
                <span>
                  {excludedCount} bahan baku dengan pemakaian di bawah 1 kemasan tidak dimasukkan.
                </span>
                <span className="flex items-center gap-1.5 font-medium text-fg">
                  Estimasi Total ({selectedItems.length} bahan):
                  <Money minor={selectedTotalCostMinor} size="md" />
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <RestockExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        meta={exportMeta}
        items={selectedItems}
      />
    </>
  )
}
