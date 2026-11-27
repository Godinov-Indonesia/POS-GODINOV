'use client'

import { usePathname } from 'next/navigation'
import * as React from 'react'

import { SpotlightTour, type TourStep } from '@/components/ui/spotlight-tour'
import { recordSpotlightTrigger } from '@/features/admin/tour/tour-gate'
import { SUB_TOURS, resolveRouteTour } from '@/features/admin/tour/tour-registry'
import { useSessionStore } from '@/lib/auth/session-store'

const PAGE_TOUR_PREFIX = 'godinov.admin.page-tour.'

function isTargetVisible(target: string): boolean {
  if (typeof document === 'undefined') return false
  const el = document.querySelector(`[data-tour="${target}"]`)
  if (!el) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function hasSeenTour(businessId: string, tourKey: string): boolean {
  if (typeof window === 'undefined') return false
  return window.localStorage.getItem(`${PAGE_TOUR_PREFIX}${businessId}.${tourKey}`) === '1'
}

function markTourSeen(businessId: string, tourKey: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(`${PAGE_TOUR_PREFIX}${businessId}.${tourKey}`, '1')
}

type TourContextValue = {
  /** True bila spotlight tour shell maupun halaman sedang aktif tampil. */
  isAnyTourOpen: boolean
  /** Daftarkan sub-tour (tab / dialog / sheet) yang tampil pertama kali. */
  triggerSubTour: (subKey: string) => void
  /** Putar ulang tour halaman aktif (dipicu tombol kompas di header). */
  startActiveTour: () => void
}

const TourContext = React.createContext<TourContextValue>({
  isAnyTourOpen: false,
  triggerSubTour: () => undefined,
  startActiveTour: () => undefined,
})

export function useTour() {
  return React.useContext(TourContext)
}

/** Memicu tour otomatis satu kali ketika tab/modal/fase tertentu pertama kali tampil. */
export function useSubTour(subKey: string, enabled = true) {
  const { triggerSubTour } = useTour()
  React.useEffect(() => {
    if (!enabled) return
    triggerSubTour(subKey)
  }, [subKey, enabled, triggerSubTour])
}

export function PageTourController({
  children,
  isShellTourOpen,
  onStartShellTour,
}: {
  children: React.ReactNode
  isShellTourOpen: boolean
  onStartShellTour: () => void
}) {
  const pathname = usePathname()
  const business = useSessionStore((s) => s.business)
  const businessId = business?.id ?? null
  const tourCompletedAt = business?.tour_completed_at ?? null

  const [activeKey, setActiveKey] = React.useState<string | null>(null)
  const [steps, setSteps] = React.useState<TourStep[]>([])
  const [stepIndex, setStepIndex] = React.useState(0)
  const activeKeyRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    activeKeyRef.current = activeKey
  }, [activeKey])

  const startStepsIfReady = React.useCallback(
    (tourKey: string, candidateSteps: TourStep[], force: boolean): boolean => {
      if (!businessId || isShellTourOpen) return false
      if (!force && hasSeenTour(businessId, tourKey)) return false
      if (activeKeyRef.current && !force) return false

      const visibleSteps = candidateSteps.filter((s) => isTargetVisible(s.target))
      if (!visibleSteps.length) return false

      setActiveKey(tourKey)
      setSteps(visibleSteps)
      setStepIndex(0)
      recordSpotlightTrigger(businessId, tourCompletedAt)
      return true
    },
    [businessId, tourCompletedAt, isShellTourOpen],
  )

  // Auto-trigger tour halaman saat masuk rute pertama kali (tunggu shell tour & async DOM selesai)
  React.useEffect(() => {
    if (!businessId || isShellTourOpen) return
    const routeEntry = resolveRouteTour(pathname)
    if (!routeEntry) return
    if (hasSeenTour(businessId, routeEntry.tourKey)) return

    let cancelled = false
    const timers: number[] = []
    const delays = [300, 750, 1400]

    for (const delay of delays) {
      const id = window.setTimeout(() => {
        if (cancelled || activeKeyRef.current) return
        if (startStepsIfReady(routeEntry.tourKey, routeEntry.steps, false)) {
          cancelled = true
        }
      }, delay)
      timers.push(id)
    }

    return () => {
      cancelled = true
      for (const id of timers) window.clearTimeout(id)
    }
  }, [pathname, businessId, isShellTourOpen, startStepsIfReady])

  const triggerSubTour = React.useCallback(
    (subKey: string) => {
      const subSteps = SUB_TOURS[subKey]
      if (!subSteps || !businessId || isShellTourOpen) return
      if (hasSeenTour(businessId, subKey)) return

      const delays = [180, 500]
      for (const delay of delays) {
        window.setTimeout(() => {
          if (activeKeyRef.current) return
          startStepsIfReady(subKey, subSteps, false)
        }, delay)
      }
    },
    [businessId, isShellTourOpen, startStepsIfReady],
  )

  const handleClose = React.useCallback(() => {
    if (businessId && activeKeyRef.current) {
      markTourSeen(businessId, activeKeyRef.current)
    }
    setActiveKey(null)
    setSteps([])
    setStepIndex(0)
  }, [businessId])

  const startActiveTour = React.useCallback(() => {
    const routeEntry = resolveRouteTour(pathname)
    if (routeEntry && startStepsIfReady(routeEntry.tourKey, routeEntry.steps, true)) {
      return
    }
    onStartShellTour()
  }, [pathname, startStepsIfReady, onStartShellTour])

  const isPageTourOpen = Boolean(activeKey && steps.length > 0 && !isShellTourOpen)
  const isAnyTourOpen = isShellTourOpen || isPageTourOpen

  const value = React.useMemo<TourContextValue>(
    () => ({ isAnyTourOpen, triggerSubTour, startActiveTour }),
    [isAnyTourOpen, triggerSubTour, startActiveTour],
  )

  return (
    <TourContext.Provider value={value}>
      {children}
      <SpotlightTour
        open={isPageTourOpen}
        steps={steps}
        stepIndex={stepIndex}
        onStepChange={setStepIndex}
        onClose={handleClose}
        secondaryAction={{
          label: 'Tour Navigasi Utama',
          onClick: () => {
            handleClose()
            onStartShellTour()
          },
        }}
      />
    </TourContext.Provider>
  )
}
