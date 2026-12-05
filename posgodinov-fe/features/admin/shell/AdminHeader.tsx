'use client'

import { useQuery } from '@tanstack/react-query'
import { Compass, Crown, LogOut, Menu, Sparkles, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { OutletSwitcher } from '@/features/admin/outlets/components/OutletSwitcher'
import { useTour } from '@/features/admin/tour/PageTourController'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import { hardLogout } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'

/** Inisial 1-2 huruf dari nama pemilik, untuk avatar fallback di header. */
function getInitials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase()
}

export function AdminHeader({
  isMobileOpen = false,
  onToggleMobile,
  onStartTour,
}: {
  isMobileOpen?: boolean
  onToggleMobile?: () => void
  onStartTour?: () => void
}) {
  const business = useSessionStore((s) => s.business)
  const { startActiveTour } = useTour()

  const { data: subData } = useQuery({
    queryKey: ['subscription-info'],
    queryFn: getSubscription,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const planCode =
    subData?.effective_policy?.plan_code ||
    subData?.policy?.plan_code ||
    subData?.subscription?.plan?.code ||
    subData?.subscription?.plan_code ||
    'FREE'
  const isPaidPlan = planCode.toUpperCase() !== 'FREE'

  return (
    <header className="z-30 flex h-16 w-full min-w-0 shrink-0 items-center gap-2 overflow-hidden border-b border-border bg-surface px-3 sm:gap-3 sm:px-4 lg:px-6">
      {/* Zona 1: Navigasi mobile — drawer overlay, hanya tampil < 1024px.
          Kontrol collapse desktop sengaja TIDAK diduplikasi di sini; ia
          hidup satu tempat saja (dasar sidebar) agar tidak ada dua tombol
          dengan ikon beda untuk aksi yang terasa serupa. */}
      {onToggleMobile ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={isMobileOpen ? 'Tutup menu sidebar' : 'Buka menu sidebar'}
          title={isMobileOpen ? 'Tutup menu sidebar' : 'Buka menu sidebar'}
          onClick={onToggleMobile}
          className="shrink-0 lg:hidden"
        >
          {isMobileOpen ? (
            <X className="size-5 transition-transform duration-150 text-fg" aria-hidden="true" />
          ) : (
            <Menu className="size-5 transition-transform duration-150 text-fg" aria-hidden="true" />
          )}
        </Button>
      ) : null}

      {/* Zona 2: Identitas produk tampil di mobile/tablet (desktop sudah di Sidebar).
          Di layar sempit cukup ikon mark agar ruang untuk Outlet Switcher lega. */}
      <div className="flex shrink-0 items-center lg:hidden">
        <Logo variant="icon" priority className="h-8 w-8 sm:hidden" />
        <Logo priority className="hidden h-8 w-auto sm:block" />
      </div>

      {/* Zona 3: Konteks kerja aktif — outlet mana yang sedang dilihat. */}
      <div
        data-tour="outlet-switcher"
        className="min-w-0 flex-1 max-w-[180px] sm:max-w-xs"
      >
        <OutletSwitcher />
      </div>

      {/* Zona 4: Akun — didorong penuh ke kanan */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {onStartTour ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-tour="header-tour"
            aria-label="Mulai panduan tour"
            title="Panduan tour halaman & navigasi"
            onClick={startActiveTour}
            className="size-9 rounded-xl"
          >
            <Compass className="size-4.5 text-fg-muted" aria-hidden="true" />
          </Button>
        ) : null}

        <Link
          href="/admin/subscription"
          data-tour="header-subscription"
          aria-label={isPaidPlan ? `Paket ${planCode.toUpperCase()}` : 'Upgrade Plan'}
          className={
            isPaidPlan
              ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-brand-cobalt/30 bg-accent-subtle px-0 text-pos-xs font-semibold text-brand-cobalt transition-colors hover:bg-brand-cobalt/15 md:w-auto md:px-3.5'
              : 'inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand-cobalt px-0 text-pos-xs font-semibold text-white shadow-[0_8px_18px_rgba(0,74,198,0.18)] transition-colors hover:bg-brand-cobalt-hover md:w-auto md:px-4'
          }
          title="Kelola & Upgrade Paket Langganan"
        >
          {isPaidPlan ? (
            <>
              <Crown className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Paket {planCode.toUpperCase()}</span>
            </>
          ) : (
            <>
              <Sparkles className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Upgrade Plan</span>
            </>
          )}
        </Link>

        <div className="hidden h-6 w-px shrink-0 bg-border sm:block mx-1" aria-hidden="true" />

        <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
          <div
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-pos-xs font-bold text-brand-cobalt"
            aria-hidden="true"
          >
            {getInitials(business?.owner_name)}
          </div>
          <div className="hidden min-w-0 flex-col leading-tight lg:flex">
            <span className="max-w-[160px] truncate text-pos-sm font-semibold text-fg">
              {business?.owner_name ?? '—'}
            </span>
            <span className="max-w-[160px] truncate font-mono text-[11px] text-fg-subtle">
              {business?.serial_business ?? ''}
            </span>
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          data-tour="header-logout"
          aria-label="Keluar"
          title="Keluar dari akun"
          onClick={() => hardLogout('logout')}
          className="size-9 rounded-xl"
        >
          <LogOut className="size-4.5 text-fg-muted" aria-hidden="true" />
        </Button>
      </div>
    </header>
  )
}
