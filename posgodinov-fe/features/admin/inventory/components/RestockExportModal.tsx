'use client'

import { Download, FileSpreadsheet, Printer, ReceiptText, X } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { formatQuantity } from '@/components/ui/money'
import { toast } from '@/components/ui/toaster'
import {
  SHOPPING_LIST_PRESETS,
  downloadShoppingListPng,
  formatCurrentStockSummary,
  formatPackageContent,
  formatUrgencyLabel,
  formatUsageBreakdown,
  hasSeparatePackage,
  printShoppingList,
  type ShoppingListMeta,
  type ShoppingListPreset,
} from '@/features/admin/inventory/lib/restock-shopping-list'
import type { RestockRecommendationItemView } from '@/lib/api/endpoints/restock-recommendations'
import { formatIdr } from '@/lib/money'
import { formatDateTimeId } from '@/lib/time'
import { cn } from '@/lib/utils/cn'

export type RestockExportModalProps = {
  open: boolean
  onClose: () => void
  meta: ShoppingListMeta
  items: RestockRecommendationItemView[]
}

export function RestockExportModal({
  open,
  onClose,
  meta,
  items,
}: RestockExportModalProps) {
  const ref = React.useRef<HTMLDialogElement>(null)
  const [preset, setPreset] = React.useState<ShoppingListPreset>('a4')
  const [downloading, setDownloading] = React.useState(false)

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  const totalMinor = React.useMemo(
    () => items.reduce((sum, item) => sum + item.estimatedTotalCostMinor, 0),
    [items],
  )
  const totalPackages = React.useMemo(
    () => items.reduce((sum, item) => sum + item.recommendedPackages, 0),
    [items],
  )

  const handleDownloadPng = () => {
    if (!items.length) {
      toast.error('Pilih minimal satu bahan baku terlebih dahulu')
      return
    }
    setDownloading(true)
    try {
      const filename = downloadShoppingListPng(preset, meta, items)
      toast.success(`Daftar belanja berhasil diunduh (${filename})`)
    } catch {
      toast.error('Gagal membuat gambar PNG daftar belanja')
    } finally {
      setDownloading(false)
    }
  }

  const handlePrint = () => {
    if (!items.length) {
      toast.error('Pilih minimal satu bahan baku terlebih dahulu')
      return
    }
    printShoppingList(preset, meta, items)
  }

  const printedAt = formatDateTimeId(meta.generatedAtIso)
  const brandHeader =
    meta.businessName && meta.businessName !== meta.outletName
      ? `${meta.businessName} · ${meta.outletName}`
      : meta.outletName

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cn(
        'm-auto w-[min(56rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-fg shadow-overlay',
        'backdrop:bg-brand/40',
      )}
      aria-labelledby="restock-export-modal-title"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-accent">
            {preset === 'a4' ? (
              <FileSpreadsheet className="size-5" aria-hidden="true" />
            ) : (
              <ReceiptText className="size-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 id="restock-export-modal-title" className="text-pos-lg font-semibold leading-tight">
              Unduh &amp; Cetak Daftar Belanja
            </h2>
            <p className="text-pos-xs text-fg-muted mt-0.5">
              {items.length} bahan dipilih ({totalPackages} kemasan) · Estimasi {formatIdr(totalMinor)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-fg-muted transition hover:bg-surface-muted hover:text-fg"
          aria-label="Tutup modal"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto p-5">
        {/* Preset selector */}
        <div className="flex flex-col gap-2">
          <span className="text-pos-xs font-semibold uppercase tracking-wider text-fg-muted">
            Pilih Format Kertas / Printer
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="tablist" aria-label="Format daftar belanja">
            {SHOPPING_LIST_PRESETS.map((p) => {
              const active = preset === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPreset(p.id)}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition',
                    active
                      ? 'border-accent bg-accent-subtle/60 ring-1 ring-accent'
                      : 'border-border bg-surface hover:bg-surface-muted/60',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-pos-sm font-semibold text-fg">{p.label}</span>
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                        active ? 'bg-accent text-white' : 'bg-surface-muted text-fg-muted',
                      )}
                    >
                      {p.badge}
                    </span>
                  </div>
                  <span className="text-pos-xs text-fg-muted">{p.sublabel}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Live preview stage */}
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface-muted/60 p-4">
          <span className="text-pos-xs font-medium text-fg-muted">
            Pratinjau Langsung ({SHOPPING_LIST_PRESETS.find((p) => p.id === preset)?.label})
          </span>

          {preset === 'a4' ? (
            <div className="w-full overflow-x-auto">
              <div className="mx-auto min-w-[640px] max-w-[780px] rounded-md border border-neutral-300 bg-white p-5 text-black shadow-sm">
                <div className="mb-3 flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-2.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                      {brandHeader}
                    </p>
                    <h3 className="text-base font-extrabold tracking-tight text-black">
                      DAFTAR BELANJA RESTOCK
                    </h3>
                    {meta.outletAddress ? (
                      <p className="text-[10px] text-neutral-600">{meta.outletAddress}</p>
                    ) : null}
                  </div>
                  <div className="text-right text-[10px] text-neutral-700">
                    <p>
                      <strong>Acuan:</strong> {meta.scopeLabel}
                    </p>
                    <p>
                      <strong>Dicetak:</strong> {printedAt}
                    </p>
                    <p>
                      <strong>Ringkasan:</strong> {items.length} bahan ({totalPackages} kemasan)
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-neutral-100 text-neutral-900">
                      <th className="w-8 border border-neutral-400 px-1.5 py-1.5 text-center">Beli</th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-left">
                        Bahan Baku / SKU / Supplier
                      </th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-left">Prioritas</th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-right">Pemakaian</th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-right">Qty Beli</th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-right">Isi/Kms</th>
                      <th className="border border-neutral-400 px-2 py-1.5 text-right">Est. Biaya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.rawMaterialId} className="align-top">
                        <td className="border border-neutral-300 px-1.5 py-1.5 text-center align-middle">
                          <span className="inline-block size-3 border border-neutral-900" />
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5">
                          <div className="font-bold text-black">{item.name}</div>
                          {(item.sku || item.lastSupplierName) ? (
                            <div className="text-[9px] text-neutral-600">
                              {item.sku ? <span className="font-mono">{item.sku}</span> : null}
                              {item.sku && item.lastSupplierName ? ' · ' : null}
                              {item.lastSupplierName ? `Supplier: ${item.lastSupplierName}` : null}
                            </div>
                          ) : null}
                          <div className="text-[9px] text-neutral-500">
                            {item.lastRestockAt
                              ? `Restock terakhir: ${formatDateTimeId(item.lastRestockAt)}`
                              : 'Belum pernah restock'}
                          </div>
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-block rounded px-1.5 py-0.5 text-[9px] font-bold border',
                              item.urgency === 'CRITICAL'
                                ? 'border-neutral-900 bg-neutral-900 text-white'
                                : item.urgency === 'SOON'
                                  ? 'border-neutral-700 bg-neutral-200 text-neutral-900'
                                  : 'border-neutral-400 bg-white text-neutral-700',
                            )}
                          >
                            {formatUrgencyLabel(item)}
                          </span>
                          <div className="mt-0.5 text-[9px] text-neutral-600">
                            Stok: {formatCurrentStockSummary(item)}
                          </div>
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5 text-right">
                          <div className="font-mono font-semibold text-black">
                            {formatQuantity(item.deductedBaseUnits)} {item.unit}
                          </div>
                          <div className="text-[9px] text-neutral-600">
                            {formatUsageBreakdown(item)}
                          </div>
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5 text-right whitespace-nowrap">
                          <div className="font-mono font-extrabold text-black">
                            {item.recommendedPackages} {item.packageUnit}
                          </div>
                          {item.remainderLooseUnits > 0 ? (
                            <div className="text-[9px] text-neutral-600">
                              +{formatQuantity(item.remainderLooseUnits)} {item.unit}
                            </div>
                          ) : null}
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono whitespace-nowrap">
                          {formatPackageContent(item)}
                        </td>
                        <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono whitespace-nowrap">
                          <div className="font-bold text-black">
                            {formatIdr(item.estimatedTotalCostMinor)}
                          </div>
                          <div className="text-[9px] text-neutral-600">
                            @{formatIdr(item.costPerPackageMinor)}/{item.packageUnit}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-neutral-100 font-bold">
                      <td colSpan={6} className="border border-neutral-400 px-2 py-1.5 text-right">
                        Estimasi Total Belanja ({items.length} bahan · {totalPackages} kemasan)
                      </td>
                      <td className="border border-neutral-400 px-2 py-1.5 text-right font-mono text-xs font-extrabold text-black">
                        {formatIdr(totalMinor)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                <div className="mt-3 rounded border border-neutral-400 p-2.5">
                  <p className="text-[9.5px] font-bold text-neutral-900">
                    Catatan Belanja / Perubahan Harga:
                  </p>
                  <div className="mt-2.5 border-b border-dashed border-neutral-400" />
                  <div className="mt-4 border-b border-dashed border-neutral-400" />
                </div>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'rounded-md border border-neutral-300 bg-white font-mono text-black shadow-sm',
                preset === 'thermal-58'
                  ? 'w-[240px] p-3 text-[10px] leading-tight'
                  : 'w-[328px] p-4 text-[11px] leading-snug',
              )}
            >
              <div className="text-center">
                {meta.businessName && meta.businessName !== meta.outletName ? (
                  <p className="text-[9px] text-neutral-700">{meta.businessName}</p>
                ) : null}
                <p className="font-bold uppercase">{meta.outletName}</p>
                <p className="font-extrabold tracking-wide">DAFTAR BELANJA RESTOCK</p>
                <p className="text-[9px] text-neutral-700">{meta.scopeLabel}</p>
                <p className="text-[9px] text-neutral-700">{printedAt}</p>
              </div>

              <div className="my-2 border-t-2 border-black" />

              <div className="flex flex-col divide-y divide-dotted divide-neutral-700">
                {items.map((item) => {
                  const urgTag =
                    item.urgency === 'CRITICAL'
                      ? '[KRITIS]'
                      : item.urgency === 'SOON'
                        ? '[SEGERA]'
                        : null
                  return (
                    <div key={item.rawMaterialId} className="py-1.5 first:pt-0 last:pb-0">
                      <p className="font-bold break-words">
                        [ ] {item.recommendedPackages} {item.packageUnit} {item.name}{' '}
                        {urgTag ? <span className="font-extrabold">{urgTag}</span> : null}
                      </p>
                      {hasSeparatePackage(item) ? (
                        <p className="pl-4 text-[9.5px] text-neutral-800">
                          Isi: {formatPackageContent(item)}
                        </p>
                      ) : null}
                      {item.lastSupplierName ? (
                        <p className="pl-4 text-[9.5px] text-neutral-800">
                          {preset === 'thermal-58' ? 'Sup' : 'Supplier'}: {item.lastSupplierName}
                        </p>
                      ) : null}
                      {preset === 'thermal-80' ? (
                        <p className="pl-4 text-[9.5px] text-neutral-800">
                          Pakai: {formatQuantity(item.deductedBaseUnits)} {item.unit} | Stok:{' '}
                          {formatCurrentStockSummary(item)}
                        </p>
                      ) : null}
                      <p className="pl-4 text-[9.5px] font-bold">
                        {preset === 'thermal-58'
                          ? `Est: ${formatIdr(item.estimatedTotalCostMinor)}`
                          : `Est: ${formatIdr(item.costPerPackageMinor)} x ${item.recommendedPackages} = ${formatIdr(item.estimatedTotalCostMinor)}`}
                      </p>
                    </div>
                  )
                })}
              </div>

              <div className="my-2 border-t-2 border-black" />

              <div className="flex items-center justify-between text-[10px]">
                <span>TOTAL ITEM</span>
                <span>
                  {items.length} bahan ({totalPackages} pkg)
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between font-extrabold">
                <span>EST. BELANJA</span>
                <span>{formatIdr(totalMinor)}</span>
              </div>

              <div className="my-2 border-t border-dashed border-black" />

              <p className="text-center text-[9px]">Centang [ ] saat barang dibeli</p>
              {meta.excludedBelowPackageCount > 0 ? (
                <p className="text-center text-[9px] text-neutral-700">
                  ({meta.excludedBelowPackageCount} bahan &lt; 1 kemasan dilewati)
                </p>
              ) : null}
            </div>
          )}

          <p className="text-[11px] text-fg-muted text-center">
            Gambar PNG hitam-putih kontras tinggi siap kirim via WhatsApp atau cetak di aplikasi printer thermal Bluetooth.
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-4">
        <Button variant="neutral" onClick={onClose}>
          Tutup
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="neutral"
            onClick={handleDownloadPng}
            disabled={downloading || items.length === 0}
          >
            <Download className="size-4" aria-hidden="true" />
            {downloading ? 'Menyiapkan PNG…' : 'Unduh Gambar (PNG)'}
          </Button>
          <Button variant="primary" onClick={handlePrint} disabled={items.length === 0}>
            <Printer className="size-4" aria-hidden="true" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>
    </dialog>
  )
}
