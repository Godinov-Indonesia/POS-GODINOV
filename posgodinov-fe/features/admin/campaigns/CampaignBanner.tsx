'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Megaphone,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react'
import * as React from 'react'

import { getCampaigns, recordCampaignClick } from '@/lib/api/endpoints/campaigns'
import {
  recordSupplierAdClick,
  recordSupplierAdImpression,
} from '@/lib/api/endpoints/purchase-orders'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import type { SaaSCampaign, SaaSCampaignActionType } from '@/lib/types/api'

type ActionTheme = {
  category: string
  icon: LucideIcon
  motif: LucideIcon
  background: string
  glow: string
  ctaColor: string
}

const ACTION_THEMES: Record<SaaSCampaignActionType, ActionTheme> = {
  INTERNAL_UPGRADE: {
    category: 'Upgrade Paket',
    icon: Crown,
    motif: Building2,
    background: '#0F172A',
    glow: 'radial-gradient(circle at 78% 50%, rgba(37,99,235,0.55), transparent 45%)',
    ctaColor: '#0F172A',
  },
  EXTERNAL_URL: {
    category: 'Promo & Tautan',
    icon: ExternalLink,
    motif: ExternalLink,
    background: '#004AC6',
    glow: 'radial-gradient(circle at 78% 50%, rgba(37,99,235,0.55), transparent 48%)',
    ctaColor: '#004AC6',
  },
  INFO_ONLY: {
    category: 'Pengumuman',
    icon: Megaphone,
    motif: Megaphone,
    background: '#007B71',
    glow: 'radial-gradient(circle at 78% 50%, rgba(255,255,255,0.20), transparent 48%)',
    ctaColor: '#007B71',
  },
  SUPPLIER_PRODUCT_PO: {
    category: 'Promo Supplier',
    icon: ShoppingBag,
    motif: ShoppingBag,
    background: '#004AC6',
    glow: 'radial-gradient(circle at 78% 50%, rgba(0,123,113,0.45), transparent 50%)',
    ctaColor: '#004AC6',
  },
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Top Carousel Banner — selaras dengan referensi `campaign-carousel-*`.
 *
 * Seluruh konten (`title`, `subtitle`, `action_label`, `action_url`, `image_url`)
 * dan pemetaan ikon + kategori berdasarkan `action_type` (`INFO_ONLY`,
 * `INTERNAL_UPGRADE`, `EXTERNAL_URL`) bersifat dinamis; hanya counter `01 / 03`
 * dan tombol panah `<` `>` yang menjadi kontrol tetap carousel.
 */
export function CampaignBanner() {
  const [index, setIndex] = React.useState(0)
  const [isPaused, setIsPaused] = React.useState(false)
  const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)

  const { data: subData } = useQuery({
    queryKey: ['subscription-info'],
    queryFn: getSubscription,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const noAds = subData?.effective_policy?.boolean_flags?.no_ads === true

  const { data: campaigns = [] } = useQuery({
    queryKey: ['campaigns-banner'],
    queryFn: () => getCampaigns(),
    staleTime: 2 * 60 * 1000,
    retry: false,
    enabled: !noAds,
  })

  const slides: SaaSCampaign[] = campaigns.filter(
    (c) => (c.format === 'CAROUSEL_SLIDE' || c.format === 'HEADER_BANNER') && c.is_active,
  )

  const startInterval = React.useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    if (isPaused || slides.length <= 1) return

    intervalRef.current = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length)
    }, 5000)
  }, [slides.length, isPaused])

  React.useEffect(() => {
    startInterval()
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [startInterval])

  const seenImpressionsRef = React.useRef<Set<string>>(new Set())

  const activeSlide = slides.length > 0 ? slides[index % slides.length] : null
  React.useEffect(() => {
    if (!activeSlide || activeSlide.action_type !== 'SUPPLIER_PRODUCT_PO') return
    if (seenImpressionsRef.current.has(activeSlide.id)) return
    seenImpressionsRef.current.add(activeSlide.id)
    void recordSupplierAdImpression(activeSlide.id).catch(() => {})
  }, [activeSlide])

  const handleAction = (slide: SaaSCampaign) => {
    if (slide.action_type === 'SUPPLIER_PRODUCT_PO') {
      void recordSupplierAdClick(slide.id).catch(() => {})
    } else {
      void recordCampaignClick(slide.id).catch(() => {})
    }
    if (slide.action_type !== 'INFO_ONLY' && slide.action_url) {
      if (slide.action_type === 'EXTERNAL_URL') {
        window.open(slide.action_url, '_blank', 'noopener,noreferrer')
      } else {
        window.location.href = slide.action_url
      }
    }
  }

  const prev = () => {
    setIndex((p) => (p - 1 + slides.length) % slides.length)
  }

  const next = () => {
    setIndex((p) => (p + 1) % slides.length)
  }

  if (noAds || slides.length === 0) return null

  const activeIdx = index % slides.length
  const current = slides[activeIdx]
  const theme = ACTION_THEMES[current.action_type] ?? ACTION_THEMES.INFO_ONLY
  const CategoryIcon = theme.icon
  const MotifIcon = theme.motif
  const hasCta = current.action_type !== 'INFO_ONLY' && Boolean(current.action_label?.trim())

  return (
    <aside
      aria-label="Pengumuman & Promo"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative isolate flex h-16 w-full shrink-0 items-center overflow-hidden px-4 sm:px-5 text-white select-none transition-colors duration-300"
      style={{ backgroundColor: theme.background }}
    >
      {/* Lapis background: image_url penuh jika tersedia, atau glow + dot-grid sesuai action_type */}
      {current.image_url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${current.id}-bg`}
            src={current.image_url}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 -z-20 size-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-[#0F172A]/85 via-[#0F172A]/65 to-[#0F172A]/85"
            aria-hidden="true"
          />
        </>
      ) : (
        <>
          <div
            className="pointer-events-none absolute inset-0 -z-10"
            style={{ background: theme.glow }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 -z-10 opacity-[0.10]"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
            aria-hidden="true"
          />
          <MotifIcon
            className="pointer-events-none absolute -right-2 top-1/2 -z-10 size-[150px] -translate-y-1/2 text-white/[0.055]"
            strokeWidth={1}
            aria-hidden="true"
          />
        </>
      )}

      {/* Kiri: Ikon & Kategori dinamis berdasarkan action_type */}
      <div className="relative z-10 flex shrink-0 items-center gap-2.5">
        <span className="flex size-8 items-center justify-center rounded-lg border border-white/15 bg-white/10">
          <CategoryIcon className="size-4" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="hidden sm:inline font-mono text-[9.5px] font-bold uppercase tracking-[0.15em] text-white/65 whitespace-nowrap">
          {theme.category}
        </span>
      </div>

      <span className="relative z-10 mx-3.5 hidden h-5 w-px shrink-0 bg-white/15 sm:block" aria-hidden="true" />

      {/* Tengah: Judul & Subtitle dinamis */}
      <div
        key={current.id}
        onClick={hasCta ? () => handleAction(current) : undefined}
        className={`relative z-10 flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden ${
          hasCta ? 'cursor-pointer' : ''
        }`}
      >
        <span className="truncate text-[13px] sm:text-[14px] font-bold tracking-[-0.015em] text-white">
          {current.title}
        </span>
        {current.subtitle ? (
          <>
            <span className="hidden h-3.5 w-px shrink-0 bg-white/25 lg:block" aria-hidden="true" />
            <span className="hidden truncate text-[11.5px] text-white/70 lg:inline">
              {current.subtitle}
            </span>
          </>
        ) : null}
      </div>

      {/* Kanan: Counter 01 / 03 + CTA Pill + Tombol Panah < > */}
      <div className="relative z-10 ml-3 flex shrink-0 items-center gap-2.5 sm:gap-3">
        <span className="tnum hidden sm:inline font-mono text-[10px] font-bold tracking-[0.06em] text-white/50 whitespace-nowrap">
          {padTwo(activeIdx + 1)} / {padTwo(slides.length)}
        </span>

        {hasCta ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleAction(current)
            }}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-[12px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.16)] transition-transform hover:scale-[1.02] active:scale-[0.98]"
            style={{ color: current.image_url ? '#0F172A' : theme.ctaColor }}
          >
            <span>{current.action_label}</span>
            <ArrowRight className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        ) : null}

        {slides.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                prev()
              }}
              aria-label="Banner sebelumnya"
              className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/5 text-white/75 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronLeft className="size-4" strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                next()
              }}
              aria-label="Banner berikutnya"
              className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/5 text-white/75 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <ChevronRight className="size-4" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  )
}
