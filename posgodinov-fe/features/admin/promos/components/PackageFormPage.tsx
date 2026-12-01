'use client'

import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { ImageUploader } from '@/components/ui/image-uploader'
import { Input, NumericInput, Select } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { toastApiError } from '@/components/ui/toaster'
import { useActiveOutletId, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PromoPlanGateBanner } from '@/features/admin/promos/components/PromoPlanGateBanner'
import {
  PromoScheduleFields,
  type PromoScheduleErrors,
  type PromoScheduleState,
} from '@/features/admin/promos/components/PromoScheduleFields'
import {
  useCreatePackage,
  useMultiOutletCatalog,
  usePackageDetail,
  usePromoEngineAccess,
  useUpdatePackage,
} from '@/features/admin/promos/hooks/usePromos'
import {
  formatActiveDays,
  formatPromoDateTimeId,
  fromDatetimeLocalValue,
  normalizeTimeValue,
  parseDatetimeLocalWib,
  parseLocalizedInt,
  parseLocalizedNumber,
  toDatetimeLocalValue,
} from '@/features/admin/promos/lib/promo-helpers'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { uploadImage } from '@/lib/api/endpoints/uploads'
import { toMajor, toMinor } from '@/lib/money'
import type { PromoPackageItemInputDto } from '@/lib/types/api'
import type { PromoPackageView } from '@/lib/types/domain'

type ItemRow = {
  key: string
  product_id: string
  qty: string
}

type FormErrors = {
  name?: string
  price?: string
  category?: string
  items?: string
  itemQtyByKey: Record<string, string>
  schedule: PromoScheduleErrors
}

const EMPTY_ERRORS: FormErrors = {
  itemQtyByKey: {},
  schedule: {},
}

export function PackageCreateForm() {
  return <PackageFormShell editing={null} />
}

export function PackageEditForm({ packageId }: { packageId: string }) {
  const { data: pkg, isPending, error } = usePackageDetail(packageId)

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/promo-packages"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Paket
        </Link>
        <Skeleton className="h-[65vh] w-full" />
      </div>
    )
  }

  if (error || !pkg) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/promo-packages"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Paket
        </Link>
        <Banner tone="danger">Paket bundling tidak ditemukan atau sudah dihapus.</Banner>
      </div>
    )
  }

  return <PackageFormShell key={pkg.id} editing={pkg} />
}

function PackageFormShell({ editing }: { editing: PromoPackageView | null }) {
  const router = useRouter()
  const { hasAccess, isPending: isAccessPending, planName } = usePromoEngineAccess()
  const { data: outlets = [], isPending: outletsLoading } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const createPackage = useCreatePackage()
  const updatePackage = useUpdatePackage()

  const rowSeqRef = React.useRef((editing?.items.length ?? 0) + 1)
  const nextRowKey = () => {
    rowSeqRef.current += 1
    return `pkg-item-${rowSeqRef.current}`
  }

  const [name, setName] = React.useState(editing?.name ?? '')
  const [price, setPrice] = React.useState(editing ? String(toMajor(editing.price_minor)) : '')
  const [categoryId, setCategoryId] = React.useState(editing?.category_id ?? '')
  const [imageUrl, setImageUrl] = React.useState(editing?.image_url ?? '')
  const [imageFile, setImageFile] = React.useState<File | null>(null)
  const [isUploadingImage, setIsUploadingImage] = React.useState(false)
  const [items, setItems] = React.useState<ItemRow[]>(() =>
    (editing?.items ?? []).map((i, idx) => ({
      key: i.id || `pkg-item-${idx + 1}`,
      product_id: i.product_id,
      qty: String(Math.max(1, i.qty)),
    })),
  )
  const [schedule, setSchedule] = React.useState<PromoScheduleState>(() => ({
    allOutlets: editing?.all_outlets ?? true,
    outletIds: editing?.outlet_ids ?? [],
    startAt: toDatetimeLocalValue(editing?.start_at ?? new Date().toISOString()),
    endAt: toDatetimeLocalValue(editing?.end_at),
    activeDays: editing?.active_days ?? 127,
    startTime: normalizeTimeValue(editing?.start_time),
    endTime: normalizeTimeValue(editing?.end_time),
  }))
  const [errors, setErrors] = React.useState<FormErrors>(EMPTY_ERRORS)

  const catalogOutletIds = React.useMemo(() => {
    if (schedule.allOutlets) {
      if (outlets.length > 0) return outlets.map((o) => o.id)
      return activeOutletId ? [activeOutletId] : []
    }
    return schedule.outletIds
  }, [schedule.allOutlets, schedule.outletIds, outlets, activeOutletId])

  const catalog = useMultiOutletCatalog(catalogOutletIds, outlets)
  const isCatalogLoading = (schedule.allOutlets && outletsLoading) || catalog.isPending

  const productById = React.useMemo(
    () => new Map(catalog.products.map((p) => [p.id, p])),
    [catalog.products],
  )
  const categoryById = React.useMemo(
    () => new Map(catalog.categories.map((c) => [c.id, c])),
    [catalog.categories],
  )

  const usedProductIds = React.useMemo(
    () => new Set(items.map((i) => i.product_id).filter(Boolean)),
    [items],
  )

  const locked = !isAccessPending && !hasAccess

  const addItemRow = () => {
    if (isCatalogLoading) {
      toast.info('Katalog produk masih dimuat, harap tunggu sebentar.')
      return
    }
    if (catalog.products.length === 0) {
      toast.error('Belum ada produk yang tersedia di outlet terpilih.')
      return
    }
    const nextProd = catalog.products.find((p) => !usedProductIds.has(p.id))
    if (!nextProd) {
      toast.error('Semua produk tersedia sudah ditambahkan ke paket.')
      return
    }
    setItems((prev) => [...prev, { key: nextRowKey(), product_id: nextProd.id, qty: '1' }])
    setErrors((prev) => ({ ...prev, items: undefined }))
  }

  const validateItemQtyBlur = (rowKey: string, raw: string) => {
    const parsed = parseLocalizedInt(raw)
    setErrors((prev) => {
      const nextMap = { ...prev.itemQtyByKey }
      if (parsed === null || Number.isNaN(parsed) || parsed < 1) {
        nextMap[rowKey] = 'Qty minimal 1.'
      } else {
        delete nextMap[rowKey]
      }
      return { ...prev, itemQtyByKey: nextMap }
    })
  }

  const parsedPriceMajor = parseLocalizedNumber(price)
  const previewPriceMinor =
    parsedPriceMajor !== null && Number.isFinite(parsedPriceMajor) && parsedPriceMajor >= 0
      ? toMinor(parsedPriceMajor)
      : 0

  const componentNormalMinor = React.useMemo(() => {
    let total = 0
    for (const row of items) {
      const prod = productById.get(row.product_id)
      const q = parseLocalizedInt(row.qty)
      if (prod && q !== null && Number.isFinite(q) && q >= 1) {
        total += prod.price_minor * q
      }
    }
    return total
  }, [items, productById])

  const savingsMinor = componentNormalMinor - previewPriceMinor

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (locked) return

    const nextErrors: FormErrors = {
      itemQtyByKey: {},
      schedule: {},
    }

    if (!name.trim()) {
      nextErrors.name = 'Nama paket wajib diisi.'
    }

    if (categoryId && !isCatalogLoading && !categoryById.has(categoryId)) {
      nextErrors.category =
        'Kategori ini tidak berada di outlet terpilih. Pilih "Tanpa Kategori", ganti kategori, atau pilih kembali outlet pemiliknya sebelum menyimpan.'
    }

    const priceNum = parseLocalizedNumber(price)
    if (priceNum === null || Number.isNaN(priceNum) || priceNum < 0) {
      nextErrors.price = 'Harga paket wajib diisi dan tidak boleh negatif.'
    }

    if (!schedule.allOutlets && schedule.outletIds.length === 0) {
      nextErrors.schedule.outlets = 'Pilih minimal satu outlet atau centang Semua Outlet.'
    }

    const startDate = parseDatetimeLocalWib(schedule.startAt)
    if (!startDate) {
      nextErrors.schedule.startAt = 'Tanggal & jam mulai berlaku wajib diisi.'
    }
    if (schedule.endAt) {
      const endDate = parseDatetimeLocalWib(schedule.endAt)
      if (!endDate) {
        nextErrors.schedule.endAt = 'Tanggal berakhir tidak valid.'
      } else if (startDate && endDate.getTime() <= startDate.getTime()) {
        nextErrors.schedule.endAt = 'Waktu berakhir harus lebih lambat dari waktu mulai.'
      }
    }

    const startTimeNorm = normalizeTimeValue(schedule.startTime)
    const endTimeNorm = normalizeTimeValue(schedule.endTime)
    if (Boolean(startTimeNorm) !== Boolean(endTimeNorm)) {
      nextErrors.schedule.time = 'Jam mulai dan jam selesai wajib diisi berpasangan.'
    }

    const validItems: PromoPackageItemInputDto[] = []
    if (items.length === 0) {
      nextErrors.items = 'Paket wajib memiliki minimal satu produk komponen.'
    } else {
      const seenProd = new Set<string>()
      for (const row of items) {
        if (!row.product_id) {
          nextErrors.items = 'Pilih produk pada setiap baris komponen atau hapus baris kosong.'
          continue
        }
        if (!isCatalogLoading && !productById.has(row.product_id)) {
          nextErrors.items =
            'Terdapat produk komponen yang tidak berada di outlet terpilih. Hapus item tersebut atau pilih kembali outlet pemiliknya sebelum menyimpan.'
          continue
        }
        const parsedQty = parseLocalizedInt(row.qty)
        if (parsedQty === null || Number.isNaN(parsedQty) || parsedQty < 1) {
          nextErrors.itemQtyByKey[row.key] = 'Qty minimal 1.'
          continue
        }
        if (seenProd.has(row.product_id)) {
          nextErrors.items = 'Produk dalam satu paket tidak boleh duplikat.'
          continue
        }
        seenProd.add(row.product_id)
        validItems.push({ product_id: row.product_id, qty: parsedQty })
      }
    }

    const hasErrors = Boolean(
      nextErrors.name ||
        nextErrors.price ||
        nextErrors.category ||
        nextErrors.items ||
        Object.keys(nextErrors.itemQtyByKey).length > 0 ||
        nextErrors.schedule.outlets ||
        nextErrors.schedule.startAt ||
        nextErrors.schedule.endAt ||
        nextErrors.schedule.time ||
        validItems.length === 0,
    )

    setErrors(nextErrors)
    if (hasErrors || priceNum === null || Number.isNaN(priceNum)) {
      toast.error('Periksa kembali isian formulir yang ditandai.')
      return
    }

    try {
      let finalImageUrl = imageUrl.trim() || null
      if (imageFile) {
        setIsUploadingImage(true)
        try {
          finalImageUrl = await uploadImage(imageFile, {
            purpose: 'products',
            outletId: catalogOutletIds[0] ?? activeOutletId ?? undefined,
          })
        } finally {
          setIsUploadingImage(false)
        }
      }

      const payload = {
        name: name.trim(),
        price_minor: toMinor(priceNum),
        image_url: finalImageUrl,
        category_id: categoryId || null,
        start_at: fromDatetimeLocalValue(schedule.startAt),
        end_at: schedule.endAt ? fromDatetimeLocalValue(schedule.endAt) : null,
        active_days: schedule.activeDays,
        start_time: startTimeNorm || null,
        end_time: endTimeNorm || null,
        outlet_ids: schedule.allOutlets ? [] : schedule.outletIds,
        items: validItems,
      }

      if (editing) {
        await updatePackage.mutateAsync({ id: editing.id, input: payload })
        toast.success('Paket promo diperbarui.')
      } else {
        await createPackage.mutateAsync(payload)
        toast.success('Paket promo berhasil dibuat.')
      }
      router.push('/admin/promo-packages')
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan paket promo')
    }
  }

  const busy = createPackage.isPending || updatePackage.isPending || isUploadingImage
  const allProductsAdded =
    !isCatalogLoading &&
    catalog.products.length > 0 &&
    catalog.products.every((p) => usedProductIds.has(p.id))

  const selectedOutletLabel = schedule.allOutlets
    ? `Semua Outlet (${outlets.length})`
    : schedule.outletIds.length > 0
      ? outlets
          .filter((o) => schedule.outletIds.includes(o.id))
          .map((o) => o.name)
          .join(', ')
      : 'Belum dipilih'

  const selectedCategoryName = categoryId
    ? (categoryById.get(categoryId)?.displayName ?? `Kategori (${categoryId.slice(0, 8)})`)
    : 'Tanpa Kategori'

  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/promo-packages"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Paket
        </Link>

        <PageHeader
          title={editing ? `Edit Paket - ${editing.name}` : 'Buat Paket Bundling'}
          description="Gabungkan beberapa produk menjadi satu menu paket dengan pemotongan stok komponen otomatis."
          action={
            editing ? (
              <Badge tone={editing.status === 'ACTIVE' ? 'success' : 'neutral'}>
                {editing.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
              </Badge>
            ) : null
          }
        />
      </div>

      {locked ? <PromoPlanGateBanner planName={planName} /> : null}

      <form
        id="package-form"
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
      >
        <div className="flex flex-col gap-5 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Info Utama</CardTitle>
              <CardDescription>Nama paket, harga jual tetap, kategori, dan foto menu.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama Paket" htmlFor="pkg-name" required error={errors.name}>
                <Input
                  id="pkg-name"
                  value={name}
                  maxLength={100}
                  disabled={locked}
                  invalid={Boolean(errors.name)}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (errors.name) setErrors((p) => ({ ...p, name: undefined }))
                  }}
                  placeholder="Mis. Paket Hemat Berdua"
                  required
                />
              </Field>

              <Field label="Harga Paket (Rp)" htmlFor="pkg-price" required error={errors.price}>
                <NumericInput
                  id="pkg-price"
                  value={price}
                  disabled={locked}
                  invalid={Boolean(errors.price)}
                  onChange={(e) => {
                    setPrice(e.target.value)
                    if (errors.price) setErrors((p) => ({ ...p, price: undefined }))
                  }}
                  placeholder="45000"
                  required
                />
              </Field>

              <Field
                label="Kategori Menu (Opsional)"
                htmlFor="pkg-category"
                className="sm:col-span-2"
                error={errors.category}
                hint={
                  categoryId && !isCatalogLoading && !categoryById.has(categoryId) && !errors.category
                    ? 'Kategori ini tidak berada di outlet terpilih. Pilih "Tanpa Kategori", ganti kategori, atau pilih kembali outlet pemiliknya sebelum menyimpan.'
                    : undefined
                }
              >
                <Select
                  id="pkg-category"
                  value={categoryId}
                  disabled={locked}
                  invalid={Boolean(errors.category)}
                  onChange={(e) => {
                    setCategoryId(e.target.value)
                    if (errors.category) setErrors((p) => ({ ...p, category: undefined }))
                  }}
                >
                  <option value="">Tanpa Kategori</option>
                  {categoryId && !categoryById.has(categoryId) ? (
                    <option value={categoryId}>
                      {isCatalogLoading
                        ? `Memuat kategori (${categoryId.slice(0, 8)})…`
                        : `Kategori tersimpan (${categoryId.slice(0, 8)})`}
                    </option>
                  ) : null}
                  {catalog.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Foto Paket (Opsional)" htmlFor="pkg-image" className="sm:col-span-2">
                <ImageUploader
                  value={imageUrl}
                  onChange={setImageUrl}
                  file={imageFile}
                  onFileChange={setImageFile}
                  purpose="products"
                  outletId={catalogOutletIds[0] ?? activeOutletId ?? undefined}
                  previewSize="sm"
                  disabled={locked || busy}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-1">
                <CardTitle>Isi Paket (Komponen Produk)</CardTitle>
                <CardDescription>
                  Stok bahan baku dari seluruh komponen produk akan dipotong otomatis saat paket terjual.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="neutral"
                disabled={locked || isCatalogLoading || allProductsAdded}
                onClick={addItemRow}
              >
                <Plus className="size-4" aria-hidden="true" /> Tambah Item
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {isCatalogLoading ? (
                <p className="text-pos-xs text-fg-muted">
                  Memuat katalog produk dari outlet terpilih…
                </p>
              ) : catalogOutletIds.length === 0 ? (
                <Banner tone="warning">
                  Pilih minimal satu outlet pada bagian Jadwal & Outlet untuk menampilkan produk.
                </Banner>
              ) : catalog.products.length === 0 ? (
                <Banner tone="warning">
                  Belum ada produk tersedia pada outlet terpilih. Tambahkan produk terlebih dahulu atau
                  pilih outlet lain.
                </Banner>
              ) : null}

              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-strong p-4 text-center text-pos-sm text-fg-muted">
                  Belum ada komponen produk. Klik &quot;Tambah Item&quot; untuk menyusun isi paket.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {items.map((row) => {
                    const product = productById.get(row.product_id)
                    const parsedQty = parseLocalizedInt(row.qty)
                    const subtotalMinor =
                      product && parsedQty !== null && Number.isFinite(parsedQty) && parsedQty >= 1
                        ? product.price_minor * parsedQty
                        : null
                    const qtyError = errors.itemQtyByKey[row.key]
                    const isMissingFromCatalog =
                      Boolean(row.product_id) && !isCatalogLoading && !productById.has(row.product_id)

                    return (
                      <div
                        key={row.key}
                        className="flex flex-col gap-1.5 rounded-lg border border-border bg-bg-muted/40 p-2.5"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                          <Select
                            className="sm:col-span-6"
                            aria-label="Produk komponen"
                            value={row.product_id}
                            disabled={locked}
                            onChange={(e) => {
                              setItems((prev) =>
                                prev.map((it) =>
                                  it.key === row.key ? { ...it, product_id: e.target.value } : it,
                                ),
                              )
                              if (errors.items) setErrors((p) => ({ ...p, items: undefined }))
                            }}
                          >
                            <option value="">-- Pilih Produk --</option>
                            {row.product_id && !productById.has(row.product_id) ? (
                              <option value={row.product_id}>
                                {isCatalogLoading
                                  ? `Memuat produk (${row.product_id.slice(0, 8)})…`
                                  : `Produk tersimpan (${row.product_id.slice(0, 8)})`}
                              </option>
                            ) : null}
                            {catalog.products
                              .filter((p) => p.id === row.product_id || !usedProductIds.has(p.id))
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.displayName}
                                </option>
                              ))}
                          </Select>

                          <NumericInput
                            className="sm:col-span-2"
                            aria-label="Qty komponen"
                            value={row.qty}
                            disabled={locked}
                            invalid={Boolean(qtyError)}
                            placeholder="Qty"
                            onChange={(e) => {
                              const val = e.target.value
                              setItems((prev) =>
                                prev.map((it) => (it.key === row.key ? { ...it, qty: val } : it)),
                              )
                              if (qtyError) {
                                setErrors((p) => {
                                  const nextMap = { ...p.itemQtyByKey }
                                  delete nextMap[row.key]
                                  return { ...p, itemQtyByKey: nextMap }
                                })
                              }
                            }}
                            onBlur={() => validateItemQtyBlur(row.key, row.qty)}
                          />

                          <div className="flex items-center justify-between gap-2 px-1 text-pos-xs sm:col-span-3 sm:justify-end">
                            <span className="text-fg-muted sm:hidden">Subtotal normal:</span>
                            {subtotalMinor !== null ? (
                              <Money minor={subtotalMinor} size="sm" tone="muted" />
                            ) : (
                              <span className="text-fg-subtle">—</span>
                            )}
                          </div>

                          <div className="flex justify-end sm:col-span-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={locked}
                              onClick={() => {
                                setItems((prev) => prev.filter((it) => it.key !== row.key))
                                setErrors((p) => {
                                  const nextMap = { ...p.itemQtyByKey }
                                  delete nextMap[row.key]
                                  return { ...p, itemQtyByKey: nextMap }
                                })
                              }}
                              aria-label="Hapus item"
                            >
                              <Trash2 className="size-4 text-danger" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        {qtyError ? (
                          <p role="alert" className="text-pos-xs text-danger">
                            ⚠ {qtyError}
                          </p>
                        ) : null}

                        {isMissingFromCatalog ? (
                          <p role="alert" className="text-pos-xs text-danger">
                            ⚠ Produk ini tidak berada di outlet terpilih. Hapus komponen ini atau
                            pilih kembali outlet pemiliknya sebelum menyimpan.
                          </p>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              )}

              {allProductsAdded ? (
                <p className="text-pos-xs text-fg-muted">
                  Semua produk tersedia sudah ditambahkan ke paket.
                </p>
              ) : null}

              {errors.items ? (
                <p role="alert" className="flex items-start gap-1 text-pos-xs text-danger">
                  <span aria-hidden="true">⚠</span>
                  <span>{errors.items}</span>
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Jadwal & Batasan Outlet</CardTitle>
              <CardDescription>Tentukan outlet dan periode ketersediaan paket.</CardDescription>
            </CardHeader>
            <CardContent>
              <PromoScheduleFields
                idPrefix="pkg"
                outlets={outlets}
                state={schedule}
                disabled={locked}
                errors={errors.schedule}
                onChange={(next) => {
                  setSchedule(next)
                  setErrors((p) => ({ ...p, schedule: {} }))
                }}
              />
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-6">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan Paket</CardTitle>
              <CardDescription>Pratinjau harga & komposisi sebelum disimpan.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-pos-sm">
              <div className="flex flex-col gap-1 rounded-lg border border-border bg-bg-muted/40 p-3">
                <span className="text-pos-xs uppercase tracking-wide text-fg-muted">Paket</span>
                <span className="font-semibold text-fg">{name.trim() || 'Nama belum diisi'}</span>
                <span className="text-pos-xs text-fg-muted">{selectedCategoryName}</span>
              </div>

              <SummaryRow
                label="Harga Paket"
                value={<Money minor={previewPriceMinor} size="sm" />}
              />
              <SummaryRow
                label="Nilai Normal Komponen"
                value={
                  componentNormalMinor > 0 ? (
                    <Money minor={componentNormalMinor} size="sm" tone="muted" />
                  ) : (
                    '—'
                  )
                }
              />
              {componentNormalMinor > 0 ? (
                <SummaryRow
                  label="Selisih / Hemat"
                  value={
                    savingsMinor >= 0 ? (
                      <Money minor={savingsMinor} size="sm" tone="success" />
                    ) : (
                      <span className="text-warning-text">
                        +<Money minor={Math.abs(savingsMinor)} size="sm" /> di atas normal
                      </span>
                    )
                  }
                />
              ) : null}

              <SummaryRow
                label="Komponen"
                value={`${items.filter((i) => i.product_id).length} produk`}
              />
              <SummaryRow label="Outlet" value={selectedOutletLabel} />
              <SummaryRow
                label="Mulai"
                value={(() => {
                  const d = parseDatetimeLocalWib(schedule.startAt)
                  return d ? formatPromoDateTimeId(d.toISOString()) : '—'
                })()}
              />
              <SummaryRow
                label="Berakhir"
                value={(() => {
                  const d = parseDatetimeLocalWib(schedule.endAt)
                  return d ? formatPromoDateTimeId(d.toISOString()) : 'Tanpa batas'
                })()}
              />
              <SummaryRow label="Hari Aktif" value={formatActiveDays(schedule.activeDays)} />
              <SummaryRow
                label="Jam Aktif"
                value={
                  schedule.startTime && schedule.endTime
                    ? `${schedule.startTime} - ${schedule.endTime} WIB`
                    : 'Sepanjang hari'
                }
              />
            </CardContent>
            <CardFooter className="flex-col items-stretch gap-2">
              <Button type="submit" variant="primary" block disabled={busy || locked}>
                {isUploadingImage
                  ? 'Mengunggah gambar…'
                  : busy
                    ? 'Menyimpan…'
                    : editing
                      ? 'Simpan Perubahan'
                      : 'Buat Paket'}
              </Button>
              <Link
                href="/admin/promo-packages"
                className={buttonVariants({ variant: 'neutral', block: true })}
              >
                Batal
              </Link>
            </CardFooter>
          </Card>
        </div>
      </form>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
      <span className="text-pos-xs text-fg-muted">{label}</span>
      <span className="text-right text-pos-xs font-medium text-fg">{value}</span>
    </div>
  )
}
