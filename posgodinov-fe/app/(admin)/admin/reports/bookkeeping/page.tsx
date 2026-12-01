import type { Metadata } from 'next'

import { BookkeepingPage } from '@/features/admin/reports/components/BookkeepingPage'

export const metadata: Metadata = { title: 'Pembukuan & Laba Rugi' }

export default function BookkeepingRoutePage() {
  return <BookkeepingPage />
}
