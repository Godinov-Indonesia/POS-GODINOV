import type { Metadata } from 'next'

import { CategoryCreatePage } from '@/features/admin/categories/components/CategoryScreen'

export const metadata: Metadata = { title: 'Tambah Kategori' }

export default function NewCategoryPage() {
  return <CategoryCreatePage />
}
