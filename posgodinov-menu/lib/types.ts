export type PublicBusinessInfo = {
  id: string
  name: string
  menu_subdomain: string
}

export type PublicOutletInfo = {
  id: string
  serial_outlet: string
  name: string
  address: string
  cover_image_url?: string | null
  menu_pay_at_counter_enabled: boolean
}

export type PublicTableInfo = {
  table_code: string
  label: string
}

export type PublicCategoryDTO = {
  id: string
  name: string
  description: string
}

export type PublicProductDTO = {
  id: string
  name: string
  price: number
  image_url: string
  category_id?: string | null
}

export type PublicPackageItemDTO = {
  product_id: string
  name: string
  qty: number
}

export type PublicPackageDTO = {
  id: string
  name: string
  price: number
  image_url?: string | null
  category_id?: string | null
  items: PublicPackageItemDTO[]
}

export type PublicPromoSummaryDTO = {
  id: string
  name: string
  type: string
  has_code: boolean
}

export type PublicMenuResolveResponse = {
  business: PublicBusinessInfo
  outlet: PublicOutletInfo
  outlet_cover_url?: string | null
  table: PublicTableInfo
  categories: PublicCategoryDTO[]
  products: PublicProductDTO[]
  packages: PublicPackageDTO[]
  promos: PublicPromoSummaryDTO[]
}

export type MenuOrderPaymentMethod = 'QRIS' | 'PAY_AT_COUNTER'

export type MenuOrderItem = {
  id: string
  menu_order_id: string
  product_id?: string | null
  package_id?: string | null
  item_name: string
  unit_price: number
  quantity: number
  subtotal: number
  notes: string
}

export type MenuOrder = {
  id: string
  order_code: string
  business_id: string
  outlet_id: string
  table_code: string
  table_label: string
  customer_name: string
  notes: string
  payment_method: MenuOrderPaymentMethod
  payment_status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELLED'
  order_status: 'PENDING_PAYMENT' | 'NEW' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  subtotal_amount: number
  discount_amount: number
  total_amount: number
  promo_code?: string | null
  gateway_provider?: string | null
  gateway_reference?: string | null
  payment_url?: string | null
  qr_payload?: string
  qr_image_url?: string
  payment_expires_at?: string | null
  paid_at?: string | null
  created_at: string
  items: MenuOrderItem[]
}

export type CreatePublicMenuOrderRequest = {
  tenant: string
  serial_outlet: string
  table_code: string
  sig: string
  customer_name: string
  notes: string
  payment_method: MenuOrderPaymentMethod
  promo_code?: string
  items: {
    product_id?: string
    package_id?: string
    quantity: number
    notes: string
  }[]
}
