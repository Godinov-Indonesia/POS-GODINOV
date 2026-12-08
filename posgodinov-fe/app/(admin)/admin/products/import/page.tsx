import type { Metadata } from 'next'
import * as React from 'react'

import { SkeletonTable } from '@/components/ui/feedback'
import { ProductImport } from '@/features/admin/products/components/ProductImport'

export const metadata: Metadata = { title: 'Impor Massal' }

/** D-12 — docs/04 §B.1. */
export default function ImportProductsPage() {
  return (
    <React.Suspense fallback={<SkeletonTable />}>
      <ProductImport />
    </React.Suspense>
  )
}
