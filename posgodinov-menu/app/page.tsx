import { QrCode } from 'lucide-react'
import { headers } from 'next/headers'

export default async function HomePage() {
  const hdrs = await headers()
  const tenant = hdrs.get('x-menu-tenant') || ''

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
        <QrCode className="size-8" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900">
        {tenant ? `Menu Digital · ${tenant}` : 'Godinov Menu · Self Order'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Silakan pindai (scan) QR Code yang tersedia di meja outlet untuk langsung melihat daftar
        menu dan melakukan pemesanan.
      </p>
    </main>
  )
}
