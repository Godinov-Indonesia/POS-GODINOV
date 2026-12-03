'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, CreditCard, RefreshCw, Sparkles, UtensilsCrossed } from 'lucide-react'
import QRCode from 'qrcode'
import * as React from 'react'
import { toast } from 'sonner'

import { formatIDR, getPublicOrderStatus, simulateMockPayment } from '@/lib/api'

type Props = {
  tenant: string
  orderId: string
}

export function OrderStatusView({ tenant, orderId }: Props) {
  const [qrDataUrl, setQrDataUrl] = React.useState('')

  const { data: order, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ['public-order-status', tenant, orderId],
    queryFn: () => getPublicOrderStatus(tenant, orderId),
    enabled: Boolean(tenant && orderId),
    refetchInterval: (query) => {
      const current = query.state.data
      if (!current) return 3000
      if (current.order_status === 'COMPLETED' || current.order_status === 'CANCELLED') {
        return false
      }
      return 3000
    },
  })

  React.useEffect(() => {
    let active = true
    const payload = order?.qr_payload
    if (!payload) return
    QRCode.toDataURL(payload, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [order?.qr_payload])

  const simulateMut = useMutation({
    mutationFn: () => simulateMockPayment(tenant, orderId),
    onSuccess: () => {
      toast.success('Pembayaran QRIS berhasil dikonfirmasi!')
      void refetch()
    },
    onError: (err: Error) => toast.error(err.message),
  })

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
  const isPayAtCounter = order.payment_method === 'PAY_AT_COUNTER'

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

        {/* QRIS Code when unpaid */}
        {!isPaid && !isPayAtCounter && order.qr_payload && (
          <div className="mt-5 flex flex-col items-center space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-600">
              Scan QRIS ini menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
            </p>
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="QRIS Pembayaran"
                className="size-52 rounded-xl border border-slate-200 bg-white p-2"
              />
            )}
            <p className="text-xl font-extrabold text-slate-900">{formatIDR(order.total_amount)}</p>
            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                Cek Status
              </button>
              {process.env.NODE_ENV !== 'production' && (
                <button
                  type="button"
                  onClick={() => simulateMut.mutate()}
                  disabled={simulateMut.isPending}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Sparkles className="size-3.5" />
                  Simulasi Lunas
                </button>
              )}
            </div>
          </div>
        )}

        {/* Pay at Counter Instruction */}
        {!isPaid && isPayAtCounter && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left text-xs text-amber-900">
            <p className="font-bold">Silakan menuju ke kasir untuk menyelesaikan pembayaran.</p>
            <p className="mt-1">
              Sebutkan kode pesanan <strong className="font-mono">{order.order_code}</strong> atau
              nama <strong>{order.customer_name}</strong> ({order.table_label}).
            </p>
          </div>
        )}

        {/* Kitchen Order Progress */}
        {(isPaid || isPayAtCounter) && (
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
