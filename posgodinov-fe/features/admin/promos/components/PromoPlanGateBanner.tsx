'use client'

import { Crown } from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Banner } from '@/components/ui/feedback'

export function PromoPlanGateBanner({ planName }: { planName: string }) {
  return (
    <Banner tone="warning" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <Crown className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
        <div className="text-pos-sm">
          <p className="font-semibold text-fg">
            Fitur Promo Engine & Paket Bundling hanya tersedia di paket Pro dan Enterprise.
          </p>
          <p className="text-fg-muted">
            Paket Anda saat ini ({planName}) dapat melihat halaman ini, namun pembuatan atau
            perubahan promo dikunci hingga upgrade.
          </p>
        </div>
      </div>
      <Link href="/admin/subscription" className="shrink-0">
        <Button size="sm">Upgrade Paket</Button>
      </Link>
    </Banner>
  )
}
