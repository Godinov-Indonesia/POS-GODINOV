import type { Metadata } from 'next'

import { PaymentSettingsPage } from '@/features/admin/settings/components/PaymentSettingsPage'

export const metadata: Metadata = { title: 'Pengaturan Pembayaran' }

export default function SettingsPaymentPage() {
  return <PaymentSettingsPage />
}
