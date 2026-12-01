'use client'

import { Crown } from 'lucide-react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { Banner } from '@/components/ui/feedback'

export function ReceiptPlanGateBanner({ planName }: { planName: string }) {
  return (
    <Banner tone="warning" className="[&>div]:flex-1">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <Crown className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="text-pos-sm">
            <p className="font-semibold text-fg">
              Desain struk kustom &amp; hapus watermark hanya tersedia di paket Pro dan Enterprise.
            </p>
            <p className="text-fg-muted">
              Paket Anda saat ini ({planName}) tetap bisa mengatur dan menyimpan{' '}
              <strong className="text-fg">Prefix Kode Struk</strong> secara gratis, namun
              kustomisasi logo, layout, visibilitas field, dan penghapusan watermark dikunci hingga
              upgrade.
            </p>
          </div>
        </div>
        <Link href="/admin/subscription" className="shrink-0">
          <Button size="sm">Upgrade Paket</Button>
        </Link>
      </div>
    </Banner>
  )
}
