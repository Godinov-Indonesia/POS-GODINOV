import type { Metadata } from 'next'

import { PackageList } from '@/features/admin/promos/components/PackageList'

export const metadata: Metadata = { title: 'Paket Bundling' }

export default function PromoPackagesPage() {
  return <PackageList />
}
