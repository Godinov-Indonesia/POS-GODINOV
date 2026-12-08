import { adminRequest } from '@/lib/api/admin-client'
import type {
  BusinessPaymentStatus,
  CheckoutSubscriptionRequest,
  CheckoutSubscriptionResponse,
  SubscriptionInfo,
  SubscriptionInvoiceDto,
} from '@/lib/types/api'

export function getSubscription(): Promise<SubscriptionInfo> {
  return adminRequest<SubscriptionInfo>('/v1/business/subscription')
}

export function checkoutSubscription(
  body: CheckoutSubscriptionRequest,
): Promise<CheckoutSubscriptionResponse> {
  return adminRequest<CheckoutSubscriptionResponse>('/v1/business/subscription/checkout', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function listSubscriptionInvoices(): Promise<{
  invoices: SubscriptionInvoiceDto[]
}> {
  const res = await adminRequest<{ invoices?: SubscriptionInvoiceDto[] | null }>(
    '/v1/business/subscription/invoices',
  )
  return { invoices: res?.invoices ?? [] }
}

export function getSubscriptionInvoice(invoiceNumber: string): Promise<SubscriptionInvoiceDto> {
  return adminRequest<SubscriptionInvoiceDto>(
    `/v1/business/subscription/invoices/${encodeURIComponent(invoiceNumber)}`,
  )
}

export function getBusinessPaymentStatus(): Promise<BusinessPaymentStatus> {
  return adminRequest<BusinessPaymentStatus>('/v1/business/payment-status')
}
