import type { Metadata } from 'next'
import { Suspense } from 'react'

import { RestockWorkspace } from '@/features/admin/inventory/components/RestockWorkspace'

export const metadata: Metadata = { title: 'Restock & Purchase Order' }

/** D-15 — docs/04 §B.1 + Purchase Order Supplier Marketplace. */
export default function RestockPage() {
  return (
    <Suspense fallback={null}>
      <RestockWorkspace />
    </Suspense>
  )
}
