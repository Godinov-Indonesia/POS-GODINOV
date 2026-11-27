import type { Metadata } from 'next'

import { OutletQrTablesManager } from '@/features/admin/outlets/components/OutletQrTablesManager'

export const metadata: Metadata = { title: 'QR Meja & Self-Order' }

export default async function OutletTablesPage(
  props: PageProps<'/admin/outlets/[outletId]/tables'>,
) {
  const { outletId } = await props.params
  return <OutletQrTablesManager outletId={outletId} />
}
