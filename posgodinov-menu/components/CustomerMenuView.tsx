'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowRight,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'sonner'

import { checkoutPublicOrder, formatIDR, resolvePublicMenu } from '@/lib/api'
import { useCartStore } from '@/lib/cart-store'
import type {
  CreatePublicMenuOrderRequest,
  MenuOrderPaymentMethod,
  PublicPackageDTO,
} from '@/lib/types'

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
  const [promoModalPkg, setPromoModalPkg] = React.useState<PublicPackageDTO | null>(null)

  const [customerName, setCustomerName] = React.useState('')
  const [orderNotes, setOrderNotes] = React.useState('')
  const [promoCode, setPromoCode] = React.useState('')
  const [appliedVoucherCode, setAppliedVoucherCode] = React.useState('')
  const [paymentMethod, setPaymentMethod] = React.useState<MenuOrderPaymentMethod>('QRIS')

  const isSubmittingRef = React.useRef(false)
  const checkoutIdempotencyKeyRef = React.useRef<string | null>(null)

  const checkoutFingerprint = React.useMemo(
    () =>
      JSON.stringify({
        scopeKey,
        items: cartItems.map((it) => ({ key: it.key, qty: it.quantity, notes: it.notes })),
        paymentMethod,
        promoCode: (appliedVoucherCode || promoCode).trim(),
        customerName: customerName.trim(),
        orderNotes: orderNotes.trim(),
      }),
    [scopeKey, cartItems, paymentMethod, promoCode, appliedVoucherCode, customerName, orderNotes],
  )

  React.useEffect(() => {
    checkoutIdempotencyKeyRef.current = null
  }, [checkoutFingerprint])

  const { data, isPending, error } = useQuery({
    queryKey: ['public-menu', tenant, outletCode, tableCode, sig],
    queryFn: () => resolvePublicMenu({ tenant, outlet: outletCode, table: tableCode, sig }),
    enabled: Boolean(tenant && outletCode && tableCode && sig),
  })

  // Welcome Promo Bundling Popup — tampil 1× per sesi browser jika ada paket aktif berposter
  React.useEffect(() => {
    if (!data || !data.packages.length || typeof window === 'undefined') return
    const featured = data.packages.find((p) => Boolean(p.image_url?.trim()))
    if (!featured) return
    const storageKey = `godinov-menu-promo-seen:${scopeKey}`
    try {
      if (window.sessionStorage.getItem(storageKey)) return
    } catch {
      return
    }
    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(storageKey, '1')
      } catch {
        // Abaikan jika sessionStorage diblokir private mode
      }
      setPromoModalPkg(featured)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [data, scopeKey])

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
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F7F9FB] px-6 text-center shadow-sm">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#004AC6]">
          <QrCode className="size-7" />
        </div>
        <h1 className="text-lg font-bold text-[#0F172A]">Tautan QR Meja Tidak Lengkap</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
          Mohon pindai ulang QR Code yang tertera di meja outlet.
        </p>
      </div>
    )
  }

  if (isPending) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-[430px] bg-[#F7F9FB] shadow-sm">
        <div className="h-36 w-full animate-pulse bg-slate-200" />
        <div className="-mt-6 space-y-4 px-4">
          <div className="h-36 animate-pulse rounded-3xl bg-white shadow-sm" />
          <div className="h-24 animate-pulse rounded-3xl bg-white shadow-sm" />
          <div className="grid grid-cols-2 gap-3.5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-3xl bg-white shadow-sm" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F7F9FB] px-6 text-center shadow-sm">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
          <AlertCircle className="size-7" />
        </div>
        <h1 className="text-lg font-bold text-[#0F172A]">Menu Tidak Dapat Dimuat</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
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

    const finalPromoCode = (appliedVoucherCode || promoCode).trim()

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
        promo_code: finalPromoCode || undefined,
        items: cartItems.map((it) => ({
          product_id: it.productId,
          package_id: it.packageId,
          quantity: it.quantity,
          notes: it.notes,
        })),
      },
    })
  }

  const handleApplyVoucher = () => {
    const cleaned = promoCode.trim().toUpperCase()
    if (!cleaned) {
      setAppliedVoucherCode('')
      toast.info('Masukkan kode voucher promo terlebih dahulu')
      return
    }
    setPromoCode(cleaned)
    setAppliedVoucherCode(cleaned)
    toast.success(`Kode voucher ${cleaned} akan diterapkan saat checkout`)
  }

  const handleOrderPackageFromPopup = (pkg: PublicPackageDTO) => {
    addItem(scopeKey, {
      key: `pkg:${pkg.id}`,
      packageId: pkg.id,
      name: pkg.name,
      price: pkg.price,
      imageUrl: pkg.image_url,
    })
    setPromoModalPkg(null)
    toast.success(`${pkg.name} ditambahkan ke keranjang`)
  }

  const coverImageUrl = data.outlet_cover_url?.trim() || data.outlet.cover_image_url?.trim() || ''
  const autoPromos = data.promos.filter((p) => !p.has_code)
  const hasCodePromos = data.promos.some((p) => p.has_code)

  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-[430px] bg-[#F7F9FB] pb-28 text-[#0F172A] shadow-sm">
      {/* 1. Dynamic Store Cover Banner */}
      <div className="relative h-36 w-full overflow-hidden bg-[#0F172A]">
        {coverImageUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverImageUrl}
              alt={data.outlet.name}
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/60 via-[#0F172A]/20 to-[#0F172A]/70" />
          </>
        ) : (
          <div
            className="h-full w-full"
            style={{
              background:
                'linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #004AC6 100%)',
            }}
          />
        )}

        {/* Single Status Pill (no hardcoded hours, no duplicate Meja pill) */}
        <div className="absolute inset-x-4 top-4 flex items-center justify-start">
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0F172A]/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs">
            <span className="size-2 shrink-0 rounded-full bg-[#059669]" />
            Menerima Pesanan
          </span>
        </div>
      </div>

      {/* Main Content Stack */}
      <main className="flex flex-col gap-5 px-4">
        {/* Overlapping White Header Card (Outlet Info + 1 Meja Pill + Search + Categories) */}
        <section className="relative z-10 -mt-6 flex flex-col gap-3.5 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#2563EB]">
                <Store className="size-3.5 shrink-0" />
                <span className="truncate">{data.business.name}</span>
              </div>
              <h1 className="mt-0.5 truncate text-[19px] font-bold leading-snug tracking-[-0.02em] text-[#0F172A]">
                {data.outlet.name}
              </h1>
              {data.outlet.address && (
                <p className="mt-0.5 flex items-center gap-1 text-xs leading-normal text-[#64748B]">
                  <MapPin className="size-3 shrink-0 text-[#94A3B8]" />
                  <span className="truncate">{data.outlet.address}</span>
                </p>
              )}
            </div>

            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-bold text-[#004AC6]">
              {data.table.label}
            </span>
          </div>

          {/* Soft Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kopi, teh, atau menu favorit..."
              className="h-11 w-full rounded-2xl bg-[#F1F5F9] pr-4 pl-10 text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#004AC6]/25"
            />
          </div>

          {/* Horizontal Category Pills */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === 'ALL'
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F7F9FB]'
              }`}
            >
              Semua
            </button>
            {data.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.id
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F7F9FB]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Auto Promo Banner (if active) */}
        {autoPromos.length > 0 && (
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
            <div className="flex items-center gap-1.5 font-bold text-[#B45309]">
              <Tag className="size-3.5 shrink-0" />
              <span>Promo Aktif Outlet (Otomatis saat checkout)</span>
            </div>
            <p className="mt-0.5 leading-relaxed text-[#92400E]">
              {autoPromos.map((p) => p.name).join(' · ')}
            </p>
          </div>
        )}

        {/* Section: Paket Hemat (Compact Horizontal Cards — Opsi 1) */}
        {data.packages.length > 0 && selectedCategory === 'ALL' && !searchQuery.trim() && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="flex items-center gap-1.5 text-[15px] font-bold tracking-[-0.02em] text-[#0F172A]">
                <Sparkles className="size-4 shrink-0 text-[#004AC6]" />
                Paket Hemat
              </h2>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#004AC6]">
                PROMO HARI INI
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {data.packages.map((pkg) => {
                const key = `pkg:${pkg.id}`
                const qty = qtyByKey.get(key) ?? 0
                return (
                  <div
                    key={pkg.id}
                    className="flex items-center gap-3.5 rounded-3xl border border-[#DBEAFE] bg-white p-3.5 shadow-xs"
                  >
                    {/* Clickable Thumbnail -> opens Promo Poster Popup */}
                    <button
                      type="button"
                      onClick={() => {
                        if (pkg.image_url?.trim()) setPromoModalPkg(pkg)
                      }}
                      className={`relative size-20 shrink-0 overflow-hidden rounded-xl bg-[#EFF6FF] ${
                        pkg.image_url?.trim() ? 'cursor-pointer' : 'cursor-default'
                      }`}
                      aria-label={`Lihat promo ${pkg.name}`}
                    >
                      {pkg.image_url?.trim() ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={pkg.image_url}
                          alt={pkg.name}
                          className="h-full w-full object-cover object-center"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#004AC6]">
                          <Sparkles className="size-6" />
                        </div>
                      )}
                      <span className="absolute top-1 left-1 whitespace-nowrap rounded bg-[#004AC6] px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-wider text-white">
                        HEMAT
                      </span>
                    </button>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                      <div>
                        <h3 className="truncate text-[14px] font-bold leading-snug text-[#0F172A]">
                          {pkg.name}
                        </h3>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-normal text-[#64748B]">
                          {pkg.items.map((it) => `${it.qty}× ${it.name}`).join(' + ')}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="tnum shrink-0 whitespace-nowrap font-mono text-[15px] font-bold text-[#0F172A]">
                          {formatIDR(pkg.price)}
                        </span>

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
                            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#004AC6] px-3 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#003EA8] active:scale-95"
                          >
                            <Plus className="size-3.5 shrink-0" strokeWidth={2.5} />
                            Tambah
                          </button>
                        ) : (
                          <div className="flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#0F172A] px-2.5 text-white shadow-xs">
                            <button
                              type="button"
                              onClick={() => decrementItem(scopeKey, key)}
                              className="p-0.5 text-white/90 hover:text-white"
                              aria-label="Kurangi paket"
                            >
                              <Minus className="size-3" strokeWidth={2.5} />
                            </button>
                            <span className="tnum min-w-[14px] text-center font-mono text-xs font-bold">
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
                              className="p-0.5 text-white/90 hover:text-white"
                              aria-label="Tambah paket"
                            >
                              <Plus className="size-3" strokeWidth={2.5} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {data.packages.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {data.packages.slice(0, 4).map((p, idx) => (
                  <span
                    key={p.id}
                    className={`h-1.5 rounded-full ${
                      idx === 0 ? 'w-5 bg-[#004AC6]' : 'w-1.5 bg-[#CBD5E1]'
                    }`}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Section: Daftar Menu (2-Column Fore-Style Grid) */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[#0F172A]">Daftar Menu</h2>
            <span className="tnum shrink-0 whitespace-nowrap font-mono text-[11px] text-[#64748B]">
              {filteredProducts.length} menu
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-sm text-[#64748B]">
              Menu tidak ditemukan.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5">
              {filteredProducts.map((prod) => {
                const key = `prod:${prod.id}`
                const qty = qtyByKey.get(key) ?? 0
                return (
                  <div
                    key={prod.id}
                    className="flex flex-col gap-2.5 overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-2.5 shadow-xs"
                  >
                    {/* 1:1 Square Product Photo + Floating Action */}
                    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F1F5F9]">
                      {prod.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[#94A3B8]">
                          <UtensilsCrossed className="size-6" />
                          <span className="text-[10px] font-medium">Tanpa Foto</span>
                        </div>
                      )}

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
                          aria-label={`Tambah ${prod.name}`}
                          className="absolute right-2 bottom-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#004AC6] text-white shadow-md transition hover:bg-[#003EA8] active:scale-95"
                        >
                          <Plus className="size-4.5" strokeWidth={2.5} />
                        </button>
                      ) : (
                        <div className="absolute right-2 bottom-2 flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#0F172A] px-2.5 text-white shadow-md">
                          <button
                            type="button"
                            onClick={() => decrementItem(scopeKey, key)}
                            aria-label={`Kurangi ${prod.name}`}
                            className="p-0.5 text-white/90 hover:text-white"
                          >
                            <Minus className="size-3" strokeWidth={2.5} />
                          </button>
                          <span className="tnum min-w-[14px] text-center font-mono text-xs font-bold">
                            {qty}
                          </span>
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
                            aria-label={`Tambah ${prod.name}`}
                            className="p-0.5 text-white/90 hover:text-white"
                          >
                            <Plus className="size-3" strokeWidth={2.5} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Product Title & Tabular Price */}
                    <div className="flex flex-1 flex-col justify-between gap-1.5 px-1 pb-1">
                      <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#0F172A]">
                        {prod.name}
                      </h3>
                      <p className="tnum shrink-0 whitespace-nowrap font-mono text-[13px] font-bold text-[#0F172A]">
                        {formatIDR(prod.price)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Powered by Footer (1-line aligned) */}
        <footer className="mt-4 flex items-center justify-center gap-2 whitespace-nowrap border-t border-[#E2E8F0] pt-5 pb-2 text-xs text-[#64748B]">
          <span className="shrink-0">Powered by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/godinov-menu-lockup-light.svg"
            alt="Godinov Menu"
            className="h-5 w-auto shrink-0 object-contain opacity-95"
          />
        </footer>
      </main>

      {/* Floating Dark Cart Bar */}
      {totalQty > 0 && (
        <button
          type="button"
          onClick={() => setIsCheckoutOpen(true)}
          className="fixed bottom-4 left-1/2 z-30 flex w-[calc(100%-32px)] max-w-[398px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-[#0F172A] p-3.5 text-white shadow-2xl transition active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#004AC6] px-2.5 py-1.5 font-mono text-xs font-bold text-white">
              <ShoppingBag className="size-3.5 shrink-0" />
              <span className="tnum">{totalQty} item</span>
            </span>
            <div className="flex flex-col text-left">
              <span className="text-[10px] font-medium leading-tight text-[#94A3B8]">
                Total Pesanan
              </span>
              <span className="tnum shrink-0 whitespace-nowrap font-mono text-[16px] font-bold leading-snug text-white">
                {formatIDR(subtotal)}
              </span>
            </div>
          </div>

          <span className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#004AC6] px-4 text-xs font-semibold text-white">
            Lanjut Bayar
            <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.5} />
          </span>
        </button>
      )}

      {/* Welcome Promo Bundling Popup Modal (full-screen backdrop blur) */}
      {promoModalPkg && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0F172A]/75 px-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Promo ${promoModalPkg.name}`}
        >
          <div className="flex w-full max-w-[330px] flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl">
            <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F1F5F9]">
              {promoModalPkg.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={promoModalPkg.image_url}
                  alt={promoModalPkg.name}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#EFF6FF] text-[#004AC6]">
                  <Sparkles className="size-12" />
                </div>
              )}
              <span className="absolute top-3.5 left-3.5 whitespace-nowrap rounded-full border border-white/30 bg-[#0F172A]/55 px-3 py-1 font-mono text-[10px] font-bold tracking-wider text-white backdrop-blur-md">
                PROMO HARI INI
              </span>
            </div>

            <div className="flex flex-col gap-3.5 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[17px] font-bold leading-snug tracking-[-0.02em] text-[#0F172A]">
                    {promoModalPkg.name}
                  </h2>
                  {promoModalPkg.items.length > 0 && (
                    <p className="mt-0.5 truncate text-[11px] leading-normal text-[#64748B]">
                      {promoModalPkg.items.map((it) => `${it.qty}× ${it.name}`).join(' + ')}
                    </p>
                  )}
                </div>
                <span className="tnum shrink-0 whitespace-nowrap font-mono text-[18px] font-bold text-[#004AC6]">
                  {formatIDR(promoModalPkg.price)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleOrderPackageFromPopup(promoModalPkg)}
                className="flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#004AC6] px-4 text-[14px] font-semibold text-white shadow-md transition hover:bg-[#003EA8] active:scale-[0.99]"
              >
                <span className="shrink-0 whitespace-nowrap">Pesan Paket Ini</span>
                <ArrowRight className="size-4 shrink-0" strokeWidth={2.5} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPromoModalPkg(null)}
            aria-label="Tutup promo"
            className="mt-5 flex size-11 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25"
          >
            <X className="size-5" strokeWidth={2.5} />
          </button>
        </div>
      )}

      {/* Checkout Bottom Sheet */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Pesanan"
        >
          <div className="flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl">
            {/* Drag Handle + Header */}
            <div className="flex justify-center pt-3">
              <div className="h-1 w-10 rounded-full bg-[#CBD5E1]" />
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 pt-3 pb-4">
              <div className="min-w-0">
                <h3 className="text-[18px] font-bold leading-snug tracking-[-0.02em] text-[#0F172A]">
                  Konfirmasi Pesanan
                </h3>
                <p className="mt-0.5 truncate text-xs text-[#64748B]">
                  {data.outlet.name} · {data.table.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                aria-label="Tutup keranjang"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
              >
                <X className="size-5" />
              </button>
            </div>

            <form
              onSubmit={handleCheckoutSubmit}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              {/* Scrollable Sheet Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                {/* Daftar Item Kompak */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
                      Pesanan Anda
                    </span>
                    <span className="tnum shrink-0 whitespace-nowrap rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#004AC6]">
                      {totalQty} item
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {cartItems.map((it) => (
                      <div
                        key={it.key}
                        className="flex flex-col gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="size-12 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                            {it.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={it.imageUrl}
                                alt={it.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                                <UtensilsCrossed className="size-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-bold text-[#0F172A]">
                              {it.name}
                            </p>
                            <p className="tnum mt-0.5 shrink-0 whitespace-nowrap font-mono text-[13px] font-bold text-[#004AC6]">
                              {formatIDR(it.price)}
                            </p>
                          </div>
                          <div className="flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#E2E8F0] bg-white px-2.5 shadow-xs">
                            <button
                              type="button"
                              onClick={() => decrementItem(scopeKey, it.key)}
                              aria-label="Kurangi"
                              className="p-0.5 text-[#475569] hover:text-[#0F172A]"
                            >
                              <Minus className="size-3" strokeWidth={2.5} />
                            </button>
                            <span className="tnum min-w-[14px] text-center font-mono text-xs font-bold text-[#0F172A]">
                              {it.quantity}
                            </span>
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
                              aria-label="Tambah"
                              className="p-0.5 text-[#004AC6] hover:text-[#003EA8]"
                            >
                              <Plus className="size-3" strokeWidth={2.5} />
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={it.notes}
                          onChange={(e) => setItemNotes(scopeKey, it.key, e.target.value)}
                          placeholder="Catatan: sedikit es, less sugar..."
                          className="h-9 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#004AC6] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                {/* Data Pemesan & Voucher */}
                <section className="space-y-3">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
                    Data Pemesan
                  </span>

                  <div className="flex items-end gap-2.5">
                    <div className="min-w-0 flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                        Nama Anda <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Contoh: Rifki"
                        className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#004AC6] focus:outline-none"
                      />
                    </div>

                    <div className="shrink-0">
                      <span className="mb-1.5 block text-xs font-semibold text-[#64748B]">Meja</span>
                      <div className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 text-xs font-bold text-[#004AC6]">
                        {data.table.label}
                      </div>
                    </div>
                  </div>

                  {/* Kode Voucher Promo */}
                  {hasCodePromos && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                        Kode Voucher Promo
                      </label>
                      <div className="flex h-11 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] pr-1.5 pl-3.5 focus-within:border-[#004AC6] focus-within:bg-white">
                        <Tag className="size-4 shrink-0 text-[#64748B]" />
                        <input
                          type="text"
                          value={promoCode}
                          onChange={(e) => {
                            setPromoCode(e.target.value.toUpperCase())
                            if (appliedVoucherCode) setAppliedVoucherCode('')
                          }}
                          placeholder="Masukkan kode promo (opsional)"
                          className="min-w-0 flex-1 bg-transparent font-mono text-xs uppercase text-[#0F172A] placeholder:font-sans placeholder:normal-case placeholder:text-[#94A3B8] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyVoucher}
                          className="h-8 shrink-0 whitespace-nowrap rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                        >
                          Pakai
                        </button>
                      </div>
                      {appliedVoucherCode && (
                        <p className="mt-1 text-[11px] font-medium text-[#047857]">
                          Voucher <span className="font-mono font-bold">{appliedVoucherCode}</span>{' '}
                          siap diterapkan saat pembayaran.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Catatan Tambahan */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                      Catatan Tambahan
                    </label>
                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Permintaan khusus ke dapur (opsional)"
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#004AC6] focus:bg-white focus:outline-none"
                    />
                  </div>
                </section>

                {/* Pilih Metode Pembayaran (2 Kartu Radio Tegas) */}
                <section className="space-y-2.5">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
                    Metode Pembayaran
                  </span>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('QRIS')}
                    className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left transition ${
                      paymentMethod === 'QRIS'
                        ? 'border-2 border-[#004AC6] bg-[#EFF6FF]/60'
                        : 'border border-[#E2E8F0] bg-white hover:bg-[#F7F9FB]'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                        paymentMethod === 'QRIS'
                          ? 'border-[#004AC6] bg-[#004AC6]'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {paymentMethod === 'QRIS' && (
                        <div className="size-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-bold text-[#0F172A]">
                          <QrCode className="size-4 shrink-0 text-[#004AC6]" />
                          QRIS Instan
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-[#004AC6] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                          Otomatis ke Dapur
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-normal text-[#475569]">
                        Scan QRIS langsung dari HP · GoPay, OVO, Dana, Mobile Banking
                      </p>
                    </div>
                  </button>

                  {data.outlet.menu_pay_at_counter_enabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('PAY_AT_COUNTER')}
                      className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left transition ${
                        paymentMethod === 'PAY_AT_COUNTER'
                          ? 'border-2 border-[#004AC6] bg-[#EFF6FF]/60'
                          : 'border border-[#E2E8F0] bg-white hover:bg-[#F7F9FB]'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          paymentMethod === 'PAY_AT_COUNTER'
                            ? 'border-[#004AC6] bg-[#004AC6]'
                            : 'border-[#CBD5E1] bg-white'
                        }`}
                      >
                        {paymentMethod === 'PAY_AT_COUNTER' && (
                          <div className="size-2 rounded-full bg-white" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-bold text-[#0F172A]">
                          <Store className="size-4 shrink-0 text-[#475569]" />
                          Bayar di Kasir
                        </span>
                        <p className="mt-1 text-[11px] leading-normal text-[#64748B]">
                          Sebutkan kode pesanan di counter kasir (Tunai / Debit / QRIS)
                        </p>
                      </div>
                    </button>
                  )}
                </section>
              </div>

              {/* Sticky Bottom Summary & Primary CTA */}
              <div className="shrink-0 space-y-3 border-t border-[#E2E8F0] bg-white px-5 pt-4 pb-6">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span>Subtotal ({totalQty} item)</span>
                    <span className="tnum shrink-0 whitespace-nowrap font-mono font-medium text-[#475569]">
                      {formatIDR(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 text-sm font-bold text-[#0F172A]">
                    <span>Total Pembayaran</span>
                    <span className="tnum shrink-0 whitespace-nowrap font-mono text-[18px] font-bold text-[#0F172A]">
                      {formatIDR(subtotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={checkoutMut.isPending || checkoutMut.isSuccess}
                  className="flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#004AC6] px-4 text-[14px] font-semibold text-white shadow-md transition hover:bg-[#003EA8] disabled:opacity-50"
                >
                  <span className="tnum shrink-0 whitespace-nowrap">
                    {checkoutMut.isPending || checkoutMut.isSuccess
                      ? 'Memproses Pesanan...'
                      : `Bayar Sekarang · ${formatIDR(subtotal)}`}
                  </span>
                  {!checkoutMut.isPending && !checkoutMut.isSuccess && (
                    <ArrowRight className="size-4 shrink-0" strokeWidth={2.5} />
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
