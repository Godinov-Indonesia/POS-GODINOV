import type { Metadata } from 'next'

import { PackageCreateForm } from '@/features/admin/promos/components/PackageFormPage'

export const metadata: Metadata = { title: 'Buat Paket Bundling' }

export default function NewPromoPackagePage() {
  return <PackageCreateForm />
}
