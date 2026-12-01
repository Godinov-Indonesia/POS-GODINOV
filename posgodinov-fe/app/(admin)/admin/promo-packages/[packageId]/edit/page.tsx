import type { Metadata } from 'next'

import { PackageEditForm } from '@/features/admin/promos/components/PackageFormPage'

export const metadata: Metadata = { title: 'Edit Paket Bundling' }

export default async function EditPromoPackagePage(
  props: PageProps<'/admin/promo-packages/[packageId]/edit'>,
) {
  const { packageId } = await props.params
  return <PackageEditForm packageId={packageId} />
}
