import type { Metadata } from 'next'

import { PromoList } from '@/features/admin/promos/components/PromoList'

export const metadata: Metadata = { title: 'Promo & Kupon' }

export default function PromosPage() {
  return <PromoList />
}
