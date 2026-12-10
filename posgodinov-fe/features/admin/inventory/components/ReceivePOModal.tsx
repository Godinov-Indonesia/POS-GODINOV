'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, PackageCheck, Plus, X } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { toast, toastApiError } from '@/components/ui/toaster'
import { useRawMaterials } from '@/features/admin/inventory/hooks/useRawMaterials'
import {
  receivePurchaseOrder,
  type PurchaseOrder,
  type ReceivePOItemPayload,
} from '@/lib/api/endpoints/purchase-orders'
import { toMajor } from '@/lib/money'
import { queryKeys } from '@/lib/query/keys'

const BASE_UNITS = ['gram', 'ml', 'pcs', 'lembar', 'kg', 'liter']

type RowState = {
  itemId: string
  receivedQty: string
  mode: 'existing' | 'create'
  rawMaterialId: string
  newName: string
  newUnit: string
  conversion: string
}

export function ReceivePOModal({
  po,
  outletId,
  onClose,
}: {
  po: PurchaseOrder | null
  outletId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { data: materials = [] } = useRawMaterials(outletId)
  const [rows, setRows] = React.useState<RowState[]>([])
  const [confirmAnomaly, setConfirmAnomaly] = React.useState(false)

  React.useEffect(() => {
    if (!po) return
    setConfirmAnomaly(false)
    setRows(
      (po.items ?? []).map((it) => ({
        itemId: it.id,
        receivedQty: String(it.ordered_qty),
        mode: it.mapped_raw_material_id ? 'existing' : materials.length > 0 ? 'existing' : 'create',
        rawMaterialId: it.mapped_raw_material_id || '',
        newName: it.product_name_snapshot,
        newUnit: 'gram',
        conversion: String(it.conversion_to_base_unit || 1),
      })),
    )
  }, [po, materials.length])

  const updateRow = (idx: number, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  }

  const receiveMutation = useMutation({
    mutationFn: () => {
      const payloadItems: ReceivePOItemPayload[] = rows.map((r) => {
        const qty = Math.max(0, Math.floor(Number(r.receivedQty) || 0))
        const conv = Number(r.conversion) || 0
        if (qty === 0) {
          return {
            item_id: r.itemId,
            received_qty: 0,
            conversion_to_base_unit: conv > 0 ? conv : 1,
          }
        }
        if (r.mode === 'create') {
          return {
            item_id: r.itemId,
            received_qty: qty,
            conversion_to_base_unit: conv,
            create_raw_material: {
              name: r.newName.trim(),
              unit: r.newUnit.trim(),
              quantity_per_package: conv,
            },
          }
        }
        return {
          item_id: r.itemId,
          received_qty: qty,
          raw_material_id: r.rawMaterialId,
          conversion_to_base_unit: conv,
        }
      })
      return receivePurchaseOrder(po!.id, { items: payloadItems })
    },
    onSuccess: (updated) => {
      toast.success(
        `PO ${updated.po_number} diterima! Stok bahan baku, Moving Average HPP & pembukuan telah diperbarui.`,
      )
      void queryClient.invalidateQueries({ queryKey: ['po-list'] })
      void queryClient.invalidateQueries({ queryKey: ['po-suppliers'] })
      void queryClient.invalidateQueries({ queryKey: ['po-supplier-products'] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.rawMaterials(outletId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products(outletId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportRestock(outletId) })
      onClose()
    },
    onError: (err) => toastApiError(err, 'Gagal mengonfirmasi penerimaan barang'),
  })

  if (!po) return null

  const poItems = po.items ?? []
  const rmById = new Map(materials.map((m) => [m.id, m]))

  // Deteksi anomali HPP (>3x atau <0.3x dari HPP bahan baku sebelumnya)
  const anomalies: string[] = []
  rows.forEach((r, idx) => {
    const poItem = poItems[idx]
    if (!poItem) return
    const qty = Number(r.receivedQty) || 0
    const conv = Number(r.conversion) || 0
    if (qty <= 0 || conv <= 0 || r.mode !== 'existing' || !r.rawMaterialId) return
    const rm = rmById.get(r.rawMaterialId)
    if (!rm) return
    const oldCost = toMajor(rm.cost_per_unit_minor)
    const newCost = poItem.unit_price_snapshot / conv
    if (oldCost > 0 && (newCost > oldCost * 3 || newCost < oldCost * 0.3)) {
      anomalies.push(
        `${rm.name}: HPP baru Rp ${newCost.toLocaleString('id-ID', { maximumFractionDigits: 2 })}/${rm.unit} vs HPP lama Rp ${oldCost.toLocaleString('id-ID', { maximumFractionDigits: 2 })}/${rm.unit}`,
      )
    }
  })

  const isValid = rows.every((r) => {
    const qty = Number(r.receivedQty)
    if (!Number.isFinite(qty) || qty < 0) return false
    if (qty === 0) return true
    const conv = Number(r.conversion)
    if (!Number.isFinite(conv) || conv <= 0) return false
    if (r.mode === 'existing') return !!r.rawMaterialId
    return !!r.newName.trim() && !!r.newUnit.trim()
  })

  const canSubmit =
    isValid && (anomalies.length === 0 || confirmAnomaly) && !receiveMutation.isPending

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-[var(--success)] text-white flex items-center justify-center shrink-0">
              <PackageCheck className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--fg)]">
                Konfirmasi Barang Diterima & Auto-Restock
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                {po.po_number} · {po.supplier_company_name} — mapping disimpan otomatis untuk order berikutnya.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-3">
          {rows.map((r, idx) => {
            const poItem = poItems[idx]
            if (!poItem) return null
            const qty = Math.max(0, Math.floor(Number(r.receivedQty) || 0))
            const conv = Number(r.conversion) || 0
            const rm = r.mode === 'existing' ? rmById.get(r.rawMaterialId) : undefined
            const targetName = r.mode === 'create' ? r.newName || 'Bahan Baru' : rm?.name || 'Pilih bahan'
            const targetUnit = r.mode === 'create' ? r.newUnit : rm?.unit || 'unit'
            const addedBaseQty = qty * conv
            const estUnitCost = conv > 0 ? poItem.unit_price_snapshot / conv : 0

            return (
              <div
                key={r.itemId}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-4 space-y-3 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[var(--fg)]">{poItem.product_name_snapshot}</div>
                    <div className="text-[11px] text-[var(--fg-muted)]">
                      Dipesan: {poItem.ordered_qty} {poItem.unit_label_snapshot} @ Rp{' '}
                      {poItem.unit_price_snapshot.toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-[var(--fg-muted)]">
                      Qty Diterima:
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={r.receivedQty}
                      onChange={(e) => updateRow(idx, { receivedQty: e.target.value })}
                      className="w-20 h-8 text-xs font-mono text-center"
                    />
                  </div>
                </div>

                {qty > 0 && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                      <div className="md:col-span-7 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-[var(--fg)]">
                            Mapping ke Bahan Baku Outlet
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(idx, {
                                mode: r.mode === 'existing' ? 'create' : 'existing',
                              })
                            }
                            className="text-[11px] font-semibold text-[var(--brand-cobalt)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus className="size-3" />
                            {r.mode === 'existing' ? 'Buat Bahan Baku Baru' : 'Pilih Existing'}
                          </button>
                        </div>

                        {r.mode === 'existing' ? (
                          <Select
                            value={r.rawMaterialId}
                            onChange={(e) => {
                              const picked = rmById.get(e.target.value)
                              updateRow(idx, {
                                rawMaterialId: e.target.value,
                                conversion:
                                  picked?.quantity_per_package &&
                                  Number(r.conversion) <= 1
                                    ? String(picked.quantity_per_package)
                                    : r.conversion,
                              })
                            }}
                            className="h-9 text-xs"
                          >
                            <option value="">-- Pilih bahan baku --</option>
                            {materials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.unit})
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            <Input
                              value={r.newName}
                              onChange={(e) => updateRow(idx, { newName: e.target.value })}
                              placeholder="Nama bahan baku"
                              className="col-span-2 h-9 text-xs"
                            />
                            <Select
                              value={r.newUnit}
                              onChange={(e) => updateRow(idx, { newUnit: e.target.value })}
                              className="h-9 text-xs"
                            >
                              {BASE_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </Select>
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-5 space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--fg)] block">
                          Konversi (1 {poItem.unit_label_snapshot} = ? {targetUnit})
                        </label>
                        <Input
                          type="number"
                          min="0.01"
                          step="any"
                          value={r.conversion}
                          onChange={(e) => updateRow(idx, { conversion: e.target.value })}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {conv > 0 && (
                      <div className="rounded-lg bg-[var(--accent-subtle)] px-3 py-2 text-[11px] text-[var(--fg)]">
                        Akan menambah{' '}
                        <strong className="font-mono text-[var(--brand-cobalt)]">
                          +{addedBaseQty.toLocaleString('id-ID')} {targetUnit}
                        </strong>{' '}
                        ke <strong>{targetName}</strong> · estimasi HPP{' '}
                        <strong className="font-mono">
                          Rp {estUnitCost.toLocaleString('id-ID', { maximumFractionDigits: 2 })} /{' '}
                          {targetUnit}
                        </strong>
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>

        {/* HPP Anomaly Guardrail Warning */}
        {anomalies.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2 font-bold">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
              <span>Peringatan Lonjakan/Penurunan HPP Ekstrem (&gt;3x atau &lt;0.3x)!</span>
            </div>
            <p className="text-[11px]">
              Periksa kembali angka konversi satuan dasar di atas agar HPP Moving Average tidak rusak:
            </p>
            <ul className="list-disc list-inside text-[11px] space-y-0.5 font-mono">
              {anomalies.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <label className="flex items-center gap-2 pt-1 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={confirmAnomaly}
                onChange={(e) => setConfirmAnomaly(e.target.checked)}
              />
              <span>Saya sudah memeriksa angka konversi di atas dan yakin melanjutkan.</span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <Button variant="neutral" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!canSubmit}
            onClick={() => receiveMutation.mutate()}
          >
            <CheckCircle2 className="size-4" />
            {receiveMutation.isPending ? 'Menyinkronkan Stok...' : 'Konfirmasi Terima & Masuk Stok'}
          </Button>
        </div>
      </div>
    </div>
  )
}
