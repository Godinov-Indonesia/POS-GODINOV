import type { Metadata } from 'next'

import { ShiftReconciliationDetailPage } from '@/features/admin/reports/components/ShiftReconciliationDetailPage'

export const metadata: Metadata = { title: 'Detail Rekonsiliasi Shift' }

export default async function ShiftReconciliationDetailRoutePage(props: {
  params: Promise<{ shiftId: string }>
  searchParams: Promise<{ outlet?: string }>
}) {
  const { shiftId } = await props.params
  const { outlet } = await props.searchParams
  return <ShiftReconciliationDetailPage shiftId={shiftId} outletIdParam={outlet} />
}
