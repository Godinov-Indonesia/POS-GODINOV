'use client'

import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  ExternalLink,
  Plus,
  RefreshCw,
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
      <div className="mx-auto min-h-dvh w-full max-w-[430px] space-y-4 bg-[#F7F9FB] px-4 py-8 shadow-sm">
        <div className="h-64 animate-pulse rounded-3xl bg-white shadow-sm" />
        <div className="h-44 animate-pulse rounded-3xl bg-white shadow-sm" />
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center bg-[#F7F9FB] px-6 text-center shadow-sm">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
          <AlertCircle className="size-7" />
        </div>
        <h1 className="text-lg font-bold text-[#0F172A]">Pesanan Tidak Ditemukan</h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          {error instanceof Error ? error.message : 'Periksa kembali tautan pesanan Anda.'}
        </p>
      </div>
    )
  }

  const isPaid = order.payment_status === 'PAID'
  const isCompleted = order.order_status === 'COMPLETED'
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

  // Header Band Color: Cobalt (#004AC6) saat Lunas / Diproses, Deep Navy (#0F172A) saat Bayar di Kasir / Menunggu
  const headerBgClass = isPaid && !isCancelled ? 'bg-[#004AC6]' : 'bg-[#0F172A]'

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col justify-between gap-5 bg-[#F7F9FB] px-4 py-6 text-[#0F172A] shadow-sm">
      {/* Apple Wallet Style Digital Order Pass Card */}
      <section className="flex flex-col overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-sm">
        {/* Colored Pass Header Band */}
        <div className={`flex items-center justify-between gap-3 px-5 py-4 text-white ${headerBgClass}`}>
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">
              DIGITAL ORDER PASS
            </p>
            <h1 className="mt-0.5 truncate text-[16px] font-bold leading-snug text-white">
              {order.customer_name}
            </h1>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-white">
            {order.table_label}
          </span>
        </div>

        {/* Status Badge + Order Code + 3-Step Live Stepper */}
        <div className="flex flex-col items-center gap-5 px-5 py-6">
          {/* Status Pill */}
          <div className="flex items-center justify-center">
            {isPaid ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-bold text-[#047857]">
                <CheckCircle2 className="size-3.5 shrink-0" />
                {isPayAtCounter ? 'Lunas di Kasir' : 'Lunas via QRIS'}
              </span>
            ) : isExpiredOrFailed ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-1.5 text-xs font-bold text-[#DC2626]">
                <AlertCircle className="size-3.5 shrink-0" />
                QRIS Kedaluwarsa / Gagal
              </span>
            ) : isCancelled ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-3.5 py-1.5 text-xs font-bold text-[#475569]">
                <AlertCircle className="size-3.5 shrink-0" />
                Pesanan Dibatalkan
              </span>
            ) : isPayAtCounter ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-1.5 text-xs font-bold text-[#B45309]">
                <Clock className="size-3.5 shrink-0" />
                Bayar di Kasir
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-bold text-[#004AC6]">
                <Clock className="size-3.5 shrink-0" />
                Menunggu Bayar QRIS
              </span>
            )}
          </div>

          {/* Iconic 1-Line Order Code */}
          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
              Kode Pesanan Anda
            </span>
            <p className="tnum mt-1.5 shrink-0 whitespace-nowrap font-mono text-[32px] font-bold leading-none tracking-wider text-[#0F172A]">
              {order.order_code}
            </p>
          </div>

          {/* 3-Step Live Progress Stepper */}
          {!isExpiredOrFailed && !isCancelled && (
            <div className="grid w-full grid-cols-3 gap-2 pt-1">
              {/* Step 1: Menunggu Bayar / Lunas */}
              <div className="flex flex-col items-center gap-1.5 text-center">
                {isPaid ? (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#059669] text-white">
                    <Check className="size-3.5" strokeWidth={3} />
                  </div>
                ) : (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#B45309] font-mono text-xs font-bold text-white ring-4 ring-[#FFFBEB]">
                    1
                  </div>
                )}
                <span
                  className={`whitespace-nowrap text-[10px] font-bold ${
                    isPaid ? 'text-[#047857]' : 'text-[#B45309]'
                  }`}
                >
                  {isPaid ? 'Lunas' : 'Menunggu Bayar'}
                </span>
              </div>

              {/* Step 2: Diproses Dapur */}
              <div className="flex flex-col items-center gap-1.5 text-center">
                {isCompleted ? (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#059669] text-white">
                    <Check className="size-3.5" strokeWidth={3} />
                  </div>
                ) : isPaid ? (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#004AC6] text-white ring-4 ring-[#DBEAFE]">
                    <Coffee className="size-3.5" strokeWidth={2.5} />
                  </div>
                ) : (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-xs font-bold text-[#94A3B8]">
                    2
                  </div>
                )}
                <span
                  className={`whitespace-nowrap text-[10px] ${
                    isCompleted
                      ? 'font-bold text-[#047857]'
                      : isPaid
                        ? 'font-bold text-[#004AC6]'
                        : 'font-medium text-[#94A3B8]'
                  }`}
                >
                  Diproses Dapur
                </span>
              </div>

              {/* Step 3: Siap */}
              <div className="flex flex-col items-center gap-1.5 text-center">
                {isCompleted ? (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#059669] text-white ring-4 ring-[#ECFDF5]">
                    <Check className="size-3.5" strokeWidth={3} />
                  </div>
                ) : (
                  <div className="flex size-7 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-xs font-bold text-[#94A3B8]">
                    3
                  </div>
                )}
                <span
                  className={`whitespace-nowrap text-[10px] ${
                    isCompleted ? 'font-bold text-[#047857]' : 'font-medium text-[#94A3B8]'
                  }`}
                >
                  Siap
                </span>
              </div>
            </div>
          )}

          {/* Contextual Payment / Instruction Area */}
          {isPendingQris && (
            <div className="flex w-full flex-col items-center gap-3 rounded-2xl border border-[#DBEAFE] bg-[#F7F9FB] p-4">
              <p className="text-center text-xs leading-relaxed text-[#475569]">
                Scan QRIS ini menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
              </p>

              {expiresAtMs !== null && remainingSec !== null && (
                <div
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                    remainingSec <= 60
                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                      : 'bg-white text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  <Clock className="size-3.5 shrink-0" />
                  {remainingSec > 0 ? (
                    <span>
                      Berlaku{' '}
                      <strong className="tnum font-mono">{formatCountdown(remainingSec)}</strong>{' '}
                      (s/d {formatExpiryWib(expiresAtMs)})
                    </span>
                  ) : (
                    <span className="tnum font-mono">Batas waktu habis (00:00)</span>
                  )}
                </div>
              )}

              {qrSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrSrc}
                  alt="QRIS Pembayaran"
                  className="size-52 rounded-2xl border border-[#E2E8F0] bg-white p-2 object-contain shadow-xs"
                />
              )}

              <p className="tnum shrink-0 whitespace-nowrap font-mono text-xl font-bold text-[#0F172A]">
                {formatIDR(order.total_amount)}
              </p>

              <div className="flex w-full flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  className="flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  <RefreshCw className={`size-3.5 shrink-0 ${isFetching ? 'animate-spin' : ''}`} />
                  Cek Status Pembayaran
                </button>
                {paymentUrl && (
                  <a
                    href={paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#004AC6] text-xs font-semibold text-white hover:bg-[#003EA8]"
                  >
                    <ExternalLink className="size-3.5 shrink-0" />
                    Buka Halaman Pembayaran
                  </a>
                )}
              </div>
            </div>
          )}

          {!isPaid && !isExpiredOrFailed && !isCancelled && isPayAtCounter && (
            <div className="w-full rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3.5 text-center">
              <p className="text-xs leading-relaxed text-[#92400E]">
                Tunjukkan kode{' '}
                <strong className="tnum whitespace-nowrap font-mono font-bold text-[#B45309]">
                  {order.order_code}
                </strong>{' '}
                di kasir untuk menyelesaikan pembayaran.
              </p>
            </div>
          )}

          {isPaid && !isCancelled && (
            <div className="w-full rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3.5 text-center">
              <p className="text-xs leading-relaxed text-[#065F46]">
                {isCompleted
                  ? 'Pesanan Anda sudah siap disajikan! Terima kasih telah memesan.'
                  : 'Pembayaran diterima! Pesanan Anda sedang disiapkan oleh barista.'}
              </p>
            </div>
          )}

          {isExpiredOrFailed && (
            <div className="w-full space-y-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-left text-xs text-[#991B1B]">
              <p className="font-bold">Pembayaran QRIS Kedaluwarsa / Gagal</p>
              <p className="leading-relaxed">
                {order.payment_status === 'EXPIRED'
                  ? 'Batas waktu pembayaran QRIS telah berakhir. Silakan kembali ke menu untuk membuat pesanan baru.'
                  : 'Pembayaran QRIS gagal diproses. Silakan kembali ke menu untuk memesan ulang.'}
              </p>
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
                Kembali ke Menu
              </button>
            </div>
          )}

          {!isPaid && !isExpiredOrFailed && isCancelled && (
            <div className="w-full space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] p-4 text-center text-xs text-[#475569]">
              <p className="font-bold text-[#0F172A]">Pesanan ini telah dibatalkan.</p>
            </div>
          )}
        </div>

        {/* Ticket Notch Perforation Divider */}
        <div className="relative flex items-center">
          <div className="-ml-3.5 size-7 shrink-0 rounded-full border border-[#E2E8F0] bg-[#F7F9FB]" />
          <div className="mx-2 flex-1 border-t-2 border-dashed border-[#E2E8F0]" />
          <div className="-mr-3.5 size-7 shrink-0 rounded-full border border-[#E2E8F0] bg-[#F7F9FB]" />
        </div>

        {/* Receipt Breakdown */}
        <div className="flex flex-col gap-4 px-5 pt-4 pb-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
              Rincian Pesanan
            </span>
            {isPaid && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#047857]">
                {isPayAtCounter ? 'KASIR · LUNAS' : 'QRIS · LUNAS'}
              </span>
            )}
          </div>

          <div className="divide-y divide-[#F1F5F9] border-b border-[#E2E8F0] pb-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-snug text-[#0F172A]">
                    <span className="tnum font-mono font-bold text-[#004AC6]">
                      {item.quantity}×
                    </span>{' '}
                    {item.item_name}
                  </p>
                  {item.notes && (
                    <p className="mt-0.5 text-[11px] leading-normal text-[#64748B]">
                      Catatan: {item.notes}
                    </p>
                  )}
                </div>
                <span className="tnum shrink-0 whitespace-nowrap font-mono text-[13px] font-bold text-[#0F172A]">
                  {formatIDR(item.subtotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-[#64748B]">
              <span>Subtotal</span>
              <span className="tnum shrink-0 whitespace-nowrap font-mono font-medium text-[#475569]">
                {formatIDR(order.subtotal_amount)}
              </span>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex items-center justify-between gap-2 text-[#047857]">
                <span>Diskon Promo</span>
                <span className="tnum shrink-0 whitespace-nowrap font-mono font-semibold">
                  -{formatIDR(order.discount_amount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-2">
              <span className="text-xs font-semibold text-[#475569]">
                {isPaid ? 'Total Terbayar' : 'Total Pembayaran'}
              </span>
              <span className="tnum shrink-0 whitespace-nowrap font-mono text-[20px] font-bold text-[#0F172A]">
                {formatIDR(order.total_amount)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Footer: Secondary Button + Powered by godinov [MENU] */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={handleReturnToMenu}
          className="flex h-12 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#CBD5E1] bg-white px-4 text-[13px] font-semibold text-[#0F172A] shadow-xs transition hover:bg-[#F1F5F9]"
        >
          <Plus className="size-4 shrink-0" strokeWidth={2.5} />
          Pesan Menu Lain
        </button>

        <footer className="flex items-center justify-center gap-2 whitespace-nowrap pt-1 pb-2 text-xs text-[#64748B]">
          <span className="shrink-0">Powered by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/godinov-menu-lockup-light.svg"
            alt="Godinov Menu"
            className="h-5 w-auto shrink-0 object-contain opacity-95"
          />
        </footer>
      </div>
    </main>
  )
}
