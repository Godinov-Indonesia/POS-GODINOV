'use client'

import { OutletQrTablesManager } from '@/features/admin/outlets/components/OutletQrTablesManager'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'

export default function AdminQrMenuPage() {
  return (
    <OutletGuard>
      {(outletId) => <OutletQrTablesManager outletId={outletId} showBackLink={false} />}
    </OutletGuard>
  )
}
