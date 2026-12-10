/**
 * DTO transport backend POS Godinov.
 *
 * Sumber kebenaran: docs/03-api-specifications.md (diturunkan dari struct Go).
 *
 * TIGA ATURAN YANG MENGIKAT SELURUH BERKAS INI
 * --------------------------------------------
 * 1. Seluruh field uang di sini bertipe **Rupiah desimal** (bentuk kawat/wire),
 *    BUKAN integer sen. Konversi ke sen terjadi di batas API lewat `toMinor()`
 *    ([05 §1.8.1]). Field bertipe sen hanya hidup di `lib/db/models.ts`.
 * 2. Setiap koleksi dapat datang sebagai `null`, bukan `[]` ([03 §2.2],
 *    [05 §3.1]). Tipe di sini merefleksikan kenyataan itu apa adanya
 *    (`T[] | null`); normalisasi dilakukan `requestList()` / `?? []`.
 * 3. Tipe ini adalah bentuk KAWAT, bukan model domain. Jangan menambahkan
 *    field turunan atau field lokal berprefiks `_` ke dalamnya.
 */

import type { PaymentMethod, PaymentSummaryMethod } from '@/lib/constants/payment'

/* ═══════════════════════ 0. Konvensi global ([03 §0]) ═══════════════════════ */

/** Bentuk A — amplop standar, dipakai 35 dari 38 endpoint. */
export type ApiEnvelope<T> = {
  status: 'success'
  message: string
  data: T
}

export type PaginationMeta = {
  total: number
  limit: number
  offset: number
}

export type ApiPaginatedEnvelope<T> = ApiEnvelope<T> & {
  meta?: PaginationMeta
}

/**
 * Bentuk error untuk seluruh endpoint. `status` bernilai `"fail"` untuk 4xx dan
 * `"error"` untuk 5xx. Kunci di dalam `errors` bervariasi: `server`, `password`,
 * `credentials`, `token`, `rate_limit`, atau `error`.
 */
export type ApiErrorBody = {
  status: 'fail' | 'error'
  message: string
  errors?: Record<string, string>
}

/** Kelompok endpoint menentukan jenis token yang wajib dikirim ([03 §0]). */
export type TokenKind = 'access' | 'device'

/** `outlets.id` — VARCHAR(6), mis. `"A3K9P1"`. Bukan UUID. */
export type OutletId = string
/** `businesses.id` — VARCHAR(8), mis. `"K7M2P9X4"`. Bukan UUID. */
export type BusinessId = string
/** ISO-8601 dengan zona waktu. */
export type IsoDateTime = string

/* ═══════════════════ 1. Auth & Session (Business Owner) ═══════════════════ */

export type Business = {
  id: BusinessId
  /** Dibutuhkan untuk device binding POS; tidak dapat diambil lewat endpoint lain. */
  serial_business: string
  email: string
  name: string
  owner_name: string
  menu_subdomain?: string | null
  tour_completed_at?: IsoDateTime | null
  created_at: IsoDateTime
}

/** `POST /v1/auth/business/register` ([03 §1.1]) — rate limit 10 req/menit per IP. */
export type RegisterRequest = {
  name: string
  owner_name: string
  email: string
  password: string
  confirmation_password: string
}

/** `POST /v1/auth/business/login` ([03 §1.2]) — tanpa rate limit di backend. */
export type LoginRequest = {
  email: string
  password: string
}

/**
 * Response register (`201`) dan login (`200`).
 * ⚠️ Bentuk B — **tanpa amplop**. Wajib diminta lewat `request<T>({ raw: true })`.
 */
export type AuthResponse = {
  business: Business
  access_token: string
  refresh_token: string
}

/** `POST /v1/auth/business/refresh` ([03 §1.3]) — token dikirim di body, bukan header. */
export type RefreshRequest = {
  refresh_token: string
}

/**
 * ⚠️ Bentuk B — tanpa amplop. Refresh token **tidak dirotasi**, sehingga
 * `refreshTokenExpiry` tidak ikut diperpanjang ([05 §1.4.1]).
 */
export type RefreshResponse = {
  access_token: string
}

export type BusinessOnboardingSteps = {
  outlet: boolean
  staff: boolean
  category: boolean
  raw_material: boolean
  product: boolean
}

export type BusinessOnboardingStatus = {
  completed: boolean
  steps: BusinessOnboardingSteps
  default_category_id?: string | null
}

/** `GET /v1/business/bootstrap` & respons BFF `/api/auth/*`. */
export type BusinessBootstrapPayload = {
  business: Business
  outlets: Outlet[]
  onboarding: BusinessOnboardingStatus
}

/* ═══════════════════════ 2. POS Device Auth & Sync ═══════════════════════ */

/** `POST /v1/auth/device/bind` ([03 §2.1]) — `password` adalah password Business Owner. */
export type DeviceBindRequest = {
  serial_business: string
  /** `outlets.serial_tenant`, bukan `outlets.id`. */
  serial_outlet: string
  password: string
}

/** Beramplop. Token berlaku ~10 tahun dan **tidak dapat dicabut**. */
export type DeviceBindResponse = {
  device_token: string
}

/** ⚠️ `pin_hash` bcrypt memang dikirim ke perangkat — login kasir divalidasi lokal. */
export type MasterStaff = {
  id: string
  staff_identifier: string
  name: string
  pin_hash: string
  /**
   * Peran dan izin granular — v2 ([11 §4.4]).
   *
   * Ikut master data supaya otorisasi dapat diputuskan **offline**. Force Close
   * Shift dan persetujuan void terjadi justru ketika jaringan sedang bermasalah;
   * otorisasi yang memerlukan permintaan HTTP akan gagal tepat pada saat ia
   * paling dibutuhkan.
   *
   * Opsional karena server pra-v2 tidak mengirimnya.
   */
  role?: string
  permissions?: string[] | null
}

export type MasterCategory = {
  id: string
  name: string
  description: string | null
}

/**
 * ⚠️ TIDAK ADA `stock` dan TIDAK ADA `recipes` — resep sengaja dihapus dari
 * payload klien ([03 §2.2]). UI kasir dilarang menampilkan ketersediaan stok.
 * `price` di sini masih Rupiah desimal.
 */
export type MasterProduct = {
  id: string
  name: string
  price: number
  image_url: string | null
  category_id: string | null
}

/** `GET /v1/pos/sync/master-data` ([03 §2.2]) — setiap array terkonfirmasi bisa `null`. */
export type MasterDataResponse = {
  /**
   * Versi monotonik per outlet — dasar gerbang Buka Shift (butir 10).
   *
   * Opsional pada tipe ini, bukan karena server boleh menghilangkannya, tetapi
   * karena server LAMA memang tidak mengirimnya. Perangkat yang menghadapi
   * backend pra-v2 tetap harus dapat menarik master data; gerbangnya yang
   * kemudian memutuskan apakah versi yang tidak diketahui cukup untuk membuka
   * shift.
   */
  version?: number
  staffs: MasterStaff[] | null
  categories: MasterCategory[] | null
  products: MasterProduct[] | null
  /** Ambang batas operasional ([11 §4.4]). */
  config?: Record<string, unknown>
}

/* ── Sync up (`POST /v1/pos/sync`, [03 §2.3]) ─────────────────────────────── */

export type ShiftStatus = 'OPEN' | 'CLOSED'

/**
 * `CANCELLED` adalah **nilai warisan v1** dan sengaja dipertahankan: baris yang
 * sudah tertulis di perangkat lapangan tidak dapat ditulis ulang, dan menolaknya
 * saat sinkronisasi berarti membuang pembatalan yang benar-benar terjadi.
 *
 * Baris baru memakai `VOIDED` ([11 §2.1]). Kedua nilai lolos
 * `CHECK ck_txn_status` di PostgreSQL selama jendela deprekasi ([11 §M18.4]).
 */
export type TransactionStatus = 'COMPLETED' | 'VOIDED' | 'CANCELLED'

/* ── v2 — enum pendukung state machine Void/Retur ([11 §2]) ───────────────── */

/** Agregat retur atas sebuah transaksi. **Dihitung server**, bukan klien. */
export type ReturnState = 'NONE' | 'PARTIAL' | 'FULL'

/**
 * Cakupan retur.
 *
 * Dinamai `ReturnKind`, bukan `ReturnType`, karena `ReturnType<T>` adalah
 * *utility type* bawaan TypeScript — memakai nama itu akan membayanginya di
 * setiap berkas yang mengimpor tipe ini.
 */
export type ReturnKind = 'FULL' | 'PARTIAL'

/**
 * Arah uang kembali. `EXCHANGE` berarti tidak ada uang berpindah sama sekali —
 * barang ditukar — sehingga nominalnya tidak boleh masuk hitungan kas laci.
 */
export type RefundMethod =
  | 'CASH'
  | 'CARD_REVERSAL'
  | 'QRIS_REVERSAL'
  | 'EXCHANGE'
  | 'STORE_CREDIT'

/**
 * Apa yang dibatalkan. `CART_LINE` dan `HELD_ORDER` membatalkan sesuatu yang
 * **belum menjadi transaksi** — itulah alasan `void_logs` harus berdiri sendiri
 * dan tidak dapat direduksi menjadi kolom di `transactions` ([11 §3.2]).
 */
export type VoidScope = 'CART_LINE' | 'HELD_ORDER' | 'TRANSACTION'

/**
 * `id` WAJIB diisi klien (UUID v4) — server tidak membuatkan. Inilah dasar
 * idempotensi. `business_id` / `outlet_id` tidak perlu dikirim; backend
 * menimpanya paksa dari device token.
 */
export type ShiftPayload = {
  id: string
  staff_id: string
  opening_balance: number
  closing_balance: number
  /** Dihitung klien — server tidak menghitung ulang dari transaksi ([02 §2.11]). */
  expected_balance: number
  /** Dihitung klien. */
  discrepancy: number
  status: ShiftStatus
  client_opened_at: IsoDateTime
  client_closed_at: IsoDateTime | null
}

export type TransactionItemPayload = {
  id: string
  transaction_id: string
  product_id: string | null
  /** INT — produk tidak dapat dijual pecahan ([02 §2.13]). */
  quantity: number
  /** Snapshot harga saat transaksi, bukan harga terkini. */
  unit_price: number
  discount_amount?: number
  promo_id?: string | null
  package_id?: string | null
  parent_item_id?: string | null
}

export type TransactionPayload = {
  id: string
  /** FK ke `shifts(id)` — shift wajib ada pada payload yang sama atau sebelumnya. */
  shift_id: string
  /** Kolom NOT NULL — kirim string kosong bila tidak ada. */
  customer_name: string
  total_amount: number
  payment_method: PaymentMethod
  status: TransactionStatus
  cancel_notes: string
  client_created_at: IsoDateTime
  items: TransactionItemPayload[]
}

export type WastePayload = {
  id: string
  staff_id: string
  product_id: string
  quantity: number
  reason: string
  client_created_at: IsoDateTime
}

/* ══════════════ v2 — payload kontrak sync versi 2 ([11 §4.2]) ═════════════ */

/**
 * Header penanda versi kontrak. Server melayani `1` dan `2` selama jendela
 * deprekasi; tanpa header, permintaan diperlakukan sebagai v1 ([11 §4.1]).
 */
export const POS_CONTRACT_VERSION_HEADER = 'X-POS-Contract-Version'
export const POS_CONTRACT_VERSION_V2 = '2'

/** Satu baris tender. Nominal dalam **Rupiah desimal** — sudah lewat `toMajor`. */
export type PaymentPayload = {
  id: string
  sequence: number
  method: PaymentMethod
  amount: number
  /** WAJIB untuk `DEBIT`/`CREDIT` — ditegakkan `ck_card_requires_trace`. */
  trace_number?: string
  /** WAJIB untuk `DEBIT`/`CREDIT`. Tepat 4 digit. */
  card_last4?: string
  card_network?: string
  approval_code?: string
  edc_terminal_id?: string
}

export type ShiftPayloadV2 = ShiftPayload & {
  device_id: string
  master_data_version: number | null
  /** Rupiah desimal — satu-satunya angka kas yang berasal dari kasir (butir 9). */
  declared_cash: number
  declared_edc_total: number
  declared_qris_total: number
  blind_close: boolean
  closed_by: string | null
}

export type TransactionPayloadV2 = Omit<TransactionPayload, 'payment_method'> & {
  device_id: string
  short_code: string | null
  /** Diskriminator Void vs Retur ([11 §2.1]). */
  receipt_printed_at: IsoDateTime | null
  reprint_count: number
  /** Ringkasan; `SPLIT` bila `payments.length > 1`. */
  payment_method: PaymentSummaryMethod
  /** Sumber kebenaran pembayaran. Invarian: `Σ amount === total_amount`. */
  payments: PaymentPayload[]
  voided_at: IsoDateTime | null
  voided_by: string | null
  void_reason_code: string | null
}

export type ReturnItemPayload = {
  id: string
  transaction_item_id: string
  product_id: string
  quantity: number
  unit_price: number
  restock: boolean
  waste_reason_code?: string
}

export type ReturnPayload = {
  id: string
  original_transaction_id: string
  /** Shift **saat retur**, bukan shift transaksi asal. */
  shift_id: string
  device_id: string
  staff_id: string
  authorized_by: string | null
  return_type: ReturnKind
  refund_method: RefundMethod
  refund_amount: number
  reason_code: string
  reason_notes: string
  receipt_printed: boolean
  short_code: string | null
  client_created_at: IsoDateTime
  items: ReturnItemPayload[]
}

export type VoidLogPayload = {
  id: string
  shift_id: string
  device_id: string
  staff_id: string
  authorized_by: string | null
  scope: VoidScope
  transaction_id: string | null
  held_cart_id: string | null
  product_id: string | null
  quantity_before: number
  quantity_after: number
  value_amount: number
  reason_code: string
  reason_notes: string
  receipt_printed: boolean
  items_snapshot: VoidLogItemPayload[] | null
  client_created_at: IsoDateTime
}

export type VoidLogItemPayload = {
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
}

export type SecurityEventPayload = {
  id: string
  shift_id: string | null
  staff_id: string | null
  device_id: string
  event_type: string
  severity: 'INFO' | 'WARN' | 'CRITICAL'
  details: Record<string, unknown>
  client_created_at: IsoDateTime
}

export type WastePayloadV2 = WastePayload & {
  shift_id: string | null
  device_id: string
  reason_code: string
  receipt_printed: boolean
}

/** Bentuk lengkap `POST /v1/pos/sync` pada kontrak v2 ([11 §4.2]). */
export type SyncUpRequestV2 = {
  device_id: string
  master_data_version: number | null
  shifts: ShiftPayloadV2[]
  transactions: TransactionPayloadV2[]
  returns: ReturnPayload[]
  void_logs: VoidLogPayload[]
  wastes: WastePayloadV2[]
  security_events: SecurityEventPayload[]
}

/**
 * Galat per-entitas ([11 §4.3]).
 *
 * `retryable: false` memindahkan baris ke **karantina** (`_synced = -1`).
 * `failed_transactions` v1 yang berupa array string tidak pernah dapat
 * memberi tahu kasir MENGAPA barisnya ditolak, sehingga P-13 hanya bisa
 * menyuruh "coba lagi" tanpa akhir.
 */
export type SyncError = {
  entity: 'shift' | 'transaction' | 'return' | 'void_log' | 'waste' | 'security_event'
  id: string
  code: string
  message: string
  retryable: boolean
}

export type SyncUpResponseV2 = SyncUpResponse & {
  returns_synced: number
  void_logs_synced: number
  security_events_synced: number
  errors: SyncError[] | null
  master_data_version: number | null
  server_time: IsoDateTime
}

/**
 * ⚠️ Kunci `wastes`, **bukan** `product_wastes` — CLIENTS.md keliru soal ini.
 * Nama yang salah menyebabkan data waste diabaikan tanpa error apa pun.
 * Urutan pemrosesan server: shifts → transactions → wastes.
 */
export type SyncUpRequest = {
  shifts: ShiftPayload[]
  transactions: TransactionPayload[]
  wastes: WastePayload[]
}

/**
 * ⚠️ Endpoint tetap mengembalikan `200` walau sebagian gagal. **Jangan
 * memperlakukan `200` sebagai "semua berhasil"** ([03 §2.3]).
 *
 * Hanya transaksi yang dilacak per-ID. Shift dan waste yang gagal dilewati
 * secara diam-diam; `*_synced` yang lebih kecil dari jumlah terkirim adalah
 * satu-satunya petunjuk.
 */
export type SyncUpResponse = {
  shifts_synced: number
  transactions_synced: number
  wastes_synced: number
  /** Terkonfirmasi bisa `null` — normalisasi `?? []` wajib ([05 §3.1]). */
  failed_transactions: string[] | null
}

/** `GET /v1/pos/transactions` ([03 §2.4]) — hard-coded 50 terbaru, tanpa paginasi. */
export type PosTransaction = {
  id: string
  shift_id: string
  outlet_id: OutletId
  business_id: BusinessId
  customer_name: string
  subtotal_amount?: number
  discount_amount?: number
  total_amount: number
  promo_code?: string | null
  payment_method: string
  status: TransactionStatus
  cancel_notes: string
  client_created_at: IsoDateTime
  /** Waktu tiba di server — laporan difilter dengan kolom ini, bukan `client_created_at`. */
  created_at: IsoDateTime
  items: TransactionItemPayload[] | null
  promos?: TransactionPromoDto[] | null
}

/* ═══════════════════════ 3. Outlet Management ═══════════════════════ */

export type Outlet = {
  id: OutletId
  business_id: BusinessId
  /** `serial_business` + nomor urut 3 digit. Dibutuhkan teknisi untuk device binding. */
  serial_tenant: string
  serial_outlet?: string
  name: string
  address: string
  cover_image_url?: string | null
  menu_pay_at_counter_enabled?: boolean
  created_at: IsoDateTime
}

export type UpdateOutletMenuSettingsRequest = {
  menu_pay_at_counter_enabled?: boolean
  cover_image_url?: string | null
}

export type OutletTable = {
  id: string
  business_id: string
  outlet_id: OutletId
  table_code: string
  label: string
  is_active: boolean
  signature?: string
  qr_url?: string
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export type OutletTablesResponse = {
  outlet: Outlet
  menu_subdomain: string | null
  menu_root_domain: string
  takeaway_qr_url: string
  takeaway_sig: string
  tables: OutletTable[] | null
}

export type CreateOutletTableRequest = {
  table_code?: string
  label?: string
  prefix?: string
  start?: number
  end?: number
}

export type UpdateOutletTableRequest = {
  label?: string
  is_active?: boolean
}

/** `POST /v1/business/outlets` ([03 §3.1]). Tidak ada `PUT` maupun `DELETE`. */
export type CreateOutletRequest = {
  name: string
  address?: string
}

/* ═══════════════════════ 4. Staff Management ═══════════════════════ */

export type StaffRole =
  | 'CASHIER'
  | 'SUPERVISOR'
  | 'MANAGER'
  | 'STOCK_KEEPER'
  | 'ADMIN'

export type StaffPermission =
  | 'VOID_APPROVE'
  | 'RETURN_APPROVE'
  | 'KIOSK_EXIT'
  | 'OPNAME_COUNT'
  | 'FORCE_CLOSE_SHIFT'

export type Staff = {
  id: string
  outlet_id: OutletId
  staff_identifier: string
  email: string | null
  name: string
  role: StaffRole
  permissions?: StaffPermission[] | string[] | null
  is_active: boolean
  created_at: IsoDateTime
}

/** ⚠️ `outlet_id` dikirim di dalam **body**, bukan di path ([03 §4.1]). */
export type CreateStaffRequest = {
  outlet_id: OutletId
  /** Unik per outlet. */
  staff_identifier: string
  name: string
  /** Panjang 4-6 karakter; tidak wajib angka. Di-hash bcrypt oleh backend. */
  pin: string
  email?: string
  role?: StaffRole
  permissions?: string[]
}

/**
 * Update parsial — field kosong diabaikan.
 * ⚠️ **PIN tidak dapat diubah**; tidak ada endpoint reset PIN sama sekali.
 */
export type UpdateStaffRequest = {
  staff_identifier?: string
  name?: string
  /** Kirim `null` untuk mengosongkan; hilangkan field untuk membiarkan. */
  email?: string | null
  role?: StaffRole
  permissions?: string[]
  /** Hilangkan field untuk membiarkan. */
  is_active?: boolean
}

export type TransferStaffRequest = {
  target_outlet_id: OutletId
  staff_identifier?: string
}

/* ═══════════════════════ 5. Product Categories ═══════════════════════ */

/**
 * Kategori bersifat **per-outlet**, bukan per-bisnis ([02 §2.4]).
 * ⚠️ Tidak ada `PUT` maupun `DELETE` — UI wajib menyembunyikan tombol
 * edit/hapus kategori ([05 §3.5]).
 */
export type Category = {
  id: string
  outlet_id: OutletId
  name: string
  description: string | null
  created_at: IsoDateTime
}

export type CreateCategoryRequest = {
  name: string
  description?: string
}

/** Endpoint `/bulk` menerima **array telanjang**, bukan objek berpembungkus. */
export type CreateCategoryBulkRequest = CreateCategoryRequest[]

/* ═══════════════════════ 6. Products & BOM ═══════════════════════ */

export type ProductRecipe = {
  id: string
  product_id: string
  raw_material_id: string
  /** DECIMAL(12,4) dalam **base unit** bahan baku, per 1 produk. */
  quantity: number
  created_at: IsoDateTime
  /** Ter-preload pada `GET .../products` — sumber data kalkulator HPP. */
  raw_material?: RawMaterial
}

export type Product = {
  id: string
  outlet_id: OutletId
  name: string
  sku?: string | null
  /** Rupiah desimal. Konversi ke sen lewat `toMinor()` di batas API. */
  price: number
  image_url: string | null
  category_id: string | null
  created_at: IsoDateTime
  updated_at: IsoDateTime
  recipes: ProductRecipe[] | null
  category?: Category | null
}

export type RecipeInput = {
  raw_material_id: string
  /** Harus > 0, dalam base unit, dan tidak boleh ada bahan baku ganda. */
  quantity: number
}

/** ⚠️ Tidak ada endpoint upload file — `image_url` hanya berupa URL ([02 §2.5]). */
export type CreateProductRequest = {
  name: string
  sku?: string
  price: number
  image_url?: string
  category_id?: string | null
  recipes?: RecipeInput[]
}

/**
 * Semantik update yang wajib dipatuhi ([03 §6.4]):
 * - `price` diperbarui jika ≥ 0 — mengirim `0` benar-benar menetapkan harga 0.
 * - `image_url` tidak dapat dikosongkan.
 * - `category_id` **selalu ditimpa**, termasuk dengan `null`.
 * - `recipes` adalah **penggantian total**; menghilangkannya menghapus seluruh
 *   resep. Frontend wajib selalu mengirim array `recipes` yang lengkap.
 */
export type UpdateProductRequest = CreateProductRequest

/* ═══════════════════════ 7. Raw Materials (Inventory) ═══════════════════════ */

export type RawMaterial = {
  id: string
  outlet_id: OutletId
  name: string
  sku?: string | null
  /** **Base unit** — seluruh stok dan resep memakai satuan ini. */
  unit: string
  /** Satuan kemasan untuk opname, mis. `"kotak"`. */
  package_unit: string | null
  /** Isi per kemasan. Wajib bila ingin opname dengan `package_unit`. */
  quantity_per_package: number | null
  /** Jumlah kemasan utuh. */
  package_stock: number
  /** Jumlah bahan eceran terbuka dalam base unit. */
  loose_stock: number
  /** Total stok sistem dalam base unit (Postgres GENERATED STORED). */
  unit_stock: number
  /** Alias kompatibilitas mundur untuk unit_stock. */
  stock?: number
  /** HPP per base unit — moving average, dihitung ulang saat restock. */
  cost_per_unit: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export type CreateRawMaterialRequest = {
  name: string
  sku?: string
  unit: string
  package_unit?: string
  quantity_per_package?: number
  package_stock?: number
  loose_stock?: number
  stock?: number
  cost_per_unit?: number
}

/**
 * ⚠️ `stock` sengaja tidak ada di payload update ([03 §7.4]). Stok hanya
 * berubah lewat restock, waste, opname, atau sync POS. Jangan menyediakan
 * field "edit stok" di UI.
 */
export type UpdateRawMaterialRequest = {
  name?: string
  sku?: string
  unit?: string
  package_unit?: string
  quantity_per_package?: number
  cost_per_unit?: number
}

/* ═══════════════════════ SaaS Subscription & Campaigns ═══════════════════════ */

export type SaaSCampaignFormat = 'POPUP_MODAL' | 'CAROUSEL_SLIDE' | 'HEADER_BANNER'
export type SaaSCampaignActionType =
  | 'INTERNAL_UPGRADE'
  | 'EXTERNAL_URL'
  | 'INFO_ONLY'
  | 'SUPPLIER_PRODUCT_PO'
export type SaaSCampaignTargetTier = 'FREE_ONLY' | 'ALL'

export type SaaSCampaign = {
  id: string
  title: string
  subtitle: string
  format: SaaSCampaignFormat
  placement: string
  image_url: string | null
  action_type: SaaSCampaignActionType
  action_url: string
  action_label: string
  target_tier: SaaSCampaignTargetTier
  priority: number
  skip_delay_seconds: number
  starts_at: IsoDateTime | null
  ends_at: IsoDateTime | null
  is_active: boolean
  impression_count: number
  click_count: number
  created_at: IsoDateTime
}

export type SaaSFeatureInfo = {
  key: string
  name: string
  description: string
  category: string
  value_type: 'NUMERIC_LIMIT' | 'BOOLEAN_FLAG' | string
  unit?: string
}

export type SaaSPlanFeature = {
  id: string
  plan_id: string
  feature_key: string
  is_enabled: boolean
  limit_value: number
  feature?: SaaSFeatureInfo
}

export type SaaSPlan = {
  id: string
  code: string
  name: string
  description: string
  price_minor: number
  billing_cycle: 'MONTHLY' | 'YEARLY' | 'LIFETIME' | string
  is_public: boolean
  is_active: boolean
  sort_order: number
  features?: SaaSPlanFeature[]
}

export type EffectivePolicyInfo = {
  plan_code: string
  plan_name?: string
  status?: string
  boolean_flags: Record<string, boolean>
  numeric_limits: Record<string, number>
}

export type SubscriptionInfo = {
  subscription: {
    id?: string
    plan_id: string
    plan_code?: string
    plan_name?: string
    status: string
    started_at?: IsoDateTime
    expires_at: IsoDateTime | null
    auto_renew: boolean
    plan?: SaaSPlan
  }
  policy?: EffectivePolicyInfo
  effective_policy?: EffectivePolicyInfo
  plans?: SaaSPlan[]
  wallet?: {
    id?: string
    business_id: string
    balance_minor: number
    held_balance_minor: number
    is_frozen?: boolean
  } | null
}

export type CheckoutSubscriptionRequest = {
  plan_id: string
  payment_method: 'WALLET' | 'QRIS' | 'VA'
}

export type CheckoutSubscriptionResponse = {
  payment_method: 'WALLET' | 'QRIS' | 'VA'
  status: 'PAID' | 'PENDING'
  invoice_number?: string
  gateway_reference?: string
  payment_url?: string
  qr_payload?: string
  qr_image_url?: string
  va_number?: string
  expired_at?: string | null
}

export type SubscriptionInvoiceDto = {
  id: string
  invoice_number: string
  plan_id: string
  billing_cycle: string
  amount_minor: number
  tax_minor: number
  total_minor: number
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED'
  payment_gateway: string
  provider?: string | null
  gateway_reference?: string
  payment_method?: string
  payment_url?: string
  va_number?: string
  qr_payload?: string
  paid_at?: string | null
  expired_at: string
  created_at: string
}

export type XenditAccountStatus =
  | 'INVITED'
  | 'REGISTERED'
  | 'AWAITING_DOCS'
  | 'PENDING_VERIFICATION'
  | 'LIVE'
  | 'SUSPENDED'
  | string

export type BusinessPaymentStatus = {
  business_id: string
  merchant_payment_mode: 'PLATFORM_MANAGED' | 'DISABLED'
  xendit_sub_account_id?: string | null
  xendit_account_type?: string | null
  xendit_account_status?: XenditAccountStatus | null
  xendit_account_email?: string | null
  xendit_invited_at?: string | null
  xendit_synced_at?: string | null
  xendit_dashboard_url?: string | null
  active_merchant_provider?: string
  active_merchant_environment?: string
  dynamic_qris_enabled: boolean
  can_self_onboard?: boolean
  missing_sub_account_reason?: string
}

export type OnboardXenditManagedAccountRequest = {
  email?: string
  business_name?: string
}

/* ═══════════════════════ Promo Engine & Paket Bundling ═══════════════════════ */

export type PromoType =
  | 'CODE'
  | 'MIN_QTY'
  | 'BUY_X_GET_Y'
  | 'COMBO'
  | 'PRODUCT_DISCOUNT'
  | 'CATEGORY_DISCOUNT'

export type PromoStatus = 'ACTIVE' | 'INACTIVE' | 'QUOTA_EXHAUSTED'
export type PackageStatus = 'ACTIVE' | 'INACTIVE'
export type PromoRole = 'TRIGGER' | 'REWARD'
export type PromoRewardType = 'PERCENT' | 'AMOUNT' | 'FIXED_PRICE' | 'FREE'
export type PromoDiscountType = 'PERCENT' | 'AMOUNT'

export type PromoRewardDto = {
  type: PromoRewardType
  value: number
}

export type PromoRuleCodeDto = {
  discount_type: PromoDiscountType
  value: number
  max_discount?: number | null
  min_purchase?: number | null
  exclude_packages: boolean
  exclude_discounted_items: boolean
}

export type PromoRuleMinQtyDto = {
  min_qty: number
  reward: PromoRewardDto
}

export type PromoRuleBuyXGetYDto = {
  buy_qty: number
  get_qty: number
  reward: PromoRewardDto
}

export type PromoRuleRewardOnlyDto = {
  reward: PromoRewardDto
}

export type PromoRuleDto =
  | PromoRuleCodeDto
  | PromoRuleMinQtyDto
  | PromoRuleBuyXGetYDto
  | PromoRuleRewardOnlyDto

export type PromoOutletDto = {
  promo_id: string
  outlet_id: OutletId
}

export type PromoProductDto = {
  id: string
  promo_id: string
  product_id?: string | null
  category_id?: string | null
  role: PromoRole
  qty: number
}

export type PromoDto = {
  id: string
  business_id: BusinessId
  name: string
  type: PromoType
  code?: string | null
  rule: PromoRuleDto
  priority: number
  max_applications?: number | null
  quota?: number | null
  used_count: number
  start_at: IsoDateTime
  end_at?: IsoDateTime | null
  active_days: number
  start_time?: string | null
  end_time?: string | null
  status: PromoStatus
  all_outlets: boolean
  current_revision: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
  outlets?: PromoOutletDto[] | null
  products?: PromoProductDto[] | null
}

export type PromoPackageOutletDto = {
  package_id: string
  outlet_id: OutletId
}

export type PromoPackageItemDto = {
  id: string
  package_id: string
  product_id: string
  qty: number
}

export type PromoPackageDto = {
  id: string
  business_id: BusinessId
  name: string
  price: number
  image_url?: string | null
  category_id?: string | null
  start_at: IsoDateTime
  end_at?: IsoDateTime | null
  active_days: number
  start_time?: string | null
  end_time?: string | null
  status: PackageStatus
  all_outlets: boolean
  current_revision: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
  outlets?: PromoPackageOutletDto[] | null
  items?: PromoPackageItemDto[] | null
}

export type PromoRevisionDto = {
  id: string
  promo_id?: string | null
  package_id?: string | null
  revision: number
  snapshot: Record<string, unknown>
  outlet_versions: Record<string, number>
  created_at: IsoDateTime
}

export type TransactionPromoDto = {
  id: string
  transaction_id: string
  promo_id?: string | null
  package_id?: string | null
  revision_id?: string | null
  type: string
  code?: string | null
  name: string
  discount_amount: number
  applications: number
  server_discount_amount?: number | null
  is_flagged: boolean
  flag_reason?: string | null
  created_at: IsoDateTime
}

export type PromoProductInputDto = {
  product_id?: string | null
  category_id?: string | null
  role: PromoRole
  qty: number
}

export type CreatePromoRequest = {
  name: string
  type: PromoType
  code?: string | null
  rule: PromoRuleDto
  priority: number
  max_applications?: number | null
  quota?: number | null
  start_at: IsoDateTime
  end_at?: IsoDateTime | null
  active_days: number
  start_time?: string | null
  end_time?: string | null
  outlet_ids: OutletId[]
  products: PromoProductInputDto[]
}

export type UpdatePromoRequest = Omit<CreatePromoRequest, 'type'>

export type PromoPackageItemInputDto = {
  product_id: string
  qty: number
}

export type CreatePackageRequest = {
  name: string
  price: number
  image_url?: string | null
  category_id?: string | null
  start_at: IsoDateTime
  end_at?: IsoDateTime | null
  active_days: number
  start_time?: string | null
  end_time?: string | null
  outlet_ids: OutletId[]
  items: PromoPackageItemInputDto[]
}

export type UpdatePackageRequest = CreatePackageRequest

export type PromoFilterParams = {
  outlet_id?: string
  status?: string
  type?: string
  search?: string
  limit?: number
  offset?: number
}

export type PackageFilterParams = {
  outlet_id?: string
  status?: string
  search?: string
  limit?: number
  offset?: number
}
