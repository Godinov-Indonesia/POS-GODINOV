'use client'

import { Plus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/feedback'
import { Input, NumericInput, Select } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { toast, toastApiError } from '@/components/ui/toaster'
import { useCreateRestockBulk } from '@/features/admin/inventory/hooks/useInventoryOps'
import { useRawMaterials } from '@/features/admin/inventory/hooks/useRawMaterials'
import { RestockRecommendationsPanel } from '@/features/admin/inventory/components/RestockRecommendationsPanel'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import type { RestockRecommendationItemView } from '@/lib/api/endpoints/restock-recommendations'
import { createIdempotencyKey } from '@/lib/api/http'
import { formatIdr, toMajor, toMinor } from '@/lib/money'

type Row = {
  key: string
  raw_material_id: string
  unit_type: 'package' | 'unit'
  quantity: string
  cost_per_unit: string
  supplier_name: string
}

const newRow = (): Row => ({
  key: `r-${Math.random().toString(36).slice(2)}`,
  raw_material_id: '',
  unit_type: 'package',
  quantity: '',
  cost_per_unit: '',
  supplier_name: '',
})

const num = (raw: string): number => {
  const value = Number(raw.trim().replace(',', '.'))
  return Number.isFinite(value) ? value : 0
}

/** D-15 Form Restock — satuan & massal ([04 §B.1]). */
export function RestockForm({
  onCreatePO,
}: {
  onCreatePO?: (rawMaterialIds: string[]) => void
} = {}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="print:hidden">
        <PageHeader
          title="Restock Bahan Baku"
          description="Pembelian bahan baku. Menambah stok dan menghitung ulang HPP."
        />
      </div>
      <OutletGuard>
        {(outletId) => <RestockInner outletId={outletId} onCreatePO={onCreatePO} />}
      </OutletGuard>
    </div>
  )
}

const formatPackageCostInput = (costPerPackageMinor: number): string => {
  if (costPerPackageMinor <= 0) return ''
  const major = Math.round(costPerPackageMinor) / 100
  return String(Math.round(major * 100) / 100)
}

function RestockInner({
  outletId,
  onCreatePO,
}: {
  outletId: string
  onCreatePO?: (rawMaterialIds: string[]) => void
}) {
  const router = useRouter()
  const { data: materials, isPending } = useRawMaterials(outletId)
  const createRestock = useCreateRestockBulk(outletId)
  const [rows, setRows] = React.useState<Row[]>([newRow()])
  const [error, setError] = React.useState<string | null>(null)
  const submittingRef = React.useRef(false)
  const submitKeyRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    submitKeyRef.current = null
  }, [rows])

  const byId = React.useMemo(
    () => new Map((materials ?? []).map((m) => [m.id, m])),
    [materials],
  )

  const filled = rows.filter((r) => r.raw_material_id)
  const totalMinor = filled.reduce(
    (sum, row) => sum + Math.round(num(row.quantity) * toMinor(num(row.cost_per_unit))),
    0,
  )

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const applyRecommendedItems = React.useCallback(
    (items: RestockRecommendationItemView[]) => {
      if (!items.length) return

      setRows((prev) => {
        const existingFilled = prev.filter((r) => r.raw_material_id)
        const nextRows = [...existingFilled]

        for (const item of items) {
          const mat = byId.get(item.rawMaterialId)
          const hasPkg = mat
            ? Boolean(mat.package_unit && mat.quantity_per_package && mat.quantity_per_package > 0)
            : Boolean(item.packageUnit && item.quantityPerPackage > 0)
          const qpp = mat?.quantity_per_package && mat.quantity_per_package > 0
            ? mat.quantity_per_package
            : item.quantityPerPackage > 0
              ? item.quantityPerPackage
              : 1
          const pkgCostMinor =
            item.costPerPackageMinor > 0
              ? item.costPerPackageMinor
              : mat
                ? Math.round(mat.cost_per_unit_minor * qpp)
                : 0
          const costStr = formatPackageCostInput(pkgCostMinor)

          const existingIdx = nextRows.findIndex((r) => r.raw_material_id === item.rawMaterialId)
          const existingSupplier = existingIdx >= 0 ? nextRows[existingIdx]!.supplier_name : ''
          const populated: Row = {
            key: existingIdx >= 0 ? nextRows[existingIdx]!.key : newRow().key,
            raw_material_id: item.rawMaterialId,
            unit_type: hasPkg ? 'package' : 'unit',
            quantity: String(item.recommendedPackages),
            cost_per_unit: costStr,
            supplier_name: existingSupplier || item.lastSupplierName || '',
          }

          if (existingIdx >= 0) {
            nextRows[existingIdx] = populated
          } else {
            nextRows.push(populated)
          }
        }

        return nextRows.length > 0 ? nextRows : [newRow()]
      })

      setError(null)
      toast.success(`${items.length} rekomendasi restock dimasukkan ke form`)
    },
    [byId],
  )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || createRestock.isPending) return

    if (!filled.length) {
      setError('Pilih minimal satu bahan baku.')
      return
    }
    if (filled.some((r) => num(r.quantity) <= 0)) {
      setError('Kuantitas restock harus lebih dari 0.')
      return
    }
    if (filled.some((r) => num(r.cost_per_unit) < 0)) {
      setError('Harga beli per unit tidak boleh negatif.')
      return
    }
    setError(null)
    submittingRef.current = true
    if (!submitKeyRef.current) {
      submitKeyRef.current = createIdempotencyKey('restock')
    }

    try {
      await createRestock.mutateAsync({
        items: filled.map((row) => {
          const material = byId.get(row.raw_material_id)
          const qpp =
            material?.quantity_per_package && material.quantity_per_package > 0
              ? material.quantity_per_package
              : 1
          const isPkg = row.unit_type === 'package' && Boolean(material?.package_unit && qpp > 0)

          const baseQuantity = isPkg ? num(row.quantity) * qpp : num(row.quantity)
          const baseCostMinor = isPkg
            ? Math.round(toMinor(num(row.cost_per_unit)) / qpp)
            : toMinor(num(row.cost_per_unit))

          return {
            raw_material_id: row.raw_material_id,
            quantity: baseQuantity,
            cost_per_unit_minor: baseCostMinor,
            supplier_name: row.supplier_name.trim() || undefined,
          }
        }),
        idempotencyKey: submitKeyRef.current,
      })
      submitKeyRef.current = null
      toast.success(`${filled.length} restock dicatat`)
      router.replace('/admin/inventory')
    } catch (err) {
      submittingRef.current = false
      toastApiError(err, 'Gagal mencatat restock')
    }
  }

  if (isPending) return <Skeleton className="h-96 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <RestockRecommendationsPanel
        outletId={outletId}
        onApplyToForm={applyRecommendedItems}
        onCreatePO={onCreatePO}
      />

      <form onSubmit={submit} className="flex flex-col gap-4 print:hidden">
      <Card data-tour="restock-rows-area">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Daftar pembelian</CardTitle>
          <Button
            variant="neutral"
            size="sm"
            data-tour="restock-add-row-btn"
            onClick={() => setRows((p) => [...p, newRow()])}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Baris
          </Button>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <div className="hidden lg:grid lg:grid-cols-[1.2fr_6.5rem_7rem_8rem_1fr_6.5rem_2.5rem] items-center gap-2 px-1 pb-2 text-pos-xs font-semibold text-fg-muted border-b border-border">
            <span>Bahan Baku</span>
            <span>Jumlah</span>
            <span>Satuan</span>
            <span>Harga Beli</span>
            <span>Pemasok</span>
            <span className="text-right">Subtotal</span>
            <span></span>
          </div>

          {rows.map((row) => {
            const material = byId.get(row.raw_material_id)
            const hasPkg = Boolean(
              material?.package_unit &&
                material?.quantity_per_package &&
                material.quantity_per_package > 0,
            )
            const qpp = hasPkg ? material!.quantity_per_package! : 1
            const isPkg = row.unit_type === 'package' && hasPkg
            const subtotal = Math.round(num(row.quantity) * toMinor(num(row.cost_per_unit)))

            return (
              <div
                key={row.key}
                className="grid grid-cols-2 items-start gap-2 rounded-lg border border-border p-3 lg:grid-cols-[1.2fr_6.5rem_7rem_8rem_1fr_6.5rem_2.5rem] lg:border-0 lg:p-0"
              >
                <div className="col-span-2 lg:col-span-1">
                  <Select
                    value={row.raw_material_id}
                    aria-label="Bahan baku"
                    onChange={(e) => {
                      const next = byId.get(e.target.value)
                      const nextHasPkg = Boolean(
                        next?.package_unit &&
                          next?.quantity_per_package &&
                          next.quantity_per_package > 0,
                      )
                      const defaultUnitType: 'package' | 'unit' = nextHasPkg ? 'package' : 'unit'
                      const nextQpp = nextHasPkg ? next!.quantity_per_package! : 1
                      const baseCostMajor = next ? toMajor(next.cost_per_unit_minor) : 0
                      const initialCost =
                        baseCostMajor > 0
                          ? defaultUnitType === 'package'
                            ? (baseCostMajor * nextQpp).toString()
                            : baseCostMajor.toString()
                          : ''

                      update(row.key, {
                        raw_material_id: e.target.value,
                        unit_type: defaultUnitType,
                        quantity: '',
                        cost_per_unit: initialCost,
                      })
                    }}
                  >
                    <option value="">Pilih bahan baku…</option>
                    {(materials ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="col-span-1 flex flex-col gap-1">
                  <NumericInput
                    inputMode="decimal"
                    aria-label="Jumlah masuk"
                    placeholder="Jumlah"
                    value={row.quantity}
                    onChange={(e) => update(row.key, { quantity: e.target.value })}
                  />
                  {isPkg && num(row.quantity) > 0 ? (
                    <span className="text-pos-xs text-fg-muted font-medium">
                      = {(num(row.quantity) * qpp).toLocaleString('id-ID')} {material?.unit}
                    </span>
                  ) : null}
                </div>

                <div className="col-span-1 flex h-touch items-center">
                  {hasPkg ? (
                    <Select
                      value={row.unit_type}
                      aria-label="Pilih satuan atau kemasan"
                      onChange={(e) => {
                        const nextType = e.target.value as 'package' | 'unit'
                        if (nextType === row.unit_type) return

                        let newQty = row.quantity
                        let newCost = row.cost_per_unit

                        if (nextType === 'unit') {
                          if (row.quantity) {
                            newQty = (num(row.quantity) * qpp).toString()
                          }
                          if (row.cost_per_unit) {
                            newCost = (num(row.cost_per_unit) / qpp).toString()
                          }
                        } else {
                          if (row.quantity) {
                            newQty = (num(row.quantity) / qpp).toString()
                          }
                          if (row.cost_per_unit) {
                            newCost = (num(row.cost_per_unit) * qpp).toString()
                          }
                        }

                        update(row.key, {
                          unit_type: nextType,
                          quantity: newQty,
                          cost_per_unit: newCost,
                        })
                      }}
                    >
                      <option value="package">{material?.package_unit}</option>
                      <option value="unit">{material?.unit}</option>
                    </Select>
                  ) : (
                    <span className="text-pos-sm text-fg-muted px-2">
                      {material?.unit ?? '—'}
                    </span>
                  )}
                </div>

                <div className="col-span-2 sm:col-span-1 flex flex-col gap-1">
                  <NumericInput
                    inputMode="decimal"
                    aria-label="Harga beli per unit"
                    placeholder={
                      isPkg
                        ? `Harga/${material?.package_unit}`
                        : `Harga/${material?.unit ?? 'unit'}`
                    }
                    value={row.cost_per_unit}
                    onChange={(e) => update(row.key, { cost_per_unit: e.target.value })}
                  />
                  {isPkg && num(row.cost_per_unit) > 0 ? (
                    <span className="text-pos-xs text-fg-muted font-medium">
                      = {formatIdr(Math.round(toMinor(num(row.cost_per_unit)) / qpp))}/{material?.unit}
                    </span>
                  ) : null}
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <Input
                    aria-label="Nama pemasok"
                    placeholder="Pemasok (opsional)"
                    value={row.supplier_name}
                    onChange={(e) => update(row.key, { supplier_name: e.target.value })}
                  />
                </div>

                <div className="col-span-1 flex h-touch items-center justify-end text-right">
                  {material ? (
                    <Money minor={subtotal} size="sm" />
                  ) : (
                    <span className="text-fg-subtle">—</span>
                  )}
                </div>

                <div className="col-span-1 flex h-touch items-center justify-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-danger"
                    aria-label="Hapus baris"
                    onClick={() => setRows((p) => p.filter((r) => r.key !== row.key))}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg-muted p-3">
        <span className="text-pos-sm text-fg-muted">Total pembelian</span>
        <Money minor={totalMinor} size="xl" />
      </div>

      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-pos-sm text-danger">
          <span aria-hidden="true">⚠</span>
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between">
        <Button variant="neutral" onClick={() => router.back()}>
          Batal
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          data-tour="restock-submit-btn"
          disabled={createRestock.isPending || createRestock.isSuccess}
        >
          {createRestock.isPending ? 'Menyimpan…' : 'Catat Restock'}
        </Button>
      </div>
    </form>
    </div>
  )
}
