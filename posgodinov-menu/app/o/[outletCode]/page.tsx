import { headers } from 'next/headers'

import { CustomerMenuView } from '@/components/CustomerMenuView'

type PageProps = {
  params: Promise<{ outletCode: string }>
  searchParams: Promise<{ tenant?: string; table?: string; sig?: string }>
}

export default async function OutletMenuPage({ params, searchParams }: PageProps) {
  const [{ outletCode }, query, hdrs] = await Promise.all([params, searchParams, headers()])
  const tenant = hdrs.get('x-menu-tenant') || query.tenant || ''
  const tableCode = query.table || ''
  const sig = query.sig || ''

  return (
    <CustomerMenuView
      tenant={tenant}
      outletCode={decodeURIComponent(outletCode)}
      tableCode={tableCode}
      sig={sig}
    />
  )
}
