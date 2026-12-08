'use client'

import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import QRCode from 'qrcode'
import * as React from 'react'

import { formatIDR, getPublicOrderStatus } from '@/lib/api'

type Props = {
  tenant: string
  orderId: string
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatExpiryWib(ms: number): string {
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms))
  return `${formatted.replace('.', ':')} WIB`
}

export function OrderStatusView({ tenant, orderId }: Props) {
  const router = useRouter()
  const [qrState, setQrState] = React.useState<{
    payload: string
    dataUrl: string
    failed: boolean
  }>({
    payload: '',
    dataUrl: '',
    failed: false,
  })
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now())

  const { data: order, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ['public-order-status', tenant, orderId],
    queryFn: () => getPublicOrderStatus(tenant, orderId),
    enabled: Boolean(tenant && orderId),
    refetchInterval: (query) => {
      const current = query.state.data
      if (!current) return 3000
      if (
        current.order_status === 'COMPLETED' ||
        current.order_status === 'CANCELLED' ||
        current.payment_status === 'EXPIRED' ||
        current.payment_status === 'FAILED' ||
        current.payment_status === 'CANCELLED'
      ) {
        return false
      }
      return 3000
    },
  })

  React.useEffect(() => {
    let active = true
    const payload = order?.qr_payload?.trim() ?? ''
    if (!payload) return
    QRCode.toDataURL(payload, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrState({ payload, dataUrl: url, failed: false })
      })
      .catch(() => {
        if (active) setQrState({ payload, dataUrl: '', failed: true })
      })
    return () => {
      active = false
    }
  }, [order?.qr_payload])

  const parsedExpiresAt = order?.payment_expires_at ? Date.parse(order.payment_expires_at) : NaN
  const expiresAtMs = Number.isNaN(parsedExpiresAt) ? null : parsedExpiresAt

  const isPendingQris =
    order?.payment_method === 'QRIS' && order?.payment_status === 'PENDING'

  React.useEffect(() => {
    if (!isPendingQris || expiresAtMs === null) return
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [isPendingQris, expiresAtMs])

  const handleReturnToMenu = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
    } else {
      router.push('/')
    }
  }

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-10 space-y-4">
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-md px-6 py-12 text-center">
        <h1 className="text-lg font-bold text-slate-900">Pesanan Tidak Ditemukan</h1>
        <p className="mt-1 text-sm text-slate-600">
          {error instanceof Error ? error.message : 'Periksa kembali tautan pesanan Anda.'}
        </p>
      </div>
    )
  }

  const isPaid = order.payment_status === 'PAID'
  const isExpiredOrFailed =
    order.payment_status === 'EXPIRED' || order.payment_status === 'FAILED'
  const isCancelled =
    order.payment_status === 'CANCELLED' || order.order_status === 'CANCELLED'
  const isPayAtCounter = order.payment_method === 'PAY_AT_COUNTER'

  const qrPayload = order.qr_payload?.trim() ?? ''
  const qrImageUrl = order.qr_image_url?.trim() ?? ''
  const localQrUrl = qrPayload && qrState.payload === qrPayload ? qrState.dataUrl : ''
  const localQrFailed = qrPayload !== '' && qrState.payload === qrPayload && qrState.failed
  const qrSrc = qrPayload ? localQrUrl || (localQrFailed ? qrImageUrl : '') : qrImageUrl

  const rawPaymentUrl = order.payment_url?.trim() ?? ''
  const paymentUrl = /^https?:\/\//i.test(rawPaymentUrl) ? rawPaymentUrl : ''

  const remainingSec =
    expiresAtMs !== null ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000)) : null

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md space-y-4 px-4 py-6">
      {/* Status Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-center">
        <div className="mb-2 flex items-center justify-center">
          {isPaid ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="size-4" />
              Pembayaran Lunas
            </span>
          ) : isExpiredOrFailed ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
              <AlertCircle className="size-4" />
              Pembayaran QRIS Kedaluwarsa / Gagal
            </span>
          ) : isCancelled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
              <AlertCircle className="size-4" />
              Pesanan Dibatalkan
            </span>
          ) : isPayAtCounter ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <CreditCard className="size-4" />
              Bayar di Kasir
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              <Clock className="size-4" />
              Menunggu Pembayaran QRIS
            </span>
          )}
        </div>

        <p className="font-mono text-2xl font-extrabold tracking-tight text-slate-900">
          {order.order_code}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Pemesan: <strong className="text-slate-900">{order.customer_name}</strong> ·{' '}
          <strong className="text-slate-900">{order.table_label}</strong>
        </p>

        {/* QRIS Payment when PENDING */}
        {isPendingQris && (
          <div className="mt-5 flex flex-col items-center space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-600">
              Scan QRIS ini menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
            </p>
            {expiresAtMs !== null && remainingSec !== null && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  remainingSec <= 60
                    ? 'bg-red-50 text-red-700'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Clock className="size-3.5" />
                {remainingSec > 0 ? (
                  <span>
                    Berlaku{' '}
                    <strong className="font-mono tabular-nums">
                      {formatCountdown(remainingSec)}
                    </strong>{' '}
                    (s/d {formatExpiryWib(expiresAtMs)})
                  </span>
                ) : (
                  <span className="font-mono tabular-nums">Batas waktu habis (00:00)</span>
                )}
              </div>
            )}
            {qrSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrSrc}
                alt="QRIS Pembayaran"
                className="size-52 rounded-xl border border-slate-200 bg-white p-2 object-contain"
              />
            )}
            <p className="text-xl font-extrabold text-slate-900">{formatIDR(order.total_amount)}</p>
            <div className="flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                Cek Status
              </button>
              {paymentUrl && (
                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ExternalLink className="size-3.5" />
                  Buka Halaman Pembayaran
                </a>
              )}
            </div>
          </div>
        )}

        {/* Expired / Failed Banner */}
        {isExpiredOrFailed && (
          <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-left text-xs text-red-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
              <div>
                <p className="font-bold">Pembayaran QRIS Kedaluwarsa / Gagal</p>
                <p className="mt-1 text-red-800">
                  {order.payment_status === 'EXPIRED'
                    ? 'Batas waktu pembayaran QRIS telah berakhir. Silakan kembali ke menu untuk membuat pesanan baru.'
                    : 'Pembayaran QRIS gagal diproses. Silakan kembali ke menu untuk memesan ulang.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReturnToMenu}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-xs font-semibold text-white hover:bg-red-700"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Menu
            </button>
          </div>
        )}

        {/* Cancelled Banner */}
        {!isPaid && !isExpiredOrFailed && isCancelled && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs text-slate-700">
            <p className="font-bold text-slate-900">Pesanan ini telah dibatalkan.</p>
            <button
              type="button"
              onClick={handleReturnToMenu}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Menu
            </button>
          </div>
        )}

        {/* Pay at Counter Instruction */}
        {!isPaid && !isExpiredOrFailed && !isCancelled && isPayAtCounter && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left text-xs text-amber-900">
            <p className="font-bold">Silakan menuju ke kasir untuk menyelesaikan pembayaran.</p>
            <p className="mt-1">
              Sebutkan kode pesanan <strong className="font-mono">{order.order_code}</strong> atau
              nama <strong>{order.customer_name}</strong> ({order.table_label}).
            </p>
          </div>
        )}

        {/* Kitchen Order Progress */}
        {(isPaid || (isPayAtCounter && !isCancelled && !isExpiredOrFailed)) && (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
            <UtensilsCrossed className="size-4 text-blue-600" />
            <span>
              Status Dapur:{' '}
              {order.order_status === 'NEW'
                ? 'Menunggu Konfirmasi Kasir'
                : order.order_status === 'PREPARING'
                  ? 'Sedang Disiapkan'
                  : order.order_status === 'COMPLETED'
                    ? 'Selesai Disajikan'
                    : order.order_status === 'CANCELLED'
                      ? 'Dibatalkan'
                      : order.order_status}
            </span>
          </div>
        )}
      </section>

      {/* Rincian Pesanan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Rincian Pesanan</h2>
        <div className="divide-y divide-slate-100">
          {order.items.map((item) => (
            <div key={item.id} className="py-2.5 flex items-start justify-between gap-2 text-sm">
              <div>
                <p className="font-medium text-slate-900">
                  {item.quantity}x {item.item_name}
                </p>
                {item.notes && <p className="text-xs text-slate-500">Catatan: {item.notes}</p>}
              </div>
              <span className="font-semibold text-slate-900">{formatIDR(item.subtotal)}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-200 pt-3 space-y-1 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatIDR(order.subtotal_amount)}</span>
          </div>
          {order.discount_amount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Diskon Promo</span>
              <span>-{formatIDR(order.discount_amount)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1 text-base font-extrabold text-slate-900">
            <span>Total</span>
            <span>{formatIDR(order.total_amount)}</span>
          </div>
        </div>
      </section>
      {/* Footer Branding */}
      <footer className="flex items-center justify-center gap-2 pt-2 pb-4 text-xs text-slate-500">
        <span>Powered by</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/godinov-menu-lockup-light.svg"
          alt="Godinov Menu"
          className="h-5 w-auto object-contain opacity-90"
        />
      </footer>
    </main>
  )
}
