'use client'

import { Plus, Trash2 } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { ImageUploader } from '@/components/ui/image-uploader'
import { Input, NumericInput, Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { toastApiError } from '@/components/ui/toaster'
import { useCategories } from '@/features/admin/categories/hooks/useCategories'
import { useActiveOutletId, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { useProducts } from '@/features/admin/products/hooks/useProducts'
import {
  PromoScheduleFields,
  type PromoScheduleState,
} from '@/features/admin/promos/components/PromoScheduleFields'
import { useCreatePackage, useUpdatePackage } from '@/features/admin/promos/hooks/usePromos'
import {
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from '@/features/admin/promos/lib/promo-helpers'
import { toMajor, toMinor } from '@/lib/money'
import { useSubTour } from '@/features/admin/tour/PageTourController'
import type { PromoPackageView } from '@/lib/types/domain'

type ItemRow = { product_id: string; qty: number }

export function PackageFormSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean
  onClose: () => void
  editing: PromoPackageView | null
}) {
  if (!open) return null
  return <PackageFormInner key={editing?.id ?? 'new'} open={open} onClose={onClose} editing={editing} />
}

function PackageFormInner({
  open,
  onClose,
  editing,
}: {
  open: boolean
  onClose: () => void
  editing: PromoPackageView | null
}) {
  const { data: outlets = [] } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const createPackage = useCreatePackage()
  const updatePackage = useUpdatePackage()

  useSubTour('package-sheet', open)

  const [name, setName] = React.useState(editing?.name ?? '')
  const [price, setPrice] = React.useState(editing ? String(toMajor(editing.price_minor)) : '')
  const [categoryId, setCategoryId] = React.useState(editing?.category_id ?? '')
  const [imageUrl, setImageUrl] = React.useState(editing?.image_url ?? '')
  const [items, setItems] = React.useState<ItemRow[]>(() =>
    (editing?.items ?? []).map((i) => ({ product_id: i.product_id, qty: i.qty })),
  )
  const [schedule, setSchedule] = React.useState<PromoScheduleState>(() => ({
    allOutlets: editing?.all_outlets ?? true,
    outletIds: editing?.outlet_ids ?? [],
    startAt: toDatetimeLocalValue(editing?.start_at ?? new Date().toISOString()),
    endAt: toDatetimeLocalValue(editing?.end_at),
    activeDays: editing?.active_days ?? 127,
    startTime: editing?.start_time ?? '',
    endTime: editing?.end_time ?? '',
  }))

  const catalogOutletId =
    (!schedule.allOutlets && schedule.outletIds[0]) || activeOutletId || outlets[0]?.id || null
  const { data: products = [] } = useProducts(catalogOutletId)
  const { data: categories = [] } = useCategories(catalogOutletId)

  const addItemRow = () => {
    const used = new Set(items.map((i) => i.product_id))
    const nextProd = products.find((p) => !used.has(p.id))
    if (!nextProd) {
      toast.error('Semua produk tersedia sudah ditambahkan ke paket.')
      return
    }
    setItems((prev) => [...prev, { product_id: nextProd.id, qty: 1 }])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!schedule.allOutlets && schedule.outletIds.length === 0) {
      toast.error('Pilih minimal satu outlet atau centang Semua Outlet.')
      return
    }
    const validItems = items.filter((i) => i.product_id && i.qty >= 1)
    if (validItems.length === 0) {
      toast.error('Paket wajib memiliki minimal satu produk komponen.')
      return
    }
    const uniqueCount = new Set(validItems.map((i) => i.product_id)).size
    if (uniqueCount !== validItems.length) {
      toast.error('Produk dalam satu paket tidak boleh duplikat.')
      return
    }

    const payload = {
      name: name.trim(),
      price_minor: toMinor(Number(price) || 0),
      image_url: imageUrl.trim() || null,
      category_id: categoryId || null,
      start_at: fromDatetimeLocalValue(schedule.startAt),
      end_at: schedule.endAt ? fromDatetimeLocalValue(schedule.endAt) : null,
      active_days: schedule.activeDays,
      start_time: schedule.startTime || null,
      end_time: schedule.endTime || null,
      outlet_ids: schedule.allOutlets ? [] : schedule.outletIds,
      items: validItems,
    }

    try {
      if (editing) {
        await updatePackage.mutateAsync({ id: editing.id, input: payload })
        toast.success('Paket promo diperbarui.')
      } else {
        await createPackage.mutateAsync(payload)
        toast.success('Paket promo berhasil dibuat.')
      }
      onClose()
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan paket promo')
    }
  }

  const busy = createPackage.isPending || updatePackage.isPending

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Paket Bundling' : 'Buat Paket Bundling'}
      className="lg:w-[42rem]"
      footer={
        <>
          <Button type="button" variant="neutral" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" form="package-form" variant="primary" disabled={busy}>
            {busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Buat Paket'}
          </Button>
        </>
      }
    >
      <form
        id="package-form"
        data-tour="package-sheet-body"
        onSubmit={handleSubmit}
        className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nama Paket" htmlFor="pkg-name" required>
            <Input
              id="pkg-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Paket Hemat Berdua"
              required
            />
          </Field>
          <Field label="Harga Paket (Rp)" htmlFor="pkg-price" required>
            <NumericInput
              id="pkg-price"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="45000"
              required
            />
          </Field>
        </div>

        <Field label="Kategori Menu (Opsional)" htmlFor="pkg-category">
          <Select
            id="pkg-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Tanpa Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Foto Paket (Opsional)" htmlFor="pkg-image">
          <ImageUploader
            value={imageUrl}
            onChange={setImageUrl}
            purpose="products"
            outletId={catalogOutletId ?? undefined}
            previewSize="sm"
          />
        </Field>

        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between">
            <span className="text-pos-sm font-medium text-fg">Komponen Produk Paket</span>
            <Button type="button" size="sm" variant="neutral" onClick={addItemRow}>
              <Plus className="size-4" /> Tambah Item
            </Button>
          </div>
          {items.map((row, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <Select
                className="col-span-8"
                value={row.product_id}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((it, i) => (i === idx ? { ...it, product_id: e.target.value } : it)),
                  )
                }
              >
                <option value="">-- Pilih Produk --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <NumericInput
                className="col-span-3"
                value={String(row.qty)}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((it, i) =>
                      i === idx ? { ...it, qty: Math.max(1, Number(e.target.value) || 1) } : it,
                    ),
                  )
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="col-span-1"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Hapus item"
              >
                <Trash2 className="size-4 text-danger" />
              </Button>
            </div>
          ))}
        </div>

        <PromoScheduleFields
          idPrefix="pkg"
          outlets={outlets}
          state={schedule}
          onChange={setSchedule}
        />
      </form>
    </Sheet>
  )
}
