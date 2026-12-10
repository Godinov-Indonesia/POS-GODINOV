'use client'

import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import * as React from 'react'

import { useHasHydrated } from '@/components/hydration-guard'
import { Button } from '@/components/ui/button'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { CampaignBanner } from '@/features/admin/campaigns/CampaignBanner'
import { CampaignPopup } from '@/features/admin/campaigns/CampaignPopup'
import { OnboardingGate } from '@/features/admin/onboarding/components/OnboardingGate'
import { useOnboardingReadiness } from '@/features/admin/onboarding/hooks/useOnboardingReadiness'
import { AdminHeader } from '@/features/admin/shell/AdminHeader'
import { AdminSidebar } from '@/features/admin/shell/AdminSidebar'
import { AdminTour } from '@/features/admin/shell/AdminTour'
import { CustomerServiceWidget } from '@/features/admin/shell/CustomerServiceWidget'
import { PageTourController } from '@/features/admin/tour/PageTourController'
import { getSessionBootstrap } from '@/lib/api/endpoints/auth'
import { PosApiError } from '@/lib/api/errors'
import { applyBootstrapSession, hardLogout } from '@/lib/auth/session-manager'
import { queryKeys } from '@/lib/query/keys'
import type { BusinessBootstrapPayload } from '@/lib/types/api'

const SIDEBAR_COLLAPSE_KEY = 'godinov.admin.sidebar-collapsed'

function AdminShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col gap-4 bg-bg p-6">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-[65vh] w-full rounded-xl" />
    </div>
  )
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const hydrated = useHasHydrated()

  const [isMobileOpen, setIsMobileOpen] = React.useState(false)
  const [tourOpen, setTourOpen] = React.useState(false)
  const [isDesktopCollapsed, setIsDesktopCollapsed] = React.useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1'
  })

  React.useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, isDesktopCollapsed ? '1' : '0')
  }, [isDesktopCollapsed])

  const toggleMobileSidebar = React.useCallback(() => {
    setIsMobileOpen((prev) => !prev)
  }, [])

  const toggleDesktopSidebar = React.useCallback(() => {
    setIsDesktopCollapsed((prev) => !prev)
  }, [])

  // Bootstrap sesi otoritatif dari BFF (`GET /api/auth/bootstrap`).
  // Jika pengguna baru login/OAuth/impersonate, cache `queryKeys.bootstrap()` sudah
  // terisi sehingga `bootstrapQ.data` langsung tersedia tanpa jeda loading.
  const bootstrapQ = useQuery({
    queryKey: queryKeys.bootstrap(),
    queryFn: async () => {
      const data = await getSessionBootstrap()
      applyBootstrapSession(data)
      return data
    },
    enabled: hydrated,
    staleTime: 60_000,
    retry: false,
  })

  React.useEffect(() => {
    if (!bootstrapQ.error) return
    const err = bootstrapQ.error
    if (err instanceof PosApiError) {
      if (err.statusCode === 403 && err.message.toUpperCase().includes('SUSPENDED')) {
        hardLogout('suspended')
        return
      }
      if (err.isUnauthorized) {
        hardLogout('expired')
      }
    }
  }, [bootstrapQ.error])

  // Tahan seluruh render (termasuk OnboardingGate) hingga bootstrap selesai — 0 flash!
  if (!hydrated || bootstrapQ.isPending) {
    return <AdminShellSkeleton />
  }

  if (bootstrapQ.isError || !bootstrapQ.data) {
    const err = bootstrapQ.error
    if (
      err instanceof PosApiError &&
      (err.isUnauthorized ||
        (err.statusCode === 403 && err.message.toUpperCase().includes('SUSPENDED')))
    ) {
      return <AdminShellSkeleton />
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md">
          <Banner tone="danger" title="Gagal memuat sesi bisnis">
            <p className="text-pos-sm">
              {err instanceof Error ? err.message : 'Tidak dapat menghubungi server saat ini.'}
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="neutral" size="sm" onClick={() => void bootstrapQ.refetch()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Coba Lagi
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => hardLogout('logout')}>
                Keluar
              </Button>
            </div>
          </Banner>
        </div>
      </div>
    )
  }

  return (
    <AuthenticatedAdminShell
      bootstrap={bootstrapQ.data}
      isMobileOpen={isMobileOpen}
      isDesktopCollapsed={isDesktopCollapsed}
      tourOpen={tourOpen}
      setIsMobileOpen={setIsMobileOpen}
      setTourOpen={setTourOpen}
      toggleMobileSidebar={toggleMobileSidebar}
      toggleDesktopSidebar={toggleDesktopSidebar}
    >
      {children}
    </AuthenticatedAdminShell>
  )
}

function AuthenticatedAdminShell({
  children,
  bootstrap,
  isMobileOpen,
  isDesktopCollapsed,
  tourOpen,
  setIsMobileOpen,
  setTourOpen,
  toggleMobileSidebar,
  toggleDesktopSidebar,
}: {
  children: React.ReactNode
  bootstrap: BusinessBootstrapPayload
  isMobileOpen: boolean
  isDesktopCollapsed: boolean
  tourOpen: boolean
  setIsMobileOpen: (open: boolean) => void
  setTourOpen: (open: boolean) => void
  toggleMobileSidebar: () => void
  toggleDesktopSidebar: () => void
}) {
  const readiness = useOnboardingReadiness(bootstrap)
  const [shellTourRunning, setShellTourRunning] = React.useState(false)

  // Gerbang wajib: hanya tampil setelah bootstrap otoritatif memastikan onboarding belum selesai.
  if (!readiness.isComplete) {
    return <OnboardingGate readiness={readiness} />
  }

  return (
    <PageTourController
      isShellTourOpen={shellTourRunning || tourOpen}
      onStartShellTour={() => setTourOpen(true)}
    >
      <div className="flex h-dvh flex-col overflow-hidden bg-bg">
        {/* 1. Carousel promo/pengumuman diletakkan di atas, lebar penuh */}
        <CampaignBanner />

        {/* 2. Layout 2 kolom: Sidebar navy penuh di kiri + Header & Konten di kanan */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <AdminSidebar
            isMobileOpen={isMobileOpen}
            isCollapsed={isDesktopCollapsed}
            onCloseMobile={() => setIsMobileOpen(false)}
            onToggleCollapse={toggleDesktopSidebar}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <AdminHeader
              isMobileOpen={isMobileOpen}
              onToggleMobile={toggleMobileSidebar}
              onStartTour={() => setTourOpen(true)}
            />
            <main className="min-w-0 flex-1 overflow-y-auto">
              <div className="p-4 lg:p-6">{children}</div>
            </main>
          </div>
          <CampaignPopup />
          <CustomerServiceWidget />
        </div>

        <AdminTour
          manualOpen={tourOpen}
          onManualClose={() => setTourOpen(false)}
          onSetMobileSidebar={setIsMobileOpen}
          onOpenStateChange={setShellTourRunning}
        />
      </div>
    </PageTourController>
  )
}
