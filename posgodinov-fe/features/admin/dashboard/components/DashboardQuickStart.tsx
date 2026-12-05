'use client'

import {
  ArrowRight,
  KeyRound,
  Package,
  Rocket,
  Smartphone,
  X,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils/cn'

const DISMISS_KEY_PREFIX = 'godinov.admin.dashboard.quick-start-dismissed'

type QuickStartStep = {
  title: string
  description: string
  cta: string
  href: string
  icon: LucideIcon
  emphasized?: boolean
}

const STEPS: QuickStartStep[] = [
  {
    title: 'Tambah Produk',
    description: 'Isi katalog menu, harga jual, dan resep bahan baku.',
    cta: 'Buka Produk',
    href: '/admin/products',
    icon: Package,
  },
  {
    title: 'Unduh Aplikasi Kasir & SO',
    description: 'Pasang godinov [POS] di kasir dan godinov [SO] di smartphone gudang.',
    cta: 'Unduh sekarang',
    href: '/admin/unduh-app',
    icon: Smartphone,
    emphasized: true,
  },
  {
    title: 'Lihat Serial Pemasangan',
    description: 'Salin Serial Business & Serial Outlet saat menautkan perangkat.',
    cta: 'Buka Outlet',
    href: '/admin/outlets',
    icon: KeyRound,
  },
]

/**
 * Panduan ringkas untuk merchant baru — hanya tampil saat outlet belum memiliki
 * transaksi. Preferensi dismiss disimpan per outlet agar tidak mengganggu
 * operator yang sudah menyelesaikan setup.
 */
export function DashboardQuickStart({ outletId }: { outletId: string }) {
  const storageKey = `${DISMISS_KEY_PREFIX}.${outletId}`
  const [dismissed, setDismissed] = React.useState(() => {
    if (typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })

  if (dismissed) return null

  const dismiss = () => {
    try {
      window.localStorage.setItem(storageKey, '1')
    } catch {
      // Penyimpanan bisa diblokir di mode privat; tetap tutup untuk sesi ini.
    }
    setDismissed(true)
  }

  return (
    <Card className="relative overflow-hidden border-brand-cobalt/25 bg-gradient-to-br from-brand-cobalt/[0.06] via-surface to-surface">
      <span
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-cobalt via-accent to-brand-teal"
        aria-hidden="true"
      />

      <CardHeader className="flex-row items-start justify-between gap-3 pb-2">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-cobalt text-white shadow-card">
            <Rocket className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <CardTitle>3 Langkah Mulai Cepat</CardTitle>
            <CardDescription>
              Siapkan outlet dari katalog produk sampai aplikasi kasir siap dipakai.
            </CardDescription>
          </div>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={dismiss}
          aria-label="Tutup panduan mulai cepat"
          title="Tutup panduan"
          className="-mr-1 -mt-1 h-8 w-8 shrink-0 px-0"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </CardHeader>

      <CardContent>
        <ol className="grid gap-2.5 lg:grid-cols-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon

            return (
              <li key={step.href}>
                <Link
                  href={step.href}
                  className={cn(
                    'group flex h-full items-start gap-3 rounded-xl border p-3 transition-colors',
                    step.emphasized
                      ? 'border-brand-cobalt/40 bg-brand-cobalt/[0.06] hover:bg-brand-cobalt/[0.11]'
                      : 'border-border bg-surface hover:border-brand-cobalt/30 hover:bg-bg-muted/60',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full text-pos-xs font-bold',
                      step.emphasized
                        ? 'bg-brand-cobalt text-white'
                        : 'bg-bg-muted text-fg-muted group-hover:bg-brand-cobalt/10 group-hover:text-brand-cobalt',
                    )}
                  >
                    {index + 1}
                  </span>

                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-pos-sm font-semibold text-fg">
                      <Icon
                        className={cn(
                          'size-4 shrink-0',
                          step.emphasized ? 'text-brand-cobalt' : 'text-fg-subtle',
                        )}
                        aria-hidden="true"
                      />
                      {step.title}
                    </span>
                    <span className="mt-1 block text-pos-xs leading-relaxed text-fg-muted">
                      {step.description}
                    </span>
                    <span className="mt-2 inline-flex items-center gap-1 text-pos-xs font-semibold text-brand-cobalt">
                      {step.cta}
                      <ArrowRight
                        className="size-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
