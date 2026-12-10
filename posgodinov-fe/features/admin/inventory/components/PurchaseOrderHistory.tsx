'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, PackageCheck, Truck, XCircle } from 'lucide-react'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { toast, toastApiError } from '@/components/ui/toaster'
import { MockVAPaymentModal } from '@/features/admin/inventory/components/MockVAPaymentModal'
import { ReceivePOModal } from '@/features/admin/inventory/components/ReceivePOModal'
import {
  cancelPurchaseOrder,
  listPurchaseOrders,
  payPurchaseOrderMock,
  type POStatus,
  type PurchaseOrder,
} from '@/lib/api/endpoints/purchase-orders'

const STATUS_TABS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'AWAITING_PAYMENT', label: 'Menunggu Bayar' },
  { value: 'PAID', label: 'Dibayar' },
  { value: 'PROCESSING', label: 'Diproses' },
  { value: 'SHIPPED', label: 'Dikirim' },
  { value: 'RECEIVED', label: 'Diterima' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
]

const STATUS_BADGE: Record<
  POStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  AWAITING_PAYMENT: { label: 'Menunggu Pembayaran', tone: 'warning' },
  PAID: { label: 'Sudah Dibayar', tone: 'info' },
  PROCESSING: { label: 'Diproses Supplier', tone: 'info' },
  SHIPPED: { label: 'Sedang Dikirim', tone: 'info' },
  RECEIVED: { label: 'Diterima & Masuk Stok', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
}

const formatIDR = (v: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(v)

export function PurchaseOrderHistory({ outletId }: { outletId: string }) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = React.useState('ALL')
  const [payingPO, setPayingPO] = React.useState<PurchaseOrder | null>(null)
  const [receivingPO, setReceivingPO] = React.useState<PurchaseOrder | null>(null)

  const { data: orders = [], isPending } = useQuery({
    queryKey: ['po-list', outletId, statusFilter],
    queryFn: () => listPurchaseOrders(outletId, statusFilter),
  })

  const payMutation = useMutation({
    mutationFn: (poId: string) => payPurchaseOrderMock(poId),
    onSuccess: (po) => {
      toast.success(`Pembayaran PO ${po.po_number} berhasil dikonfirmasi!`)
      setPayingPO(null)
      void queryClient.invalidateQueries({ queryKey: ['po-list'] })
      void queryClient.invalidateQueries({ queryKey: ['po-suppliers'] })
    },
    onError: (err) => toastApiError(err, 'Gagal mengonfirmasi pembayaran'),
  })

  const cancelMutation = useMutation({
    mutationFn: (poId: string) => cancelPurchaseOrder(poId, 'Dibatalkan oleh Owner'),
    onSuccess: () => {
      toast.success('PO berhasil dibatalkan')
      void queryClient.invalidateQueries({ queryKey: ['po-list'] })
    },
    onError: (err) => toastApiError(err, 'Gagal membatalkan PO'),
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setStatusFilter(t.value)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === t.value
                ? 'bg-[var(--brand-cobalt)] text-white'
                : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat Purchase Order"
          description="PO yang Anda buat untuk outlet ini akan muncul di sini."
        />
      ) : (
        <div className="space-y-3">
          {orders.map((po) => {
            const badge = STATUS_BADGE[po.status]
            return (
              <Card key={po.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-[var(--fg)]">
                          {po.po_number}
                        </span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <div className="text-xs text-[var(--fg-muted)] mt-0.5">
                        Supplier: <strong className="text-[var(--fg)]">{po.supplier_company_name || '-'}</strong> ·{' '}
                        {new Date(po.created_at).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[var(--fg-muted)]">Total PO</div>
                      <div className="font-mono text-sm font-bold text-[var(--fg)]">
                        {formatIDR(po.total_amount)}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]/60 text-xs">
                    {(po.items ?? []).map((it) => (
                      <div key={it.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span>
                          <strong className="text-[var(--fg)]">{it.product_name_snapshot}</strong>{' '}
                          <span className="text-[var(--fg-muted)]">
                            ({it.ordered_qty} {it.unit_label_snapshot})
                          </span>
                        </span>
                        <span className="font-mono font-semibold">{formatIDR(it.subtotal)}</span>
                      </div>
                    ))}
                  </div>

                  {po.courier_name && (
                    <div className="rounded-xl bg-[var(--accent-subtle)] px-3 py-2 text-xs text-[var(--fg)] flex items-center gap-2">
                      <Truck className="size-3.5 text-[var(--brand-cobalt)] shrink-0" />
                      <span>
                        Dikirim via <strong>{po.courier_name}</strong>
                        {po.tracking_number ? ` · Resi: ${po.tracking_number}` : ''}
                      </span>
                    </div>
                  )}

                  {po.status === 'AWAITING_PAYMENT' && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                      <Button
                        size="sm"
                        variant="neutral"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(po.id)}
                      >
                        <XCircle className="size-3.5" /> Batalkan
                      </Button>
                      <Button size="sm" variant="primary" onClick={() => setPayingPO(po)}>
                        <CreditCard className="size-3.5" /> Bayar (Static VA)
                      </Button>
                    </div>
                  )}

                  {po.status === 'SHIPPED' && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                      <Button size="sm" variant="primary" onClick={() => setReceivingPO(po)}>
                        <PackageCheck className="size-3.5" /> Konfirmasi Barang Diterima
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <MockVAPaymentModal
        po={payingPO}
        isPaying={payMutation.isPending}
        onClose={() => setPayingPO(null)}
        onConfirmPaid={(id) => payMutation.mutate(id)}
      />

      <ReceivePOModal
        po={receivingPO}
        outletId={outletId}
        onClose={() => setReceivingPO(null)}
      />
    </div>
  )
}
