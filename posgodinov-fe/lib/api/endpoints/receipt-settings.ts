import { adminRequest } from '@/lib/api/admin-client'

export type HeaderAlignment = 'CENTER' | 'LEFT'
export type SeparatorStyle = 'DASHED' | 'DOTTED' | 'EQUALS' | 'CLEAN'

export type ReceiptTemplateConfig = {
  logo_url: string
  show_logo: boolean
  header_title: string
  header_subtitle: string
  show_address: boolean
  phone_override: string
  header_note: string
  header_alignment: HeaderAlignment
  separator_style: SeparatorStyle
  show_cashier: boolean
  show_customer: boolean
  show_item_notes: boolean
  show_discount_breakdown: boolean
  show_payment_detail: boolean
  show_qr_code: boolean
  footer_text: string
  show_watermark: boolean
}

export type ReceiptSettingsResponse = {
  outlet_id: string
  outlet_name: string
  outlet_address: string
  business_name: string
  receipt_prefix: string
  template: ReceiptTemplateConfig
  can_customize_receipt: boolean
  effective_show_watermark: boolean
}

export type UpdateReceiptSettingsRequest = {
  receipt_prefix: string
  template?: ReceiptTemplateConfig
  apply_to_all_outlets?: boolean
}

export const DEFAULT_RECEIPT_TEMPLATE: ReceiptTemplateConfig = {
  logo_url: '',
  show_logo: false,
  header_title: '',
  header_subtitle: '',
  show_address: true,
  phone_override: '',
  header_note: '',
  header_alignment: 'CENTER',
  separator_style: 'DASHED',
  show_cashier: true,
  show_customer: true,
  show_item_notes: true,
  show_discount_breakdown: true,
  show_payment_detail: true,
  show_qr_code: true,
  footer_text: '',
  show_watermark: true,
}

export function sanitizeReceiptPrefix(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

function normalizeReceiptSettings(res: ReceiptSettingsResponse): ReceiptSettingsResponse {
  return {
    ...res,
    receipt_prefix: sanitizeReceiptPrefix(res.receipt_prefix || 'GNV') || 'GNV',
    template: {
      ...DEFAULT_RECEIPT_TEMPLATE,
      ...(res.template ?? {}),
    },
  }
}

export async function getOutletReceiptSettings(outletId: string): Promise<ReceiptSettingsResponse> {
  const res = await adminRequest<ReceiptSettingsResponse>(
    `/v1/business/outlets/${outletId}/receipt-settings`,
  )
  return normalizeReceiptSettings(res)
}

export async function updateOutletReceiptSettings(
  outletId: string,
  body: UpdateReceiptSettingsRequest,
): Promise<ReceiptSettingsResponse> {
  const res = await adminRequest<ReceiptSettingsResponse>(
    `/v1/business/outlets/${outletId}/receipt-settings`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  )
  return normalizeReceiptSettings(res)
}
