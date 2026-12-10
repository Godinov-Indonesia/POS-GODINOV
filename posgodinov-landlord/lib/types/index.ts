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

export interface ApiErrorResponse {
  success: false;
  message: string;
  error?: string;
  details?: Record<string, unknown>;
  code?: string;
}

export interface LandlordUser {
  id: string;
  name: string;
  email: string;
  role: "SUPERADMIN" | "FINANCE" | "SUPPORT" | string;
  is_active: boolean;
  last_login_at?: string;
  created_at: string;
}

export interface LandlordLoginResponse {
  access_token: string;
  user: LandlordUser;
}

export interface LandlordMetricsOverview {
  total_businesses: number;
  active_businesses: number;
  suspended_businesses: number;
  businesses_by_plan: Record<string, number>;
  estimated_mrr_minor: number;
}

export interface BusinessWithSubscription {
  id: string;
  serial_business: string;
  email: string;
  name: string;
  owner_name: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  subscription_status: "ACTIVE" | "TRIAL" | "PAST_DUE" | "EXPIRED" | "SUSPENDED" | string;
  subscription_expires_at?: string;
  merchant_payment_mode?: "PLATFORM_MANAGED" | "DISABLED";
  xendit_sub_account_id?: string | null;
  created_at: string;
}

export interface SaaSFeature {
  key: string;
  name: string;
  description: string;
  category: "CORE" | "INVENTORY" | "STAFF" | "REPORTS" | "INTEGRATION" | string;
  value_type: "NUMERIC_LIMIT" | "BOOLEAN_FLAG" | string;
  unit?: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface PlanFeature {
  id: string;
  plan_id: string;
  feature_key: string;
  is_enabled: boolean;
  limit_value: number; // -1 = Unlimited
  extra_config?: Record<string, unknown>;
  updated_at: string;
  feature?: SaaSFeature;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_minor: number;
  billing_cycle: "MONTHLY" | "YEARLY" | string;
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  features?: PlanFeature[];
}

export interface UpdatePlanPayload {
  name?: string;
  description?: string;
  price_minor?: number;
  billing_cycle?: string;
  is_public?: boolean;
  is_active?: boolean;
  sort_order?: number;
}

export interface TenantFeatureOverride {
  id: string;
  business_id: string;
  feature_key: string;
  override_type: "ADD_LIMIT" | "SET_LIMIT" | "ENABLE_FLAG" | "DISABLE_FLAG" | string;
  value_bool?: boolean;
  value_numeric?: number;
  reason?: string;
  expires_at?: string;
  created_at: string;
}

export interface Subscription {
  id: string;
  business_id: string;
  plan_id: string;
  status: string;
  started_at: string;
  expires_at?: string;
  auto_renew: boolean;
  created_at: string;
  updated_at: string;
  plan?: Plan;
}

export interface MerchantWallet {
  id: string;
  business_id: string;
  balance_minor: number;
  held_balance_minor: number;
  updated_at: string;
}

export interface BusinessDetailResponse {
  business: {
    id: string;
    serial_business: string;
    email: string;
    name: string;
    owner_name: string;
    phone_number?: string;
    address?: string;
    status?: string;
    merchant_payment_mode?: "PLATFORM_MANAGED" | "DISABLED";
    xendit_sub_account_id?: string | null;
    xendit_account_type?: string | null;
    xendit_account_status?: string | null;
    xendit_account_email?: string | null;
    xendit_invited_at?: string | null;
    xendit_synced_at?: string | null;
    created_at: string;
  };
  subscription?: Subscription;
  wallet?: MerchantWallet;
  overrides?: TenantFeatureOverride[];
  effective_policy?: {
    plan_code: string;
    plan_name?: string;
    status?: string;
    boolean_flags: Record<string, boolean>;
    numeric_limits: Record<string, number>;
  };
}

export interface LandingPageSetting {
  key: string;
  value: Record<string, unknown>;
  description: string;
  updated_at: string;
  updated_by?: string;
}

export interface LandingHeroBanner {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  image_desktop_url: string;
  image_mobile_url?: string;
  primary_cta_text: string;
  primary_cta_url: string;
  secondary_cta_text?: string;
  secondary_cta_url?: string;
  starts_at: string;
  ends_at?: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface LandingFAQ {
  id: string;
  question: string;
  answer: string;
  category: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface SaaSCampaign {
  id: string;
  title: string;
  subtitle?: string;
  format: "POPUP_MODAL" | "CAROUSEL_SLIDE" | "HEADER_BANNER" | string;
  placement: string;
  image_url: string;
  action_type: "INTERNAL_UPGRADE" | "EXTERNAL_URL" | "INFO_ONLY" | string;
  action_url?: string;
  action_label: string;
  target_tier: "FREE_ONLY" | "ALL" | string;
  priority: number;
  skip_delay_seconds: number;
  starts_at: string;
  ends_at?: string;
  is_active: boolean;
  impression_count: number;
  click_count: number;
  created_at: string;
}

export interface LandlordAuditLog {
  id: string;
  user_id: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata?: Record<string, unknown>;
  ip_address?: string;
  created_at: string;
}

export interface BackupJob {
  id: string;
  target_type: "ALL" | "LANDLORD" | "TENANT";
  target_id?: string;
  mode: "FULL" | "TABLES" | "FULL_AND_TABLES";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  total_dbs: number;
  completed_dbs: number;
  total_size_bytes: number;
  storage_provider: "LOCAL" | "GDRIVE" | "BOTH";
  error_message?: string;
  triggered_by: string;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  files?: BackupFile[];
}

export interface BackupFile {
  id: string;
  job_id: string;
  db_name: string;
  scope: "FULL" | "TABLE";
  table_name?: string;
  file_path: string;
  file_size_bytes: number;
  checksum_sha256: string;
  storage_provider: string;
  remote_file_id?: string;
  remote_web_link?: string;
  created_at: string;
}

export interface TriggerBackupPayload {
  target: "ALL" | "LANDLORD" | "TENANT";
  tenant_id?: string;
  mode?: "FULL" | "TABLES" | "FULL_AND_TABLES";
  storage_provider?: "LOCAL" | "GDRIVE" | "BOTH";
  tables?: string[];
}

export interface POSMobileCredential {
  id: string;
  code: string;
  label: string;
  notes?: string;
  business_id?: string;
  is_active: boolean;
  usage_count: number;
  max_usage: number; // 0 = unlimited
  last_used_at?: string;
  expires_at?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface CreatePOSMobileCredentialPayload {
  code?: string;
  label: string;
  notes?: string;
  business_id?: string;
  is_active?: boolean;
  max_usage?: number;
  expires_at?: string;
}

export interface UpdatePOSMobileCredentialPayload {
  label?: string;
  notes?: string;
  business_id?: string;
  is_active?: boolean;
  max_usage?: number;
  expires_at?: string;
}

export type PaymentProvider = "XENDIT" | "MIDTRANS";
export type PaymentEnvironment = "SANDBOX" | "PRODUCTION";
export type PaymentScope = "SAAS_BILLING" | "MERCHANT_PAYMENT";

export type PaymentGatewayCredentialsInput = {
  secret_key?: string;
  webhook_token?: string;
  public_key?: string;
  server_key?: string;
  client_key?: string;
  merchant_id?: string;
};

export type PaymentGatewayConfig = {
  id: string;
  name: string;
  provider: PaymentProvider;
  environment: PaymentEnvironment;
  scope: PaymentScope;
  credentials_hint: Record<string, string>;
  webhook_url: string;
  is_active: boolean;
  last_tested_at?: string | null;
  last_test_status?: "OK" | "FAILED" | null;
  last_test_error?: string | null;
  created_at: string;
  updated_at: string;
};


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
  verified_by?: string | null;
  verified_at?: string | null;
  static_va_bank: string;
  static_va_number: string;
  static_va_account_name: string;
  payment_instructions: string;
  ad_credit_balance: number;
  created_at: string;
  updated_at: string;
}

export interface SupplierCreditTransaction {
  id: string;
  supplier_id: string;
  tx_type: string;
  amount: number;
  balance_after: number;
  reference_type: string;
  reference_id?: string | null;
  note: string;
  created_by?: string | null;
  created_at: string;
}

export interface SupplierDetailResponse {
  supplier: Supplier;
  credit_transactions: SupplierCreditTransaction[];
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
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  supplier_company_name?: string;
  supplier_city?: string;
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
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  created_at: string;
  supplier_company_name?: string;
  supplier_credit_balance?: number;
  product_name?: string;
}
