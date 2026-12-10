'use client'

import { CheckCircle2, Copy, Landmark, X } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import type { PurchaseOrder } from '@/lib/api/endpoints/purchase-orders'

const formatIDR = (v: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(v)

export function MockVAPaymentModal({
  po,
  isPaying,
  onClose,
  onConfirmPaid,
}: {
  po: PurchaseOrder | null
  isPaying: boolean
  onClose: () => void
  onConfirmPaid: (poId: string) => void
}) {
  if (!po) return null

  const va = po.payment_va_snapshot

  const copyVA = async () => {
    if (!va?.va_number) return
    await navigator.clipboard.writeText(va.va_number)
    toast.success('Nomor Static VA disalin')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-[var(--brand-cobalt)] text-white flex items-center justify-center shrink-0">
              <Landmark className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--fg)]">Pembayaran Purchase Order</h2>
              <p className="text-xs text-[var(--fg-muted)] font-mono">{po.po_number}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0F172A] text-white p-4 space-y-3">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Virtual Account {va?.bank || 'BCA'}</span>
            <span className="rounded-full bg-blue-500/20 text-blue-200 px-2 py-0.5 font-semibold">
              Static Mock VA
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-lg font-bold tracking-wider">
              {va?.va_number || '-'}
            </span>
            <button
              type="button"
              onClick={copyVA}
              className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="size-3.5" /> Salin
            </button>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-white/10">
            <span>Penerima: {va?.account_name || po.supplier_company_name || '-'}</span>
            <span className="font-mono text-sm font-bold text-white">
              {formatIDR(po.total_amount)}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--bg-muted)] p-3.5 text-xs text-[var(--fg-muted)] space-y-1">
          <div className="font-semibold text-[var(--fg)]">Instruksi Pembayaran:</div>
          <p className="leading-relaxed">
            {va?.instructions ||
              'Lakukan transfer sesuai nominal tagihan ke nomor Static VA di atas, lalu konfirmasi pembayaran.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="neutral" size="sm" onClick={onClose}>
            Bayar Nanti
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isPaying}
            onClick={() => onConfirmPaid(po.id)}
          >
            <CheckCircle2 className="size-4" />
            {isPaying ? 'Memproses...' : 'Saya Sudah Bayar'}
          </Button>
        </div>
      </div>
    </div>
  )
}
