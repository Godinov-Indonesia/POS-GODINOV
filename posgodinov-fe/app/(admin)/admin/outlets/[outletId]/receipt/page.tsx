import type { Metadata } from 'next'

import { ReceiptDesignerPage } from '@/features/admin/receipt/components/ReceiptDesignerPage'

export const metadata: Metadata = { title: 'Desain Struk Outlet' }

export default async function OutletReceiptPage(
  props: PageProps<'/admin/outlets/[outletId]/receipt'>,
) {
  const { outletId } = await props.params
  return <ReceiptDesignerPage outletId={outletId} />
}
