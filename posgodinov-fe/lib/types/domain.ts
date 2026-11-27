/**
 * Model domain frontend — docs/05 §1.8.1.
 *
 * Berbeda dari `lib/types/api.ts` (bentuk kawat), tipe di sini adalah bentuk
 * yang dipakai state dan komponen. Satu perbedaan yang membedakan keduanya:
 *
 * > **Uang bertipe integer sen** (`*_minor`), bukan Rupiah desimal.
 *
 * Konversi terjadi di `lib/api/endpoints/*` saat masuk dan saat keluar (ADR-05).
 * Sufiks `_minor` bukan hiasan — ia membuat kesalahan satuan terlihat saat
 * membaca kode, bukan saat menghitung kembalian pelanggan.
 */

import type {
  Category,
  IsoDateTime,
  OutletId,
  PackageStatus,
  PromoProductDto,
  PromoRuleDto,
  PromoStatus,
  PromoType,
} from '@/lib/types/api'

export type RawMaterialView = {
  id: string
  outlet_id: OutletId
  name: string
  sku: string | null
  /** Base unit — seluruh stok dan resep memakai satuan ini. */
  unit: string
  package_unit: string | null
  quantity_per_package: number | null
  /** Jumlah kemasan utuh. */
  package_stock: number
  /** Jumlah eceran terbuka dalam base unit. */
  loose_stock: number
  /** Total ketersediaan dalam base unit (Postgres generated stored column). */
  unit_stock: number
  /** ⚠️ Boleh negatif — alias kompatibilitas mundur untuk unit_stock. */
  stock: number
  /** HPP per base unit, dalam **sen**. */
  cost_per_unit_minor: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export type RecipeView = {
  id: string
  raw_material_id: string
  /** DECIMAL(12,4) dalam base unit, per 1 produk. Bukan uang — tidak dikonversi. */
  quantity: number
  raw_material?: RawMaterialView
}

export type ProductView = {
  id: string
  outlet_id: OutletId
  name: string
  sku: string | null
  /** Harga jual dalam **sen**. */
  price_minor: number
  image_url: string | null
  category_id: string | null
  created_at: IsoDateTime
  updated_at: IsoDateTime
  recipes: RecipeView[]
  category: Category | null
}

export type PromoView = {
  id: string
  name: string
  type: PromoType
  code: string | null
  rule: PromoRuleDto
  priority: number
  max_applications: number | null
  quota: number | null
  used_count: number
  start_at: IsoDateTime
  end_at: IsoDateTime | null
  active_days: number
  start_time: string | null
  end_time: string | null
  status: PromoStatus
  all_outlets: boolean
  outlet_ids: OutletId[]
  products: PromoProductDto[]
  current_revision: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export type PromoPackageView = {
  id: string
  name: string
  price_minor: number
  image_url: string | null
  category_id: string | null
  start_at: IsoDateTime
  end_at: IsoDateTime | null
  active_days: number
  start_time: string | null
  end_time: string | null
  status: PackageStatus
  all_outlets: boolean
  outlet_ids: OutletId[]
  items: { id: string; product_id: string; qty: number }[]
  current_revision: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export type TransactionPromoView = {
  id: string
  type: string
  code: string | null
  name: string
  discount_amount_minor: number
  server_discount_amount_minor: number | null
  applications: number
  is_flagged: boolean
  flag_reason: string | null
}
