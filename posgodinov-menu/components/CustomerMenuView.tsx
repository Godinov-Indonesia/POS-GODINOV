'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'sonner'

import { checkoutPublicOrder, formatIDR, resolvePublicMenu } from '@/lib/api'
import { useCartStore } from '@/lib/cart-store'
import type { CreatePublicMenuOrderRequest, MenuOrderPaymentMethod } from '@/lib/types'

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `menu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

type Props = {
  tenant: string
  outletCode: string
  tableCode: string
  sig: string
}

export function CustomerMenuView({ tenant, outletCode, tableCode, sig }: Props) {
  const router = useRouter()
  const scopeKey = `${tenant}:${outletCode}:${tableCode}`

  const { carts, addItem, decrementItem, setItemNotes, clearCart } = useCartStore()
  const cartItems = React.useMemo(() => carts[scopeKey] ?? [], [carts, scopeKey])

  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL')
  const [searchQuery, setSearchQuery] = React.useState('')
  const [isCheckoutOpen, setIsCheckoutOpen] = React.useState(false)

  const [customerName, setCustomerName] = React.useState('')
  const [orderNotes, setOrderNotes] = React.useState('')
  const [promoCode, setPromoCode] = React.useState('')
  const [paymentMethod, setPaymentMethod] = React.useState<MenuOrderPaymentMethod>('QRIS')

  const isSubmittingRef = React.useRef(false)
  const checkoutIdempotencyKeyRef = React.useRef<string | null>(null)

  const checkoutFingerprint = React.useMemo(
    () =>
      JSON.stringify({
        scopeKey,
        items: cartItems.map((it) => ({ key: it.key, qty: it.quantity, notes: it.notes })),
        paymentMethod,
        promoCode: promoCode.trim(),
        customerName: customerName.trim(),
        orderNotes: orderNotes.trim(),
      }),
    [scopeKey, cartItems, paymentMethod, promoCode, customerName, orderNotes],
  )

  React.useEffect(() => {
    checkoutIdempotencyKeyRef.current = null
  }, [checkoutFingerprint])

  const { data, isPending, error } = useQuery({
    queryKey: ['public-menu', tenant, outletCode, tableCode, sig],
    queryFn: () => resolvePublicMenu({ tenant, outlet: outletCode, table: tableCode, sig }),
    enabled: Boolean(tenant && outletCode && tableCode && sig),
  })

  const checkoutMut = useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: CreatePublicMenuOrderRequest
      idempotencyKey: string
    }) => checkoutPublicOrder(payload, idempotencyKey),
    onSuccess: (order) => {
      checkoutIdempotencyKeyRef.current = null
      clearCart(scopeKey)
      toast.success('Pesanan berhasil dikirim')
      router.push(`/order/${order.id}?tenant=${encodeURIComponent(tenant)}`)
    },
    onError: (err: Error) => {
      isSubmittingRef.current = false
      toast.error(err.message || 'Gagal membuat pesanan')
    },
  })

  const totalQty = cartItems.reduce((sum, it) => sum + it.quantity, 0)
  const subtotal = cartItems.reduce((sum, it) => sum + it.price * it.quantity, 0)

  const qtyByKey = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const item of cartItems) {
      map.set(item.key, item.quantity)
    }
    return map
  }, [cartItems])

  const filteredProducts = React.useMemo(() => {
    if (!data) return []
    const q = searchQuery.trim().toLowerCase()
    return data.products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category_id !== selectedCategory) return false
      if (q && !p.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [data, selectedCategory, searchQuery])

  if (!tenant || !tableCode || !sig) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <QrCode className="mb-3 size-12 text-slate-400" />
        <h1 className="text-lg font-semibold text-slate-900">Tautan QR Meja Tidak Lengkap</h1>
        <p className="mt-1 text-sm text-slate-600">
          Mohon pindai ulang QR Code yang tertera di meja outlet.
        </p>
      </div>
    )
  }

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-6 space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-10 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <AlertCircle className="mb-3 size-12 text-red-500" />
        <h1 className="text-lg font-semibold text-slate-900">Menu Tidak Dapat Dimuat</h1>
        <p className="mt-1 text-sm text-slate-600">
          {error instanceof Error ? error.message : 'QR meja tidak valid atau toko sedang tutup.'}
        </p>
      </div>
    )
  }

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingRef.current || checkoutMut.isPending) return
    if (!customerName.trim()) {
      toast.error('Masukkan nama Anda terlebih dahulu')
      return
    }
    if (!cartItems.length) return

    isSubmittingRef.current = true
    if (!checkoutIdempotencyKeyRef.current) {
      checkoutIdempotencyKeyRef.current = generateIdempotencyKey()
    }

    const effectiveMethod =
      paymentMethod === 'PAY_AT_COUNTER' && !data.outlet.menu_pay_at_counter_enabled
        ? 'QRIS'
        : paymentMethod

    checkoutMut.mutate({
      idempotencyKey: checkoutIdempotencyKeyRef.current,
      payload: {
        tenant,
        serial_outlet: data.outlet.serial_outlet,
        table_code: data.table.table_code,
        sig,
        customer_name: customerName.trim(),
        notes: orderNotes.trim(),
        payment_method: effectiveMethod,
        promo_code: promoCode.trim() || undefined,
        items: cartItems.map((it) => ({
          product_id: it.productId,
          package_id: it.packageId,
          quantity: it.quantity,
          notes: it.notes,
        })),
      },
    })
  }

  const autoPromos = data.promos.filter((p) => !p.has_code)
  const hasCodePromos = data.promos.some((p) => p.has_code)

  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg bg-slate-50 pb-28">
      {/* Header Outlet & Nomor Meja Otomatis */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 pt-4 pb-3 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-blue-600">
              <Store className="size-3.5 shrink-0" />
              <span className="truncate">{data.business.name}</span>
            </div>
            <h1 className="mt-0.5 truncate text-lg font-bold text-slate-900">
              {data.outlet.name}
            </h1>
            {data.outlet.address && (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                <MapPin className="size-3 shrink-0" />
                {data.outlet.address}
              </p>
            )}
          </div>
          <div className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-right text-white">
            <span className="block text-[10px] uppercase tracking-wider text-slate-300">
              Nomor Meja
            </span>
            <span className="text-sm font-bold">{data.table.label}</span>
          </div>
        </div>

        {/* Search */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu favorit Anda..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Category Tabs */}
        <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
              selectedCategory === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua
          </button>
          {data.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </header>

      <main className="space-y-5 px-4 pt-4">
        {/* Promo Strip */}
        {autoPromos.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <Tag className="size-3.5 text-amber-600" />
              Promo Aktif Outlet (Otomatis saat checkout)
            </div>
            <p className="mt-0.5 text-amber-800">{autoPromos.map((p) => p.name).join(' · ')}</p>
          </div>
        )}

        {/* Paket Bundling */}
        {data.packages.length > 0 && selectedCategory === 'ALL' && !searchQuery.trim() && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Paket Hemat</h2>
            </div>
            <div className="space-y-2.5">
              {data.packages.map((pkg) => {
                const key = `pkg:${pkg.id}`
                const qty = qtyByKey.get(key) ?? 0
                return (
                  <div
                    key={pkg.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{pkg.name}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {pkg.items.map((it) => `${it.qty}x ${it.name}`).join(', ')}
                      </p>
                      <p className="mt-1.5 text-sm font-bold text-blue-600">
                        {formatIDR(pkg.price)}
                      </p>
                    </div>
                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          addItem(scopeKey, {
                            key,
                            packageId: pkg.id,
                            name: pkg.name,
                            price: pkg.price,
                            imageUrl: pkg.image_url,
                          })
                        }
                        className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white active:scale-95"
                      >
                        + Tambah
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => decrementItem(scopeKey, key)}
                          className="rounded-lg p-1 text-slate-700 hover:bg-slate-200"
                        >
                          <Minus className="size-4" />
                        </button>
                        <span className="min-w-[1.25rem] text-center text-sm font-bold">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            addItem(scopeKey, {
                              key,
                              packageId: pkg.id,
                              name: pkg.name,
                              price: pkg.price,
                              imageUrl: pkg.image_url,
                            })
                          }
                          className="rounded-lg bg-blue-600 p-1 text-white"
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Daftar Produk */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">Daftar Menu</h2>
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Menu tidak ditemukan.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map((prod) => {
                const key = `prod:${prod.id}`
                const qty = qtyByKey.get(key) ?? 0
                return (
                  <div
                    key={prod.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      {prod.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                          Tanpa Foto
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">
                          {prod.name}
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {formatIDR(prod.price)}
                        </p>
                      </div>
                      <div className="mt-3">
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              addItem(scopeKey, {
                                key,
                                productId: prod.id,
                                name: prod.name,
                                price: prod.price,
                                imageUrl: prod.image_url,
                              })
                            }
                            className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95"
                          >
                            + Pesan
                          </button>
                        ) : (
                          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2 py-1">
                            <button
                              type="button"
                              onClick={() => decrementItem(scopeKey, key)}
                              className="rounded-lg p-1 text-slate-700 hover:bg-slate-200"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="text-sm font-bold text-slate-900">{qty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                addItem(scopeKey, {
                                  key,
                                  productId: prod.id,
                                  name: prod.name,
                                  price: prod.price,
                                  imageUrl: prod.image_url,
                                })
                              }
                              className="rounded-lg bg-slate-900 p-1 text-white"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <footer className="mt-8 flex items-center justify-center gap-2 border-t border-slate-200/80 pt-5 text-xs text-slate-500">
          <span>Powered by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/godinov-menu-lockup-light.svg"
            alt="Godinov Menu"
            className="h-5 w-auto object-contain opacity-90"
          />
        </footer>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {totalQty > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-4 pb-4">
          <button
            type="button"
            onClick={() => setIsCheckoutOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-slate-900 px-4 py-3.5 text-white shadow-lg active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="relative rounded-xl bg-blue-600 p-2">
                <ShoppingBag className="size-5" />
                <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-red-600 text-[11px] font-bold">
                  {totalQty}
                </span>
              </div>
              <div className="text-left">
                <p className="text-xs text-slate-300">Meja: {data.table.label}</p>
                <p className="text-sm font-bold">{formatIDR(subtotal)}</p>
              </div>
            </div>
            <span className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold">
              Lanjut Bayar →
            </span>
          </button>
        </div>
      )}

      {/* Checkout Drawer Modal */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Konfirmasi Pesanan</h3>
                <p className="text-xs text-slate-500">
                  {data.outlet.name} · {data.table.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="mt-4 space-y-4">
              {/* Item list */}
              <div className="space-y-3">
                {cartItems.map((it) => (
                  <div key={it.key} className="rounded-xl border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{it.name}</p>
                        <p className="text-xs text-slate-500">
                          {it.quantity} x {formatIDR(it.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => decrementItem(scopeKey, it.key)}
                          className="rounded-lg border border-slate-200 p-1"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="text-xs font-bold">{it.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            addItem(scopeKey, {
                              key: it.key,
                              productId: it.productId,
                              packageId: it.packageId,
                              name: it.name,
                              price: it.price,
                              imageUrl: it.imageUrl,
                            })
                          }
                          className="rounded-lg border border-slate-200 p-1"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={it.notes}
                      onChange={(e) => setItemNotes(scopeKey, it.key, e.target.value)}
                      placeholder="Catatan item (mis. sedikit es / pedas)"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Nama Pemesan (Wajib) */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Anda <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nomor Meja
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={data.table.label}
                    className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700"
                  />
                </div>
                {hasCodePromos && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kode Voucher Promo
                    </label>
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Opsional"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan Tambahan
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Permintaan khusus ke dapur (opsional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Pilih Metode Pembayaran
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('QRIS')}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                      paymentMethod === 'QRIS'
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2
                      className={`mt-0.5 size-4 shrink-0 ${
                        paymentMethod === 'QRIS' ? 'text-blue-600' : 'text-slate-300'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">QRIS Instan</p>
                      <p className="text-[11px] text-slate-500">
                        Scan QRIS langsung, otomatis masuk dapur
                      </p>
                    </div>
                  </button>

                  {data.outlet.menu_pay_at_counter_enabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('PAY_AT_COUNTER')}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        paymentMethod === 'PAY_AT_COUNTER'
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <CheckCircle2
                        className={`mt-0.5 size-4 shrink-0 ${
                          paymentMethod === 'PAY_AT_COUNTER' ? 'text-blue-600' : 'text-slate-300'
                        }`}
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900">Bayar di Kasir</p>
                        <p className="text-[11px] text-slate-500">
                          Tunai / EDC / QRIS lewat kasir outlet
                        </p>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-slate-600">Estimasi Subtotal</span>
                  <span className="text-base font-bold text-slate-900">{formatIDR(subtotal)}</span>
                </div>
                <button
                  type="submit"
                  disabled={checkoutMut.isPending || checkoutMut.isSuccess}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {checkoutMut.isPending || checkoutMut.isSuccess
                    ? 'Memproses Pesanan...'
                    : paymentMethod === 'QRIS'
                      ? 'Bayar Sekarang via QRIS'
                      : 'Kirim Pesanan & Bayar di Kasir'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
