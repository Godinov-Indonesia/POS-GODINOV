import type { Metadata } from 'next'

import { ReceiptDesignerPage } from '@/features/admin/receipt/components/ReceiptDesignerPage'

export const metadata: Metadata = { title: 'Pengaturan Desain Struk' }

export default function SettingsReceiptPage() {
  return <ReceiptDesignerPage />
}
