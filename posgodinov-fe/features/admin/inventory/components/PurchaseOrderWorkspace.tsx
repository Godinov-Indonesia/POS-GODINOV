'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  History,
  Image as ImageIcon,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { toast, toastApiError } from '@/components/ui/toaster'
import { MockVAPaymentModal } from '@/features/admin/inventory/components/MockVAPaymentModal'
import { POHeroPromoCarousel } from '@/features/admin/inventory/components/POHeroPromoCarousel'
import {
  createPurchaseOrder,
  listPOSupplierProducts,
  listPOSuppliers,
  payPurchaseOrderMock,
  type PurchaseOrder,
  type RankedSupplierProduct,
} from '@/lib/api/endpoints/purchase-orders'

const formatIDR = (v: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(v)

type CartItem = {
  product: RankedSupplierProduct
  qty: number
}

export function PurchaseOrderWorkspace({
  outletId,
  initialSupplierId,
  initialProductId,
  lowStockMaterialIds,
  onOrderPaid,
}: {
  outletId: string
  initialSupplierId?: string
  initialProductId?: string
  lowStockMaterialIds?: string[]
  onOrderPaid?: () => void
}) {
  const queryClient = useQueryClient()
  const [supplierSearch, setSupplierSearch] = React.useState('')
  const [productSearch, setProductSearch] = React.useState('')
  const [selectedSupplierId, setSelectedSupplierId] = React.useState<string>(
    initialSupplierId || '',
  )
  const [highlightedProductId, setHighlightedProductId] = React.useState<string | undefined>(
    initialProductId,
  )
  const [cart, setCart] = React.useState<Record<string, CartItem>>({})
  const [ownerNotes, setOwnerNotes] = React.useState('')
  const [payingPO, setPayingPO] = React.useState<PurchaseOrder | null>(null)
  const autoSelectedProductRef = React.useRef(false)

  const { data: suppliers = [], isPending: suppliersLoading } = useQuery({
    queryKey: ['po-suppliers', supplierSearch],
    queryFn: () => listPOSuppliers(supplierSearch),
  })

  React.useEffect(() => {
    if (!selectedSupplierId && suppliers.length > 0) {
      setSelectedSupplierId(initialSupplierId || suppliers[0].id)
    }
  }, [suppliers, selectedSupplierId, initialSupplierId])

  const { data: products = [], isPending: productsLoading } = useQuery({
    queryKey: ['po-supplier-products', selectedSupplierId, outletId, productSearch, lowStockMaterialIds],
    enabled: !!selectedSupplierId,
    queryFn: () =>
      listPOSupplierProducts(selectedSupplierId, outletId, {
        search: productSearch,
        rawMaterialIds: lowStockMaterialIds,
      }),
  })

  // Deep-link / Promo carousel product pre-select
  React.useEffect(() => {
    if (
      highlightedProductId &&
      !autoSelectedProductRef.current &&
      products.length > 0
    ) {
      const target = products.find((p) => p.id === highlightedProductId)
      if (target && target.stock_qty >= target.min_order_qty) {
        autoSelectedProductRef.current = true
        setCart((prev) => ({
          ...prev,
          [target.id]: { product: target, qty: target.min_order_qty },
        }))
      }
    }
  }, [highlightedProductId, products])

  const handleSelectPromo = (supId: string, prodId: string) => {
    autoSelectedProductRef.current = false
    setHighlightedProductId(prodId)
    if (supId !== selectedSupplierId) {
      setSelectedSupplierId(supId)
      setCart({})
      setProductSearch('')
    }
  }

  const selectSupplier = (id: string) => {
    if (id === selectedSupplierId) return
    setSelectedSupplierId(id)
    setCart({})
    setProductSearch('')
  }

  const updateCartQty = (product: RankedSupplierProduct, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        const copy = { ...prev }
        delete copy[product.id]
        return copy
      }
      const clamped = Math.min(product.stock_qty, Math.max(product.min_order_qty, nextQty))
      return { ...prev, [product.id]: { product, qty: clamped } }
    })
  }

  const cartItems = Object.values(cart)
  const subtotal = cartItems.reduce((sum, c) => sum + c.product.price * c.qty, 0)

  const createPOMutation = useMutation({
    mutationFn: () =>
      createPurchaseOrder({
        outlet_id: outletId,
        supplier_id: selectedSupplierId,
        owner_notes: ownerNotes.trim() || undefined,
        items: cartItems.map((c) => ({
          supplier_product_id: c.product.id,
          ordered_qty: c.qty,
          mapped_raw_material_id: c.product.mapped_raw_material_id ?? undefined,
          conversion_to_base_unit:
            c.product.conversion_to_base_unit ?? c.product.suggested_base_qty,
        })),
      }),
    onSuccess: (po) => {
      toast.success(`PO ${po.po_number} berhasil dibuat`)
      setCart({})
      setOwnerNotes('')
      setPayingPO(po)
      void queryClient.invalidateQueries({ queryKey: ['po-list'] })
      void queryClient.invalidateQueries({ queryKey: ['po-supplier-products'] })
    },
    onError: (err) => toastApiError(err, 'Gagal membuat Purchase Order'),
  })

  const payMutation = useMutation({
    mutationFn: (poId: string) => payPurchaseOrderMock(poId),
    onSuccess: (po) => {
      toast.success(`Pembayaran PO ${po.po_number} berhasil dikonfirmasi!`)
      setPayingPO(null)
      void queryClient.invalidateQueries({ queryKey: ['po-list'] })
      void queryClient.invalidateQueries({ queryKey: ['po-suppliers'] })
      onOrderPaid?.()
    },
    onError: (err) => toastApiError(err, 'Gagal mengonfirmasi pembayaran'),
  })

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId)

  return (
    <div className="space-y-4">
      <POHeroPromoCarousel onSelectPromo={handleSelectPromo} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Kiri: Daftar Supplier (terurut history order) */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Store className="size-4 text-[var(--brand-cobalt)]" />
              Pilih Supplier
            </CardTitle>
            <div className="relative mt-2">
              <Search className="size-3.5 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Cari supplier / kota..."
                className="pl-8 h-9 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
            {suppliersLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : suppliers.length === 0 ? (
              <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
                Belum ada supplier terverifikasi dengan produk aktif.
              </p>
            ) : (
              suppliers.map((sup) => {
                const active = sup.id === selectedSupplierId
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => selectSupplier(sup.id)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--brand-cobalt)] bg-[var(--accent-subtle)]'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-xs text-[var(--fg)] leading-snug">
                        {sup.company_name}
                      </div>
                      {sup.is_previously_ordered && (
                        <Badge tone="info" className="text-[10px] shrink-0">
                          <History className="size-2.5 mr-0.5" />
                          {sup.history_order_count}x
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--fg-muted)] mt-1">
                      {sup.city || 'Indonesia'} · {sup.active_product_count} produk · VA{' '}
                      {sup.static_va_bank}
                    </div>
                  </button>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Tengah: Katalog Produk Supplier (prioritas history + stok menipis) */}
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">
                  {selectedSupplier ? selectedSupplier.company_name : 'Katalog Barang Supplier'}
                </CardTitle>
                <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                  Diurutkan otomatis: barang yang sering Anda pesan tampil di posisi teratas.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="size-3.5 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Cari produk..."
                  className="pl-8 h-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {!selectedSupplierId ? (
              <EmptyState
                title="Pilih supplier terlebih dahulu"
                description="Pilih supplier di sebelah kiri untuk melihat katalog barang mereka."
              />
            ) : productsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : products.length === 0 ? (
              <EmptyState
                title="Belum ada produk tersedia"
                description="Supplier ini belum memiliki produk yang disetujui untuk filter ini."
              />
            ) : (
              products.map((p) => {
                const inCart = cart[p.id]
                const outOfStock = p.stock_qty < p.min_order_qty
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      p.id === highlightedProductId
                        ? 'border-[var(--brand-cobalt)] ring-2 ring-[var(--brand-cobalt)]/20 bg-[var(--accent-subtle)]/40'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          className="size-12 rounded-lg object-cover border border-[var(--border)] shrink-0"
                        />
                      ) : (
                        <div className="size-12 rounded-lg bg-[var(--bg-muted)] border border-[var(--border)] flex items-center justify-center shrink-0">
                          <ImageIcon className="size-4 text-[var(--fg-muted)]" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs text-[var(--fg)]">{p.name}</span>
                          {p.is_low_stock_match && (
                            <Badge tone="warning" className="text-[10px]">
                              <Sparkles className="size-2.5 mr-0.5" /> Cocok Stok Menipis
                            </Badge>
                          )}
                          {p.is_previously_ordered && (
                            <Badge tone="info" className="text-[10px]">
                              Pernah Dipesan {p.history_order_count}x
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                          {p.unit_label} (= {p.suggested_base_qty.toLocaleString('id-ID')}{' '}
                          {p.suggested_base_unit}) · MOQ {p.min_order_qty} · Stok {p.stock_qty}
                        </div>
                        <div className="font-mono text-xs font-bold text-[var(--brand-cobalt)] mt-1">
                          {formatIDR(p.price)} / {p.unit_label}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {outOfStock ? (
                        <Badge tone="neutral">Stok Habis</Badge>
                      ) : inCart ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="neutral"
                            onClick={() => updateCartQty(p, inCart.qty - 1)}
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <span className="w-8 text-center font-mono text-xs font-bold">
                            {inCart.qty}
                          </span>
                          <Button
                            size="sm"
                            variant="neutral"
                            disabled={inCart.qty >= p.stock_qty}
                            onClick={() => updateCartQty(p, inCart.qty + 1)}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => updateCartQty(p, p.min_order_qty)}
                        >
                          <Plus className="size-3.5" /> Tambah
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Kanan: Keranjang PO Sticky */}
        <Card className="lg:col-span-3 lg:sticky lg:top-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <ShoppingCart className="size-4 text-[var(--brand-cobalt)]" />
              Ringkasan PO ({cartItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {cartItems.length === 0 ? (
              <p className="text-xs text-[var(--fg-muted)] text-center py-6">
                Pilih produk dari katalog supplier untuk membuat Purchase Order.
              </p>
            ) : (
              <>
                <div className="space-y-2.5 max-h-60 overflow-y-auto divide-y divide-[var(--border)]">
                  {cartItems.map(({ product, qty }) => (
                    <div key={product.id} className="pt-2 first:pt-0 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--fg)] truncate">
                          {product.name}
                        </div>
                        <div className="text-[11px] text-[var(--fg-muted)] font-mono">
                          {qty} × {formatIDR(product.price)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQty(product, 0)}
                        className="text-[var(--fg-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--fg)] block mb-1">
                    Catatan ke Supplier (opsional)
                  </label>
                  <Input
                    value={ownerNotes}
                    onChange={(e) => setOwnerNotes(e.target.value)}
                    placeholder="Contoh: Kirim sebelum jam 10 pagi"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between">
                  <span className="text-xs text-[var(--fg-muted)]">Total Tagihan</span>
                  <span className="font-mono text-sm font-bold text-[var(--fg)]">
                    {formatIDR(subtotal)}
                  </span>
                </div>

                <Button
                  variant="primary"
                  className="w-full"
                  disabled={createPOMutation.isPending}
                  onClick={() => createPOMutation.mutate()}
                >
                  {createPOMutation.isPending ? 'Membuat PO...' : 'Buat PO & Lihat Static VA'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <MockVAPaymentModal
        po={payingPO}
        isPaying={payMutation.isPending}
        onClose={() => setPayingPO(null)}
        onConfirmPaid={(id) => payMutation.mutate(id)}
      />
    </div>
  )
}
