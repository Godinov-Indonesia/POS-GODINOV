import { headers } from 'next/headers'

import { OrderStatusView } from '@/components/OrderStatusView'

type PageProps = {
  params: Promise<{ orderId: string }>
  searchParams: Promise<{ tenant?: string }>
}

export default async function OrderStatusPage({ params, searchParams }: PageProps) {
  const [{ orderId }, query, hdrs] = await Promise.all([params, searchParams, headers()])
  const tenant = hdrs.get('x-menu-tenant') || query.tenant || ''

  return <OrderStatusView tenant={tenant} orderId={orderId} />
}
