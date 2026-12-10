import { adminRequest, adminRequestList } from '@/lib/api/admin-client'

export type POStatus =
  | 'AWAITING_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'RECEIVED'
  | 'CANCELLED'

export interface PaymentVASnapshot {
  bank: string
  va_number: string
  account_name: string
  instructions: string
}

export interface RankedSupplier {
  id: string
  company_name: string
  pic_name: string
  phone: string
  city: string
  logo_url: string
  description: string
  static_va_bank: string
  history_order_count: number
  last_ordered_at?: string | null
  active_product_count: number
  is_previously_ordered: boolean
}

export interface RankedSupplierProduct {
  id: string
  supplier_id: string
  sku: string
  name: string
  category: string
  description: string
  image_url: string
  unit_label: string
  suggested_base_unit: string
  suggested_base_qty: number
  price: number
  min_order_qty: number
  stock_qty: number
  history_order_count: number
  last_ordered_at?: string | null
  last_unit_price: number
  mapped_raw_material_id?: string | null
  conversion_to_base_unit?: number | null
  is_previously_ordered: boolean
  is_low_stock_match: boolean
}

export interface PurchaseOrderItem {
  id: string
  po_id: string
  supplier_product_id: string
  product_name_snapshot: string
  unit_label_snapshot: string
  unit_price_snapshot: number
  ordered_qty: number
  received_qty?: number | null
  subtotal: number
  mapped_raw_material_id?: string | null
  conversion_to_base_unit?: number | null
}

export interface PurchaseOrder {
  id: string
  po_number: string
  business_id: string
  business_name_snapshot: string
  outlet_id: string
  outlet_name_snapshot: string
  supplier_id: string
  supplier_company_name?: string
  supplier_phone?: string
  supplier_city?: string
  status: POStatus
  subtotal: number
  shipping_fee: number
  total_amount: number
  payment_va_snapshot: PaymentVASnapshot
  payment_method: string
  paid_at?: string | null
  shipped_at?: string | null
  courier_name: string
  tracking_number: string
  shipping_note: string
  received_at?: string | null
  owner_notes: string
  cancelled_reason: string
  cancelled_by_role: string
  created_at: string
  items?: PurchaseOrderItem[]
}

export interface CreatePOPayload {
  outlet_id: string
  supplier_id: string
  owner_notes?: string
  items: {
    supplier_product_id: string
    ordered_qty: number
    mapped_raw_material_id?: string | null
    conversion_to_base_unit?: number | null
  }[]
}

export function listPOSuppliers(search?: string): Promise<RankedSupplier[]> {
  const qs = new URLSearchParams()
  if (search?.trim()) qs.set('search', search.trim())
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return adminRequestList<RankedSupplier>(`/v1/business/po/suppliers${suffix}`)
}

export function listPOSupplierProducts(
  supplierId: string,
  outletId: string,
  opts?: { search?: string; rawMaterialIds?: string[] },
): Promise<RankedSupplierProduct[]> {
  const qs = new URLSearchParams({ outlet_id: outletId })
  if (opts?.search?.trim()) qs.set('search', opts.search.trim())
  if (opts?.rawMaterialIds?.length) {
    qs.set('raw_material_ids', opts.rawMaterialIds.join(','))
  }
  return adminRequestList<RankedSupplierProduct>(
    `/v1/business/po/suppliers/${supplierId}/products?${qs.toString()}`,
  )
}

export function createPurchaseOrder(payload: CreatePOPayload): Promise<PurchaseOrder> {
  return adminRequest<PurchaseOrder>('/v1/business/po', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function listPurchaseOrders(outletId: string, status?: string): Promise<PurchaseOrder[]> {
  const qs = new URLSearchParams({ outlet_id: outletId, limit: '50' })
  if (status && status !== 'ALL') qs.set('status', status)
  return adminRequestList<PurchaseOrder>(`/v1/business/po?${qs.toString()}`)
}

export function payPurchaseOrderMock(poId: string): Promise<PurchaseOrder> {
  return adminRequest<PurchaseOrder>(`/v1/business/po/${poId}/pay-mock`, {
    method: 'POST',
  })
}

export function cancelPurchaseOrder(poId: string, reason?: string): Promise<PurchaseOrder> {
  return adminRequest<PurchaseOrder>(`/v1/business/po/${poId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason || '' }),
  })
}

export interface ReceivePOItemPayload {
  item_id: string
  received_qty: number
  raw_material_id?: string
  create_raw_material?: {
    name: string
    unit: string
    package_unit?: string
    quantity_per_package?: number
  }
  conversion_to_base_unit: number
}

export interface ReceivePOPayload {
  items: ReceivePOItemPayload[]
}

export function receivePurchaseOrder(
  poId: string,
  payload: ReceivePOPayload,
): Promise<PurchaseOrder> {
  return adminRequest<PurchaseOrder>(`/v1/business/po/${poId}/receive`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export interface SupplierPromoAd {
  id: string
  supplier_id: string
  supplier_product_id: string
  title: string
  subtitle: string
  image_url: string
  cta_label: string
  placement: string
  supplier_company_name?: string
  product_name?: string
  product_price?: number
  product_unit_label?: string
}

export function listPOHeroPromos(): Promise<SupplierPromoAd[]> {
  return adminRequestList<SupplierPromoAd>('/v1/business/po/promos')
}

export function recordSupplierAdImpression(adId: string): Promise<void> {
  return adminRequest<void>(`/v1/business/supplier-ads/${adId}/impression`, {
    method: 'POST',
  })
}

export function recordSupplierAdClick(adId: string): Promise<void> {
  return adminRequest<void>(`/v1/business/supplier-ads/${adId}/click`, {
    method: 'POST',
  })
}
