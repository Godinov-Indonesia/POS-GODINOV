import type { Metadata } from 'next'
import * as React from 'react'

import { SkeletonTable } from '@/components/ui/feedback'
import { ProductList } from '@/features/admin/products/components/ProductList'

export const metadata: Metadata = { title: 'Produk & Kategori' }

/** D-10 — docs/04 §B.1. */
export default function ProductsPage() {
  return (
    <React.Suspense fallback={<SkeletonTable />}>
      <ProductList />
    </React.Suspense>
  )
}
