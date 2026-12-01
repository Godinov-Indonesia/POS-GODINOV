'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownToLine, PackageCheck, Printer, Sparkles } from 'lucide-react'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Select } from '@/components/ui/input'
import { Money, Num, formatQuantity } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { useActiveOutlet } from '@/features/admin/outlets/hooks/useOutlets'
import { useShiftReconciliation } from '@/features/admin/reports/hooks/useReports'
import {
  getRestockRecommendations,
  type RestockRecommendationItemView,
} from '@/lib/api/endpoints/restock-recommendations'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTimeId, lastNDays } from '@/lib/time'

export type RestockRecommendationsPanelProps = {
  outletId: string
  onApplyToForm: (items: RestockRecommendationItemView[]) => void
}

export function RestockRecommendationsPanel({
  outletId,
  onApplyToForm,
}: RestockRecommendationsPanelProps) {
  const activeOutlet = useActiveOutlet()
  const [selectedShiftId, setSelectedShiftId] = React.useState<string>('')
  const recentRange = React.useMemo(() => lastNDays(30), [])

  const { data: recentShifts } = useShiftReconciliation(outletId, recentRange, 30)
  const closedShifts = React.useMemo(
    () =>
      (recentShifts ?? [])
        .filter((s) => s.status === 'CLOSED')
        .sort((a, b) => {
          const tA = new Date(a.closedAt ?? a.openedAt).getTime()
          const tB = new Date(b.closedAt ?? b.openedAt).getTime()
          return tB - tA
        }),
    [recentShifts],
  )

  const { data, isPending, error } = useQuery({
    queryKey: queryKeys.restockRecommendations(outletId, selectedShiftId),
    queryFn: () =>
      getRestockRecommendations(outletId, {
        shiftId: selectedShiftId || null,
      }),
    enabled: Boolean(outletId),
    retry: false,
  })

  const items = data?.items ?? []
  const excludedCount = data?.excludedBelowPackageCount ?? 0

  const selectedShiftObj = React.useMemo(() => {
    const id = selectedShiftId || data?.shiftId
    if (!id) return null
    return closedShifts.find((s) => s.shiftId === id) ?? null
  }, [closedShifts, selectedShiftId, data])

  const shiftScopeLabel = React.useMemo(() => {
    if (data?.scopeLabel) {
      return data.scopeLabel
    }
    if (selectedShiftObj) {
      return `${selectedShiftObj.staffName || 'Kasir'} (${formatDateTimeId(selectedShiftObj.openedAt)} - ${selectedShiftObj.closedAt ? formatDateTimeId(selectedShiftObj.closedAt) : 'Selesai'})`
    }
    if (data?.shiftStaffName || data?.shiftClosedAt || data?.shiftOpenedAt) {
      const openText = data.shiftOpenedAt ? formatDateTimeId(data.shiftOpenedAt) : ''
      const closeText = data.shiftClosedAt ? formatDateTimeId(data.shiftClosedAt) : ''
      return `${data.shiftStaffName || 'Kasir'}${openText ? ` (${openText}${closeText ? ` - ${closeText}` : ''})` : ''}`
    }
    return 'Shift Terakhir Ditutup (Otomatis)'
  }, [selectedShiftObj, data])

  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      {/* Scoped print CSS agar AdminShell (header/sidebar/overflow-hidden) tidak memotong cetakan A4 */}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 14mm; }
          header, aside, nav, [data-tour="cs-widget"] { display: none !important; }
          html, body, main, .overflow-hidden, .overflow-y-auto {
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* ── Tampilan Layar Admin ───────────────────────────────────────────── */}
      <Card data-tour="restock-recommendations-panel" className="print:hidden">
        <CardHeader className="gap-3 border-b border-border pb-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent">
                <Sparkles className="size-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-pos-md">Rekomendasi Belanja Restock</CardTitle>
                  {items.length > 0 ? <Badge tone="info">{items.length} bahan</Badge> : null}
                </div>
                <p className="text-pos-xs text-fg-muted mt-0.5">
                  Dihitung dari pemakaian resep penjualan pada shift tertutup, dibulatkan ke kemasan utuh.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-full sm:w-64">
                <Select
                  aria-label="Pilih shift referensi rekomendasi restock"
                  value={selectedShiftId}
                  onChange={(e) => setSelectedShiftId(e.target.value)}
                  className="h-10 text-pos-xs"
                >
                  <option value="">Shift Terakhir Ditutup (Otomatis)</option>
                  {closedShifts.map((s) => (
                    <option key={s.shiftId} value={s.shiftId}>
                      {s.staffName || 'Kasir'} — {formatDateTimeId(s.closedAt ?? s.openedAt)}
                    </option>
                  ))}
                </Select>
              </div>

              <Button
                variant="neutral"
                size="sm"
                disabled={isPending || items.length === 0}
                onClick={handlePrint}
              >
                <Printer className="size-4" aria-hidden="true" />
                Cetak / Simpan PDF
              </Button>

              <Button
                variant="primary"
                size="sm"
                disabled={isPending || items.length === 0}
                onClick={() => onApplyToForm(items)}
              >
                <ArrowDownToLine className="size-4" aria-hidden="true" />
                Masukkan ke Form Restock
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 flex flex-col gap-3">
          {isPending ? (
            <Skeleton className="h-28 w-full" />
          ) : error ? (
            <Banner tone="info">
              Rekomendasi restock belum tersedia untuk shift ini. Anda tetap dapat mengisi daftar pembelian di bawah secara manual.
            </Banner>
          ) : items.length === 0 ? (
            <div className="flex flex-col gap-1 rounded-lg border border-dashed border-border bg-bg-muted/40 p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 text-pos-sm font-medium text-fg">
                <PackageCheck className="size-4 text-success" aria-hidden="true" />
                Tidak ada rekomendasi restock kemasan penuh
              </div>
              <p className="text-pos-xs text-fg-muted">
                {excludedCount} bahan baku dengan pemakaian di bawah 1 kemasan tidak dimasukkan.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>Bahan Baku</TH>
                    <TH numeric>Terpakai di Shift</TH>
                    <TH numeric>Rekomendasi Beli</TH>
                    <TH numeric>Stok Saat Ini</TH>
                    <TH numeric>Est. Biaya</TH>
                  </TR>
                </THead>
                <TBody>
                  {items.map((item) => {
                    const hasSeparatePkg =
                      item.packageUnit !== item.unit || item.quantityPerPackage !== 1
                    return (
                      <TR key={item.rawMaterialId}>
                        <TD>
                          <div className="flex flex-col">
                            <span className="font-medium text-fg">{item.name}</span>
                            {item.sku ? (
                              <span className="font-mono text-pos-xs text-fg-subtle">{item.sku}</span>
                            ) : null}
                          </div>
                        </TD>
                        <TD numeric>
                          <div className="flex flex-col items-end">
                            <span>
                              <Num>{formatQuantity(item.deductedBaseUnits)}</Num>{' '}
                              <span className="text-fg-muted">{item.unit}</span>
                            </span>
                            {hasSeparatePkg ? (
                              <span className="text-pos-xs text-fg-subtle">
                                ({item.recommendedPackages} {item.packageUnit}
                                {item.remainderLooseUnits > 0
                                  ? ` + ${formatQuantity(item.remainderLooseUnits)} ${item.unit}`
                                  : ''}
                                )
                              </span>
                            ) : item.remainderLooseUnits > 0 ? (
                              <span className="text-pos-xs text-fg-subtle">
                                (sisa {formatQuantity(item.remainderLooseUnits)} {item.unit})
                              </span>
                            ) : null}
                          </div>
                        </TD>
                        <TD numeric>
                          <div className="flex flex-col items-end">
                            <span className="font-semibold text-accent">
                              <Num>{item.recommendedPackages}</Num> {item.packageUnit}
                            </span>
                            {hasSeparatePkg ? (
                              <span className="text-pos-xs text-fg-subtle">
                                Isi <Num>{formatQuantity(item.quantityPerPackage)}</Num>{' '}
                                {item.unit}/{item.packageUnit}
                              </span>
                            ) : null}
                          </div>
                        </TD>
                        <TD numeric>
                          {hasSeparatePkg &&
                          (item.currentPackageStock > 0 || item.currentLooseStock > 0) ? (
                            <div className="flex flex-col items-end">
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
                              <span className="text-pos-xs text-fg-subtle">
                                (<Num>{formatQuantity(item.currentStock)}</Num> {item.unit})
                              </span>
                            </div>
                          ) : (
                            <>
                              <Num>{formatQuantity(item.currentStock)}</Num>{' '}
                              <span className="text-fg-muted">{item.unit}</span>
                            </>
                          )}
                        </TD>
                        <TD numeric>
                          <Money minor={item.estimatedTotalCostMinor} size="sm" />
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>

              <div className="flex flex-wrap items-center justify-between gap-2 text-pos-xs text-fg-muted pt-1">
                <span>
                  {excludedCount} bahan baku dengan pemakaian di bawah 1 kemasan tidak dimasukkan.
                </span>
                <span className="flex items-center gap-1.5 font-medium text-fg">
                  Estimasi Total Belanja:
                  <Money minor={data?.totalEstimatedCostMinor ?? 0} size="md" />
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Lembar Cetak A4 Khusus Print / PDF ────────────────────────────── */}
      <div className="hidden print:block bg-white text-black p-2">
        <div className="border-b-2 border-slate-800 pb-3 mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-600 font-semibold">
              {data?.outletName || activeOutlet?.name || 'Outlet'}
            </p>
            <h1 className="text-xl font-bold text-slate-950">Daftar Belanja Restock</h1>
            {activeOutlet?.address ? (
              <p className="text-xs text-slate-600 mt-0.5">{activeOutlet.address}</p>
            ) : null}
          </div>
          <div className="text-right text-xs text-slate-700">
            <p>
              <strong>Acuan Shift:</strong> {shiftScopeLabel}
            </p>
            <p className="mt-0.5">
              <strong>Dicetak:</strong> {formatDateTimeId(new Date().toISOString())}
            </p>
          </div>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="border border-slate-300 px-2 py-2 text-center w-10">Beli</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Bahan Baku / SKU</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Qty Kemasan Beli</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Isi per Kemasan</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Est. Harga/Kemasan</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Est. Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.rawMaterialId}>
                <td className="border border-slate-300 px-2 py-2 text-center">
                  <span className="inline-block size-3.5 border border-slate-700 align-middle" />
                </td>
                <td className="border border-slate-300 px-2.5 py-2">
                  <div className="font-semibold text-slate-950">{item.name}</div>
                  {item.sku ? <div className="font-mono text-[10px] text-slate-600">{item.sku}</div> : null}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right font-mono font-bold">
                  {item.recommendedPackages} {item.packageUnit}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">
                  {item.packageUnit !== item.unit || item.quantityPerPackage !== 1
                    ? `${formatQuantity(item.quantityPerPackage)} ${item.unit} / ${item.packageUnit}`
                    : `1 ${item.unit}`}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right">
                  <Money minor={item.costPerPackageMinor} size="sm" />
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right">
                  <Money minor={item.estimatedTotalCostMinor} size="sm" />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={5} className="border border-slate-300 px-2.5 py-2 text-right">
                Estimasi Total Biaya
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-right">
                <Money minor={data?.totalEstimatedCostMinor ?? 0} size="md" />
              </td>
            </tr>
          </tfoot>
        </table>

        <p className="mt-3 text-[11px] text-slate-600">
          Catatan: {excludedCount} bahan baku dengan pemakaian di bawah 1 kemasan tidak dimasukkan. Centang kotak di kolom kiri saat barang sudah dibeli.
        </p>
      </div>
    </>
  )
}
