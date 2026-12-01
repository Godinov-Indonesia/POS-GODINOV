import type { Metadata } from 'next'

import { PromoEditForm } from '@/features/admin/promos/components/PromoFormPage'

export const metadata: Metadata = { title: 'Edit Promo' }

export default async function EditPromoPage(props: PageProps<'/admin/promos/[promoId]/edit'>) {
  const { promoId } = await props.params
  return <PromoEditForm promoId={promoId} />
}
