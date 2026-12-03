'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { Logo } from '@/components/brand/Logo'
import { useHasHydrated } from '@/components/hydration-guard'
import { Skeleton } from '@/components/ui/feedback'
import { useSessionStore } from '@/lib/auth/session-store'

export function AuthShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const hydrated = useHasHydrated()
  const status = useSessionStore((s) => s.status)

  React.useEffect(() => {
    if (hydrated && status === 'authenticated') router.replace('/admin')
  }, [hydrated, status, router])

  return (
    <main className="min-h-dvh bg-surface lg:grid lg:min-h-dvh lg:grid-cols-12">
      {/* Panel kiri: logo pinned di atas, form di-center, legal note di bawah. */}
      <section className="flex min-h-dvh flex-col px-6 py-5 sm:px-10 lg:col-span-5 lg:min-h-dvh lg:px-10 xl:px-14">
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col">
          <Logo priority className="h-8 w-auto self-start" />

          <div className="flex flex-1 items-center py-6 lg:py-2">
            <div className="w-full">
              {hydrated ? children : <Skeleton className="h-64 w-full" />}
            </div>
          </div>

          <p className="text-[11px] leading-[1.6] text-fg-subtle">
            Dengan melanjutkan, Anda menyetujui{' '}
            <Link
              href="/terms-of-service"
              className="underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg"
            >
              Ketentuan Layanan
            </Link>{' '}
            dan{' '}
            <Link
              href="/privacy-policy"
              className="underline decoration-border-strong underline-offset-2 transition-colors hover:text-fg"
            >
              Kebijakan Privasi
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Panel kanan: kartu foto inset dengan teks editorial di bawah. */}
      <aside className="hidden bg-surface p-5 lg:col-span-7 lg:block lg:min-h-dvh">
        <div className="relative h-full min-h-[calc(100dvh-2.5rem)] overflow-hidden rounded-3xl bg-surface-inverse shadow-xl">
          <Image
            src="/images/auth-showcase.jpg"
            alt=""
            fill
            priority
            quality={90}
            sizes="(min-width: 1024px) 58vw, 100vw"
            className="object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-surface-inverse/95 via-surface-inverse/55 to-transparent"
            aria-hidden="true"
          />

          <div className="relative flex h-full flex-col justify-end px-10 pb-10 xl:px-12 xl:pb-12">
            <div className="max-w-[560px]">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-[2px] bg-fg-inverse" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-fg-inverse/80">
                  Godinov POS · Operasional
                </span>
              </div>
              <h2 className="mt-6 text-[34px] font-bold leading-[1.06] tracking-[-0.045em] text-fg-inverse drop-shadow-[0_2px_18px_rgba(15,23,42,0.35)] xl:text-[42px]">
                Kelola kasir, stok, dan laporan dalam satu sistem.
              </h2>
              <p className="mt-4 max-w-[430px] text-[15px] leading-[1.55] text-fg-inverse/75">
                Transaksi, inventori, dan performa outlet dalam satu dasbor yang tetap andal saat
                offline.
              </p>
            </div>

            <div className="mt-8 w-full max-w-[380px] rounded-2xl bg-surface/95 p-5 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[12px] font-semibold text-fg-muted">
                  Ringkasan Bisnis Hari Ini
                </span>
                <span className="tnum rounded-full bg-success-subtle px-2.5 py-0.5 font-mono text-[11px] font-bold text-success-text">
                  +18,4%
                </span>
              </div>
              <p className="tnum mt-2 font-mono text-[30px] font-bold leading-none tracking-tight text-fg">
                Rp 12.480.000
              </p>
              <div className="mt-4 flex flex-col items-start gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1.5 font-mono text-[10px] font-bold text-fg-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                  Offline-First Ready
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1.5 font-mono text-[10px] font-bold text-fg-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  Dual-Stock Sync
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </main>
  )
}
