/**
 * Helper terpusat untuk menerjemahkan kode ENUM teknis backend menjadi
 * copywriting bahasa Indonesia natural yang mudah dipahami Business Owner.
 */
const ENUM_DICTIONARY: Record<string, string> = {
  // Void & Return Reason Codes
  CASHIER_MISTAKE: 'Kesalahan Input Kasir',
  CUSTOMER_CANCEL: 'Permintaan Pelanggan',
  CUSTOMER_REQUEST: 'Permintaan Pelanggan',
  WRONG_ORDER: 'Salah Input Pesanan',
  WRONG_ITEM: 'Salah Input Pesanan',
  OUT_OF_STOCK: 'Stok Habis',
  DAMAGED: 'Rusak / Cacat',
  EXPIRED: 'Kedaluwarsa',
  SPOILED: 'Basi / Tidak Layak',
  SPILLAGE: 'Tumpah / Terbuang',
  QUALITY_ISSUE: 'Kendala Kualitas',
  DUPLICATE_ORDER: 'Pesanan Ganda',
  PRICE_MISMATCH: 'Selisih Harga',
  TEST_ORDER: 'Pesanan Uji Coba',
  OTHER: 'Lainnya',

  // Review & Override Statuses
  SELF_OVERRIDE_REVIEW_QUEUED: 'Menunggu Tinjauan Manajer (Otorisasi Mandiri)',
  MANAGER_APPROVED: 'Disetujui Manajer',
  APPROVED: 'Disetujui Manajer',
  APPROVED_LOCAL: 'Disetujui PIN Supervisor',
  NEEDS_REVIEW: 'Menunggu Tinjauan Manajer',
  PENDING_REVIEW: 'Menunggu Tinjauan Manajer',
  REJECTED: 'Ditolak Manajer',
  NONE: 'Tidak Perlu Tinjauan',

  // Void Scopes & Types
  HELD_ORDER: 'Pesanan Tertunda',
  CART_ITEM: 'Item Keranjang',
  ITEM: 'Item Pesanan',
  ORDER: 'Seluruh Pesanan',
  TRANSACTION: 'Transaksi',
  VOID_ITEM: 'Pembatalan Item',
  VOID_TRANSACTION: 'Pembatalan Transaksi',
  FULL_VOID: 'Pembatalan Penuh',
  PARTIAL_VOID: 'Pembatalan Sebagian',

  // Shift & Security Events
  SHIFT_AUTO_CLOSED: 'Shift Ditutup Otomatis Sistem',
  SHIFT_EMERGENCY_CLOSED: 'Shift Ditutup Darurat oleh Admin',
  EMERGENCY_ADMIN: 'Shift Ditutup Darurat oleh Admin',
  AUTO_CLOSE_TIMEOUT: 'Shift Ditutup Otomatis Sistem (>3 Hari)',
  RECEIPT_REPRINT: 'Cetak Ulang Struk',
  DRAWER_OPENED_NO_SALE: 'Laci Dibuka Tanpa Transaksi',
  CASH_DRAWER_KICK: 'Laci Dibuka Manual',
  PIN_OVERRIDE: 'Otorisasi PIN Supervisor',
  SELF_OVERRIDE: 'Otorisasi Mandiri Kasir',
  DISCOUNT_OVERRIDE: 'Override Diskon Manual',
  PRICE_OVERRIDE: 'Override Harga Manual',
  OFFLINE_SYNC_CONFLICT: 'Konflik Sinkronisasi Offline',

  // Payment & Refund Methods
  CASH: 'Tunai',
  EDC: 'Kartu / EDC',
  CARD: 'Kartu / EDC',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer Bank',
  BANK_TRANSFER: 'Transfer Bank',
  E_WALLET: 'Dompet Digital',

  // Severity
  CRITICAL: 'Kritis',
  HIGH: 'Tinggi',
  WARN: 'Peringatan',
  WARNING: 'Peringatan',
  MEDIUM: 'Sedang',
  LOW: 'Rendah',
  INFO: 'Informasi',
}

/**
 * Menerjemahkan kode ENUM teknis (mis. `CASHIER_MISTAKE`, `HELD_ORDER`,
 * `SELF_OVERRIDE_REVIEW_QUEUED`) ke bahasa Indonesia yang mudah dipahami.
 *
 * Fallback pintar: jika kode `UPPER_SNAKE_CASE` belum terdaftar, otomatis
 * diubah menjadi Title Case berspasi tanpa underscore (`_`).
 */
export function humanizeEnum(raw: string | null | undefined, fallback = '—'): string {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback

  const upper = trimmed.toUpperCase()
  if (ENUM_DICTIONARY[upper]) {
    return ENUM_DICTIONARY[upper]
  }

  // Fallback pintar untuk kode UPPER_SNAKE_CASE atau snake_case tak dikenal
  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/i.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  return trimmed
}
