'use client'

/**
 * Kompatibilitas nama lama. Layar impor kini mendukung Produk, Kategori, dan
 * Bahan Baku; implementasinya ada di `BulkImport`.
 */
export { BulkImport as ProductImport } from './BulkImport'
