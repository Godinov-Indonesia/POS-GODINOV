'use client'

import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { useTour } from '@/features/admin/tour/PageTourController'
import { canShowCampaignPopup } from '@/features/admin/tour/tour-gate'
import { getCampaigns, recordCampaignClick } from '@/lib/api/endpoints/campaigns'
import {
  recordSupplierAdClick,
  recordSupplierAdImpression,
} from '@/lib/api/endpoints/purchase-orders'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import { useSessionStore } from '@/lib/auth/session-store'
import type { SaaSCampaign } from '@/lib/types/api'

const COOKIE_NAME = 'campaign_popup_seen_until'
const SESSION_KEY = 'campaign_popup_session_seen'
// Waktu cookie jika user tidak logout (refresh token aktif terus): 1 jam
const POPUP_INTERVAL_SECONDS = 3600

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'))
  return match ? decodeURIComponent(match[3]) : null
}

function setCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`
}

function markPopupQueueSeen(): void {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(SESSION_KEY, '1')
  }
  const expireTimestamp = Date.now() + POPUP_INTERVAL_SECONDS * 1000
  setCookie(COOKIE_NAME, String(expireTimestamp), POPUP_INTERVAL_SECONDS)
}

/**
 * Spotlight Popup iklan native — Full Image, Clickable URL, & Sequential Queue.
 *
 * - Menampilkan hanya gambar banner secara penuh di dalam container rounded bersih.
 * - Klik gambar langsung mengeksekusi aksi campaign + mencatat klik ke backend.
 * - Jika terdapat >1 campaign POPUP_MODAL aktif (urut berdasarkan priority),
 *   menutup satu banner akan langsung menampilkan banner berikutnya hingga antrean habis.
 */
export function CampaignPopup() {
  const router = useRouter()
  const { isAnyTourOpen } = useTour()
  const business = useSessionStore((s) => s.business)
  const popupAllowed = canShowCampaignPopup(business?.id, business?.tour_completed_at)

  const [queue, setQueue] = React.useState<SaaSCampaign[]>([])
  const [queueIndex, setQueueIndex] = React.useState<number>(-1)
  const [countdown, setCountdown] = React.useState<number>(0)
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const initializedRef = React.useRef(false)

  const { data: subData } = useQuery({
    queryKey: ['subscription-info'],
    queryFn: getSubscription,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const noAds = subData?.effective_policy?.boolean_flags?.no_ads === true

  const { data: campaigns = [] } = useQuery({
    queryKey: ['campaigns-popup'],
    queryFn: () => getCampaigns(),
    staleTime: 2 * 60 * 1000,
    retry: false,
    enabled: !noAds && popupAllowed && !isAnyTourOpen,
  })

  const current = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null

  React.useEffect(() => {
    if (initializedRef.current) return
    if (noAds || !popupAllowed || isAnyTourOpen || campaigns.length === 0) return

    const popups = campaigns
      .filter((c) => c.format === 'POPUP_MODAL' && c.is_active && Boolean(c.image_url?.trim()))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))

    if (popups.length === 0) return

    const cookieVal = getCookie(COOKIE_NAME)
    const now = Date.now()
    if (cookieVal) {
      const expireTime = Number(cookieVal)
      if (!Number.isNaN(expireTime) && now < expireTime) {
        return
      }
    }

    const sessionSeen =
      typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_KEY) : null

    if (sessionSeen && cookieVal) {
      return
    }

    initializedRef.current = true

    timerRef.current = setTimeout(() => {
      setQueue(popups)
      setQueueIndex(0)
      const firstDelay = popups[0]?.skip_delay_seconds ?? 0
      setCountdown(firstDelay > 0 ? firstDelay : 0)
    }, 1500)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [campaigns, noAds, popupAllowed, isAnyTourOpen])

  const advanceOrClose = React.useCallback(() => {
    setQueueIndex((prevIdx) => {
      const nextIdx = prevIdx + 1
      if (nextIdx < queue.length) {
        const nextDelay = queue[nextIdx]?.skip_delay_seconds ?? 0
        setCountdown(nextDelay > 0 ? nextDelay : 0)
        return nextIdx
      }
      markPopupQueueSeen()
      setQueue([])
      setCountdown(0)
      return -1
    })
  }, [queue])

  const closeAll = React.useCallback(() => {
    markPopupQueueSeen()
    setQueue([])
    setQueueIndex(-1)
    setCountdown(0)
  }, [])

  // Countdown timer untuk skip_delay_seconds (jika aktif) + Escape handler
  React.useEffect(() => {
    if (!current || isAnyTourOpen || !popupAllowed) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') advanceOrClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    const hasTimer = (current.skip_delay_seconds ?? 0) > 0
    if (!hasTimer) {
      return () => {
        window.removeEventListener('keydown', handleKeyDown)
      }
    }

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          advanceOrClose()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      clearInterval(interval)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [current, advanceOrClose, isAnyTourOpen, popupAllowed])

  const seenPopupImpressionsRef = React.useRef<Set<string>>(new Set())

  React.useEffect(() => {
    if (!current || current.action_type !== 'SUPPLIER_PRODUCT_PO') return
    if (seenPopupImpressionsRef.current.has(current.id)) return
    seenPopupImpressionsRef.current.add(current.id)
    void recordSupplierAdImpression(current.id).catch(() => {})
  }, [current])

  const handleBannerClick = () => {
    if (!current) return
    if (current.action_type === 'SUPPLIER_PRODUCT_PO') {
      void recordSupplierAdClick(current.id).catch(() => {})
    } else {
      void recordCampaignClick(current.id).catch(() => {})
    }

    if (current.action_type === 'EXTERNAL_URL' && current.action_url) {
      window.open(current.action_url, '_blank', 'noopener,noreferrer')
      advanceOrClose()
      return
    }

    if (current.action_type === 'INTERNAL_UPGRADE') {
      const targetUrl = current.action_url?.trim() || '/admin/subscription'
      closeAll()
      if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
        window.location.href = targetUrl
      } else {
        router.push(targetUrl)
      }
      return
    }

    if (current.action_type !== 'INFO_ONLY' && current.action_url) {
      const targetUrl = current.action_url.trim()
      closeAll()
      if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
        window.location.href = targetUrl
      } else {
        router.push(targetUrl)
      }
    }
  }

  if (!current || isAnyTourOpen || !popupAllowed) return null

  const isClickable =
    current.action_type === 'INTERNAL_UPGRADE' ||
    (current.action_type !== 'INFO_ONLY' && Boolean(current.action_url?.trim()))
  const hasSkipTimer = (current.skip_delay_seconds ?? 0) > 0 && countdown > 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.title || 'Promo & Pengumuman'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={advanceOrClose}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-slate-950 shadow-2xl ring-1 ring-white/15 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Indikator antrean jika lebih dari 1 banner */}
        {queue.length > 1 ? (
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-black/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-white/90 backdrop-blur-xs tabular-nums">
            {queueIndex + 1} / {queue.length}
          </div>
        ) : null}

        {/* Tombol Tutup (×) + Countdown opsional di pojok kanan atas */}
        <button
          type="button"
          onClick={advanceOrClose}
          className="absolute top-3 right-3 z-10 inline-flex h-8 items-center gap-1.5 rounded-full bg-black/65 px-2.5 text-pos-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-black/85 cursor-pointer"
          aria-label="Tutup popup"
          title="Tutup popup"
        >
          {hasSkipTimer ? <span className="font-mono tabular-nums">{countdown}s</span> : null}
          <X className="size-4" aria-hidden="true" />
        </button>

        {/* Full Image Banner — dapat diklik langsung */}
        {isClickable ? (
          <button
            type="button"
            onClick={handleBannerClick}
            className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label={current.action_label || current.title || 'Buka promo'}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.image_url ?? undefined}
              alt={current.title || 'Banner promo'}
              className="block max-h-[80dvh] w-full object-cover"
            />
          </button>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={current.image_url ?? undefined}
            alt={current.title || 'Banner promo'}
            className="block max-h-[80dvh] w-full object-cover"
          />
        )}
      </div>
    </div>
  )
}
