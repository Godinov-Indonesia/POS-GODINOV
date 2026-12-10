export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    [key: string]: unknown;
  };
}

export type SupplierVerificationStatus =
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "REJECTED"
  | "SUSPENDED";

export interface Supplier {
  id: string;
  email: string;
  company_name: string;
  pic_name: string;
  phone: string;
  address: string;
  city: string;
  logo_url: string;
  description: string;
  verification_status: SupplierVerificationStatus;
  rejection_reason: string;
  static_va_bank: string;
  static_va_number: string;
  static_va_account_name: string;
  payment_instructions: string;
  ad_credit_balance: number;
  created_at: string;
  updated_at: string;
}

export type SupplierProductApprovalStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "TAKEDOWN";

export interface SupplierProduct {
  id: string;
  supplier_id: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  image_url: string;
  unit_label: string;
  suggested_base_unit: string;
  suggested_base_qty: number;
  price: number;
  min_order_qty: number;
  stock_qty: number;
  approval_status: SupplierProductApprovalStatus;
  rejection_reason: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UploadSignatureResponse {
  signature: string;
  timestamp: number;
  api_key: string;
  cloud_name: string;
  folder: string;
}

export type POStatus =
  | "AWAITING_PAYMENT"
  | "PAID"
  | "PROCESSING"
  | "SHIPPED"
  | "RECEIVED"
  | "CANCELLED";

export interface PaymentVASnapshot {
  bank: string;
  va_number: string;
  account_name: string;
  instructions: string;
}

export interface PurchaseOrderItem {
  id: string;
  po_id: string;
  supplier_product_id: string;
  product_name_snapshot: string;
  unit_label_snapshot: string;
  unit_price_snapshot: number;
  ordered_qty: number;
  received_qty?: number | null;
  subtotal: number;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  business_id: string;
  business_name_snapshot: string;
  outlet_id: string;
  outlet_name_snapshot: string;
  supplier_id: string;
  status: POStatus;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  payment_va_snapshot: PaymentVASnapshot;
  payment_method: string;
  paid_at?: string | null;
  shipped_at?: string | null;
  courier_name: string;
  tracking_number: string;
  shipping_note: string;
  received_at?: string | null;
  owner_notes: string;
  cancelled_reason: string;
  cancelled_by_role: string;
  created_at: string;
  items?: PurchaseOrderItem[];
}

export type SupplierAdPlacement =
  | "PO_HERO_CAROUSEL"
  | "DASHBOARD_CAROUSEL"
  | "DASHBOARD_POPUP";

export type SupplierAdApprovalStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "PAUSED"
  | "TAKEDOWN";

export interface SupplierAd {
  id: string;
  supplier_id: string;
  supplier_product_id: string;
  title: string;
  subtitle: string;
  image_url: string;
  cta_label: string;
  placement: SupplierAdPlacement;
  approval_status: SupplierAdApprovalStatus;
  rejection_reason: string;
  cost_per_impression: number;
  cost_per_click: number;
  daily_budget_credits?: number | null;
  total_budget_credits?: number | null;
  spent_credits: number;
  impression_count: number;
  click_count: number;
  priority: number;
  skip_delay_seconds: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  created_at: string;
  product_name?: string;
  product_price?: number;
  product_unit_label?: string;
}

export interface SupplierCreditTransaction {
  id: string;
  supplier_id: string;
  tx_type: string;
  amount: number;
  balance_after: number;
  reference_type: string;
  note: string;
  created_at: string;
}

export interface SupplierCreditsSummary {
  balance: number;
  transactions: SupplierCreditTransaction[];
}
