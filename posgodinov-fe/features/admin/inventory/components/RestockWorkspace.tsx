'use client'

import { ClipboardList, PackagePlus, ShoppingBag } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import * as React from 'react'

import { PurchaseOrderHistory } from '@/features/admin/inventory/components/PurchaseOrderHistory'
import { PurchaseOrderWorkspace } from '@/features/admin/inventory/components/PurchaseOrderWorkspace'
import { RestockForm } from '@/features/admin/inventory/components/RestockForm'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'

type RestockTab = 'manual' | 'po' | 'history'

export function RestockWorkspace() {
  const searchParams = useSearchParams()
  const initialTab = (searchParams.get('tab') as RestockTab) || 'manual'
  const supplierId = searchParams.get('supplierId') || undefined
  const productId = searchParams.get('productId') || undefined

  const [tab, setTab] = React.useState<RestockTab>(
    initialTab === 'po' || initialTab === 'history' ? initialTab : 'manual',
  )
  const [lowStockIds, setLowStockIds] = React.useState<string[]>([])

  React.useEffect(() => {
    const qTab = searchParams.get('tab')
    if (qTab === 'po' || qTab === 'history' || qTab === 'manual') {
      setTab(qTab)
    }
  }, [searchParams])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3 print:hidden">
        <button
          type="button"
          onClick={() => setTab('manual')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'manual'
              ? 'bg-[var(--brand-cobalt)] text-white'
              : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border)] hover:bg-[var(--bg-muted)]'
          }`}
        >
          <PackagePlus className="size-4" />
          Restock Langsung
        </button>
        <button
          type="button"
          onClick={() => setTab('po')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'po'
              ? 'bg-[var(--brand-cobalt)] text-white'
              : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border)] hover:bg-[var(--bg-muted)]'
          }`}
        >
          <ShoppingBag className="size-4" />
          Purchase Order
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'history'
              ? 'bg-[var(--brand-cobalt)] text-white'
              : 'bg-[var(--surface)] text-[var(--fg-muted)] border border-[var(--border)] hover:bg-[var(--bg-muted)]'
          }`}
        >
          <ClipboardList className="size-4" />
          Riwayat PO
        </button>
      </div>

      {tab === 'manual' && (
        <RestockForm
          onCreatePO={(ids) => {
            setLowStockIds(ids)
            setTab('po')
          }}
        />
      )}

      {tab === 'po' && (
        <div className="flex flex-col gap-4">
          <PageHeader
            title="Purchase Order ke Supplier"
            description="Pilih supplier terverifikasi (diprioritaskan sesuai history pembelian) dan selesaikan pembayaran Static VA."
          />
          <OutletGuard>
            {(outletId) => (
              <PurchaseOrderWorkspace
                outletId={outletId}
                initialSupplierId={supplierId}
                initialProductId={productId}
                lowStockMaterialIds={lowStockIds.length > 0 ? lowStockIds : undefined}
                onOrderPaid={() => setTab('history')}
              />
            )}
          </OutletGuard>
        </div>
      )}

      {tab === 'history' && (
        <div className="flex flex-col gap-4">
          <PageHeader
            title="Riwayat Purchase Order"
            description="Pantau status pembayaran, pengiriman supplier, dan penerimaan barang outlet."
          />
          <OutletGuard>{(outletId) => <PurchaseOrderHistory outletId={outletId} />}</OutletGuard>
        </div>
      )}
    </div>
  )
}
