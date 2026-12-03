import { QrCode } from 'lucide-react'
import { headers } from 'next/headers'
import Image from 'next/image'

export default async function HomePage() {
  const hdrs = await headers()
  const tenant = hdrs.get('x-menu-tenant') || ''

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-between px-6 py-12 text-center">
      <div className="pt-2">
        <Image
          src="/brand/godinov-menu-lockup-light.svg"
          alt="Godinov Menu"
          width={1600}
          height={400}
          priority
          className="h-15 w-auto object-contain"
        />
      </div>

      <div className="flex flex-col items-center">
        <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-[var(--brand-cobalt)] text-white shadow-sm">
          <QrCode className="size-8" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          {tenant ? `Menu Digital · ${tenant}` : 'Godinov Menu · Self Order'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Silakan pindai (scan) QR Code yang tersedia di meja outlet untuk langsung melihat daftar
          menu dan melakukan pemesanan.
        </p>
      </div>

      <footer className="flex items-center gap-2 text-xs text-slate-500">
        <span>Powered by</span>
        <Image
          src="/brand/godinov-menu-lockup-light.svg"
          alt="Godinov Menu"
          width={1600}
          height={400}
          className="h-5 w-auto object-contain opacity-90"
        />
      </footer>
    </main>
  )
}
