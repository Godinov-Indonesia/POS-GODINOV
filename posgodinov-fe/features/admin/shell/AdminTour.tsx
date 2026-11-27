'use client'

import * as React from 'react'

import { SpotlightTour, type TourStep } from '@/components/ui/spotlight-tour'
import { recordSpotlightTrigger } from '@/features/admin/tour/tour-gate'
import { ADMIN_SHELL_TOUR_STEPS } from '@/features/admin/tour/tour-registry'
import { completeBusinessTour, getBusinessMe } from '@/lib/api/endpoints/auth'
import { useSessionStore } from '@/lib/auth/session-store'

const TOUR_CACHE_PREFIX = 'godinov.admin.tour-done.'

export { ADMIN_SHELL_TOUR_STEPS as ADMIN_TOUR_STEPS }

function isCachedDone(businessId: string): boolean {
  if (typeof window === 'undefined') return false
  return window.localStorage.getItem(`${TOUR_CACHE_PREFIX}${businessId}`) === '1'
}

function setCachedDone(businessId: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(`${TOUR_CACHE_PREFIX}${businessId}`, '1')
}

export function AdminTour({
  manualOpen,
  onManualClose,
  onSetMobileSidebar,
  onOpenStateChange,
}: {
  manualOpen: boolean
  onManualClose: () => void
  onSetMobileSidebar: (open: boolean) => void
  onOpenStateChange?: (open: boolean) => void
}) {
  const business = useSessionStore((s) => s.business)
  const status = useSessionStore((s) => s.status)
  const setBusiness = useSessionStore((s) => s.setBusiness)

  const [autoOpen, setAutoOpen] = React.useState(false)
  const [stepIndex, setStepIndex] = React.useState(0)
  const checkedRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (status !== 'authenticated' || !business?.id) return
    if (business.tour_completed_at || isCachedDone(business.id)) {
      setCachedDone(business.id)
      return
    }
    if (checkedRef.current === business.id) return
    checkedRef.current = business.id

    let cancelled = false
    let openTimer: number | undefined

    void (async () => {
      try {
        const latest = await getBusinessMe()
        if (cancelled) return
        setBusiness(latest)
        if (latest.tour_completed_at) {
          setCachedDone(latest.id)
          return
        }
      } catch {
        // Fallback ke state sesi yang ada bila /me gagal sesaat
      }

      if (!cancelled) {
        openTimer = window.setTimeout(() => {
          setStepIndex(0)
          setAutoOpen(true)
        }, 500)
      }
    })()

    return () => {
      cancelled = true
      if (openTimer) window.clearTimeout(openTimer)
    }
  }, [status, business, setBusiness])

  const isOpen = manualOpen || autoOpen
  const wasOpenRef = React.useRef(false)

  React.useEffect(() => {
    onOpenStateChange?.(isOpen)
    if (isOpen && !wasOpenRef.current && business?.id) {
      recordSpotlightTrigger(business.id, business.tour_completed_at)
    }
    wasOpenRef.current = isOpen
  }, [isOpen, onOpenStateChange, business?.id, business?.tour_completed_at])

  // Reset indeks ke langkah pertama setiap kali tour dibuka ulang secara manual
  React.useEffect(() => {
    if (manualOpen) {
      // Gunakan callback di timer 0ms agar tidak memicu cascading setState sinkron
      const t = window.setTimeout(() => setStepIndex(0), 0)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [manualOpen])

  const handlePrepareStep = React.useCallback(
    (step: TourStep) => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        onSetMobileSidebar(step.area === 'sidebar')
      }
    },
    [onSetMobileSidebar],
  )

  const handleClose = React.useCallback(() => {
    setAutoOpen(false)
    onManualClose()
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onSetMobileSidebar(false)
    }
    if (business?.id) {
      setCachedDone(business.id)
      if (!business.tour_completed_at) {
        void completeBusinessTour()
          .then((updated) => {
            if (updated) setBusiness(updated)
          })
          .catch(() => {
            // Cache lokal tetap mencegah tour muncul ulang di browser ini
          })
      }
    }
  }, [business, onManualClose, onSetMobileSidebar, setBusiness])

  return (
    <SpotlightTour
      open={isOpen}
      steps={ADMIN_SHELL_TOUR_STEPS}
      stepIndex={stepIndex}
      onStepChange={setStepIndex}
      onClose={handleClose}
      onPrepareStep={handlePrepareStep}
    />
  )
}
