import type { Metadata } from 'next'

import { PromoCreateForm } from '@/features/admin/promos/components/PromoFormPage'

export const metadata: Metadata = { title: 'Buat Promo' }

export default function NewPromoPage() {
  return <PromoCreateForm />
}
