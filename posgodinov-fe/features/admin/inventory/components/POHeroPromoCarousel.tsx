'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import * as React from 'react'

import {
  listPOHeroPromos,
  recordSupplierAdClick,
  recordSupplierAdImpression,
  type SupplierPromoAd,
} from '@/lib/api/endpoints/purchase-orders'

const formatIDR = (v: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(v)

/**
 * Hero Promo Carousel Besar di halaman Purchase Order Owner.
 * Tampil untuk SEMUA tier Owner (termasuk PRO & Enterprise) sesuai aturan placement PO_HERO_CAROUSEL.
 */
export function POHeroPromoCarousel({
  onSelectPromo,
}: {
  onSelectPromo: (supplierId: string, productId: string) => void
}) {
  const [index, setIndex] = React.useState(0)
  const seenRef = React.useRef<Set<string>>(new Set())

  const { data: promos = [] } = useQuery({
    queryKey: ['po-hero-promos'],
    queryFn: listPOHeroPromos,
    staleTime: 60_000,
  })

  React.useEffect(() => {
    if (promos.length <= 1) return
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % promos.length)
    }, 6000)
    return () => clearInterval(timer)
  }, [promos.length])

  const active: SupplierPromoAd | null =
    promos.length > 0 ? promos[index % promos.length] : null

  React.useEffect(() => {
    if (!active || seenRef.current.has(active.id)) return
    seenRef.current.add(active.id)
    void recordSupplierAdImpression(active.id).catch(() => {})
  }, [active])

  if (!active) return null

  const handleClick = () => {
    void recordSupplierAdClick(active.id).catch(() => {})
    onSelectPromo(active.supplier_id, active.supplier_product_id)
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[var(--border)] bg-[#0F172A] text-white min-h-[200px] sm:min-h-[230px] flex items-end shadow-sm">
      {active.image_url && (
        <img
          src={active.image_url}
          alt={active.title}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#0F172A]/75 to-[#0F172A]/25" />

      <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-xl space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[11px] font-semibold">
            <Sparkles className="size-3.5 text-amber-300" />
            <span>Promo Supplier · {active.supplier_company_name || 'Mitra Terverifikasi'}</span>
          </div>
          <h2 className="text-lg sm:text-2xl font-bold leading-tight">{active.title}</h2>
          {active.subtitle && (
            <p className="text-xs sm:text-sm text-slate-200 line-clamp-2">{active.subtitle}</p>
          )}
          {active.product_name && (
            <div className="text-xs text-slate-300">
              {active.product_name}
              {active.product_price
                ? ` · ${formatIDR(active.product_price)}${active.product_unit_label ? ` / ${active.product_unit_label}` : ''}`
                : ''}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClick}
            className="h-10 px-5 rounded-xl bg-white text-[#0F172A] hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {active.cta_label || 'Pesan Sekarang'}
            <ArrowRight className="size-4" />
          </button>
          {promos.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Slide sebelumnya"
                onClick={() => setIndex((p) => (p - 1 + promos.length) % promos.length)}
                className="size-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Slide berikutnya"
                onClick={() => setIndex((p) => (p + 1) % promos.length)}
                className="size-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {promos.length > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
          {promos.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Pilih slide ${idx + 1}`}
              onClick={() => setIndex(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === index % promos.length ? 'w-6 bg-white' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
