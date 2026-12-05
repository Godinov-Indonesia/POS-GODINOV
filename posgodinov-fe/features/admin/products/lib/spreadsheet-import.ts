/**
 * Spesifikasi, parser, dan generator template impor massal.
 *
 * Semua pengolahan file dilakukan di browser dengan `xlsx` (dimuat dinamis agar
 * tidak ikut bundle awal). Modul ini sengaja tidak menyentuh React supaya
 * template, parser, dan validasi dapat dipakai ulang oleh halaman mana pun.
 */

import type { ProductInput } from '@/lib/api/endpoints/products'
import type { RawMaterialInput } from '@/lib/api/endpoints/raw-materials'
import { formatIdr, toMinor } from '@/lib/money'
import type { CreateCategoryRequest } from '@/lib/types/api'

export type ImportKind = 'products' | 'categories' | 'raw-materials'

export type ImportCategory = {
  id: string
  name: string
}

export type SpreadsheetCell = string
export type SpreadsheetMatrix = SpreadsheetCell[][]

export type PreviewCell = {
  text: string
  numeric?: boolean
  muted?: boolean
}

export type PreviewRow = {
  /** Nomor baris asli di spreadsheet, termasuk header. */
  line: number
  cells: PreviewCell[]
  errors: string[]
  warnings: string[]
}

export type ProductImportRow = PreviewRow & {
  payload: ProductInput
}

export type CategoryImportRow = PreviewRow & {
  payload: CreateCategoryRequest
}

export type RawMaterialImportRow = PreviewRow & {
  payload: RawMaterialInput
}

export type ParsedImport =
  | {
      kind: 'products'
      headerError: string | null
      rows: ProductImportRow[]
    }
  | {
      kind: 'categories'
      headerError: string | null
      rows: CategoryImportRow[]
    }
  | {
      kind: 'raw-materials'
      headerError: string | null
      rows: RawMaterialImportRow[]
    }

type ColumnSpec = {
  field: string
  header: string
  aliases: string[]
  required?: boolean
  numeric?: boolean
  preview?: boolean
  width?: number
}

type ImportSpec = {
  columns: ColumnSpec[]
  examples: (string | number)[][]
  instructions: string[]
}

export const IMPORT_KIND_ORDER: ImportKind[] = ['products', 'categories', 'raw-materials']

export const IMPORT_META: Record<
  ImportKind,
  {
    label: string
    plural: string
    singular: string
    description: string
    fileBase: string
    listHref: string
    listLabel: string
  }
> = {
  products: {
    label: 'Produk',
    plural: 'produk',
    singular: 'produk',
    description: 'Daftar menu beserta harga, kategori, gambar, dan SKU.',
    fileBase: 'template-impor-produk',
    listHref: '/admin/products',
    listLabel: 'Lihat Produk',
  },
  categories: {
    label: 'Kategori',
    plural: 'kategori',
    singular: 'kategori',
    description: 'Pengelompokan produk pada tab kasir outlet aktif.',
    fileBase: 'template-impor-kategori',
    listHref: '/admin/categories',
    listLabel: 'Lihat Kategori',
  },
  'raw-materials': {
    label: 'Bahan Baku',
    plural: 'bahan baku',
    singular: 'bahan baku',
    description: 'Bahan inventaris, satuan dasar, stok awal, dan HPP per satuan.',
    fileBase: 'template-impor-bahan-baku',
    listHref: '/admin/inventory',
    listLabel: 'Lihat Bahan Baku',
  },
}

export const IMPORT_SPECS: Record<ImportKind, ImportSpec> = {
  products: {
    columns: [
      {
        field: 'name',
        header: 'Nama Produk *',
        aliases: ['nama', 'nama_produk', 'name', 'produk', 'product'],
        required: true,
        preview: true,
        width: 30,
      },
      {
        field: 'price',
        header: 'Harga Jual (Rp) *',
        aliases: ['harga', 'harga_jual', 'harga_jual_rp', 'harga_rp', 'price'],
        required: true,
        numeric: true,
        preview: true,
        width: 18,
      },
      {
        field: 'category',
        header: 'Kategori',
        aliases: ['kategori', 'category'],
        preview: true,
        width: 20,
      },
      {
        field: 'image_url',
        header: 'URL Gambar',
        aliases: ['url_gambar', 'gambar', 'image_url', 'url_image', 'image'],
        preview: true,
        width: 34,
      },
      {
        field: 'sku',
        header: 'SKU',
        aliases: ['sku', 'kode', 'kode_produk'],
        preview: true,
        width: 16,
      },
    ],
    examples: [
      ['Kopi Susu Gula Aren', 22000, 'Kopi', '', 'KOP-001'],
      ['Es Teh Manis', 8000, 'Non-Kopi', '', 'TEH-001'],
    ],
    instructions: [
      'Baris pertama adalah header. Jangan mengubah nama kolom.',
      'Kolom bertanda * wajib diisi.',
      'Harga jual diisi angka Rupiah tanpa titik pemisah ribuan, mis. 22000.',
      'Kategori harus sudah ada di outlet aktif. Jika belum terdaftar, produk tetap diimpor tanpa kategori dan baris diberi peringatan.',
      'Hapus atau ganti 2 baris contoh sebelum mengunggah file.',
    ],
  },
  categories: {
    columns: [
      {
        field: 'name',
        header: 'Nama Kategori *',
        aliases: ['nama', 'nama_kategori', 'name', 'kategori', 'category'],
        required: true,
        preview: true,
        width: 30,
      },
      {
        field: 'description',
        header: 'Deskripsi',
        aliases: ['deskripsi', 'description', 'keterangan', 'catatan'],
        preview: true,
        width: 48,
      },
    ],
    examples: [
      ['Minuman Panas', 'Kopi, teh, dan cokelat hangat'],
      ['Makanan Ringan', 'Camilan pendamping minuman'],
    ],
    instructions: [
      'Baris pertama adalah header. Jangan mengubah nama kolom.',
      'Nama kategori wajib diisi; deskripsi opsional.',
      'Kategori bersifat per-outlet, bukan per-bisnis.',
      'Hapus atau ganti 2 baris contoh sebelum mengunggah file.',
    ],
  },
  'raw-materials': {
    columns: [
      {
        field: 'name',
        header: 'Nama Bahan *',
        aliases: ['nama', 'nama_bahan', 'name', 'bahan', 'material'],
        required: true,
        preview: true,
        width: 28,
      },
      {
        field: 'sku',
        header: 'SKU',
        aliases: ['sku', 'kode', 'kode_bahan'],
        preview: true,
        width: 16,
      },
      {
        field: 'unit',
        header: 'Satuan Dasar *',
        aliases: ['satuan', 'satuan_dasar', 'unit', 'base_unit'],
        required: true,
        preview: true,
        width: 18,
      },
      {
        field: 'package_unit',
        header: 'Satuan Kemasan',
        aliases: ['satuan_kemasan', 'kemasan', 'package_unit'],
        preview: true,
        width: 18,
      },
      {
        field: 'quantity_per_package',
        header: 'Isi per Kemasan',
        aliases: ['isi_per_kemasan', 'isi_kemasan', 'quantity_per_package', 'qpp'],
        numeric: true,
        preview: true,
        width: 18,
      },
      {
        field: 'stock',
        header: 'Stok Awal',
        aliases: ['stok_awal', 'stok', 'stock'],
        numeric: true,
        preview: true,
        width: 16,
      },
      {
        field: 'cost',
        header: 'HPP per Satuan (Rp)',
        aliases: ['hpp_per_satuan_rp', 'hpp_per_satuan', 'hpp', 'cost_per_unit'],
        numeric: true,
        preview: true,
        width: 22,
      },
    ],
    examples: [
      ['Biji Kopi Arabika', 'RM-KOPI-01', 'gram', 'kg', 1000, 2500, 120],
      ['Susu UHT', 'RM-SUSU-01', 'ml', 'liter', 1000, 5000, 18],
    ],
    instructions: [
      'Baris pertama adalah header. Jangan mengubah nama kolom.',
      'Nama bahan dan satuan dasar wajib diisi. Satuan dasar adalah satuan terkecil, mis. gram, ml, atau pcs.',
      'Stok awal diisi dalam satuan dasar.',
      'Isi per Kemasan wajib diisi bila Satuan Kemasan diisi, mis. 1 kg = 1000 gram.',
      'HPP per Satuan diisi dalam Rupiah per satuan dasar.',
      'Hapus atau ganti 2 baris contoh sebelum mengunggah file.',
    ],
  },
}

const normalizeHeader = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

const cellToString = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value).trim()
}

const comparable = (value: unknown): string => cellToString(value).toLowerCase()

const parseNumeric = (raw: string): number | undefined => {
  const trimmed = raw
    .replace(/\u00a0/g, ' ')
    .replace(/rp/gi, '')
    .replace(/\s/g, '')
    .trim()
  if (!trimmed) return undefined

  const negative = /^\(.*\)$/.test(trimmed)
  const cleaned = trimmed.replace(/[()]/g, '').replace(/[^\d.,-]/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === ',') return undefined

  let normalized: string

  if (cleaned.includes('.') && cleaned.includes(',')) {
    const lastDot = cleaned.lastIndexOf('.')
    const lastComma = cleaned.lastIndexOf(',')
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(/,/g, '.')
        : cleaned.replace(/,/g, '')
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',')
    normalized =
      parts.length === 2 && parts[1]?.length === 3
        ? parts.join('')
        : cleaned.replace(/,/g, '.')
  } else if (cleaned.includes('.')) {
    // "22.000" adalah ribuan Indonesia; "0.5" tetap desimal.
    normalized = /^\d{1,3}(\.\d{3})+$/.test(cleaned) ? cleaned.replace(/\./g, '') : cleaned
  } else {
    normalized = cleaned
  }

  const value = Number(normalized)
  if (!Number.isFinite(value)) return undefined
  return negative ? -value : value
}

const formatQuantity = (value: number): string =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 }).format(value)

const findColumnIndexes = (
  headerRow: SpreadsheetCell[],
  spec: ImportSpec,
): { indexes: Record<string, number>; missing: ColumnSpec[] } => {
  const normalized = headerRow.map(normalizeHeader)
  const indexes: Record<string, number> = {}
  const missing: ColumnSpec[] = []

  for (const column of spec.columns) {
    const index = normalized.findIndex((header) => column.aliases.includes(header))
    if (index >= 0) indexes[column.field] = index
    else if (column.required) missing.push(column)
  }

  return { indexes, missing }
}

const makeHeaderError = (missing: ColumnSpec[]): string => {
  const labels = missing.map((column) => `"${column.header.replace(/\s*\*$/, '')}"`).join(', ')
  return `Kolom wajib tidak ditemukan: ${labels}. Unduh ulang template agar nama kolom sesuai.`
}

const getCell = (
  row: SpreadsheetCell[],
  indexes: Record<string, number>,
  field: string,
): string => {
  const index = indexes[field]
  return index === undefined ? '' : cellToString(row[index])
}

const isTemplateExample = (
  row: SpreadsheetCell[],
  indexes: Record<string, number>,
  spec: ImportSpec,
): boolean => {
  const rowValues = spec.columns.map((column) => getCell(row, indexes, column.field))
  return spec.examples.some((example) =>
    spec.columns.every((_, index) => comparable(example[index]) === comparable(rowValues[index])),
  )
}

const EXAMPLE_ROW_ERROR =
  'Baris contoh dari template masih ada. Hapus baris ini atau ganti dengan data Anda.'

const parseProducts = (
  matrix: SpreadsheetMatrix,
  headerIndex: number,
  indexes: Record<string, number>,
  spec: ImportSpec,
  categories: ImportCategory[] | undefined,
): ProductImportRow[] => {
  const rows: ProductImportRow[] = []

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = matrix[index] ?? []
    if (!spec.columns.some((column) => getCell(row, indexes, column.field))) continue

    const name = getCell(row, indexes, 'name')
    const priceRaw = getCell(row, indexes, 'price')
    const categoryName = getCell(row, indexes, 'category')
    const imageUrl = getCell(row, indexes, 'image_url')
    const sku = getCell(row, indexes, 'sku')
    const errors: string[] = []
    const warnings: string[] = []

    if (!name) errors.push('Nama produk wajib diisi.')

    const price = parseNumeric(priceRaw)
    if (!priceRaw) errors.push('Harga jual wajib diisi.')
    else if (price === undefined) errors.push(`Harga jual "${priceRaw}" tidak valid.`)
    else if (price < 0) errors.push('Harga jual tidak boleh negatif.')

    const category = categoryName
      ? categories?.find((item) => item.name.toLowerCase() === categoryName.toLowerCase())
      : undefined

    if (categoryName && categories !== undefined && !category) {
      warnings.push(
        `Kategori "${categoryName}" belum terdaftar; produk akan diimpor tanpa kategori.`,
      )
    }

    if (isTemplateExample(row, indexes, spec)) errors.push(EXAMPLE_ROW_ERROR)

    const safePrice = price !== undefined && price >= 0 ? price : 0

    rows.push({
      line: index + 1,
      errors,
      warnings,
      cells: [
        { text: name || '—', muted: !name },
        {
          text: price === undefined ? priceRaw || '—' : formatIdr(toMinor(price)),
          numeric: true,
          muted: price === undefined,
        },
        { text: categoryName || '—', muted: !categoryName },
        { text: imageUrl || '—', muted: !imageUrl },
        { text: sku || '—', muted: !sku },
      ],
      payload: {
        name,
        sku: sku || undefined,
        price_minor: toMinor(safePrice),
        image_url: imageUrl || undefined,
        category_id: category?.id ?? null,
        // Impor massal tidak menyusun resep; BOM ditambahkan lewat halaman produk.
        recipes: [],
      },
    })
  }

  return rows
}

const parseCategories = (
  matrix: SpreadsheetMatrix,
  headerIndex: number,
  indexes: Record<string, number>,
  spec: ImportSpec,
): CategoryImportRow[] => {
  const rows: CategoryImportRow[] = []
  const seen = new Map<string, number>()

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = matrix[index] ?? []
    if (!spec.columns.some((column) => getCell(row, indexes, column.field))) continue

    const name = getCell(row, indexes, 'name')
    const description = getCell(row, indexes, 'description')
    const errors: string[] = []

    if (!name) errors.push('Nama kategori wajib diisi.')

    const key = name.toLowerCase()
    if (name && seen.has(key)) {
      errors.push(`Nama kategori duplikat dengan baris ${seen.get(key)}.`)
    } else if (name) {
      seen.set(key, index + 1)
    }

    if (isTemplateExample(row, indexes, spec)) errors.push(EXAMPLE_ROW_ERROR)

    rows.push({
      line: index + 1,
      errors,
      warnings: [],
      cells: [
        { text: name || '—', muted: !name },
        { text: description || '—', muted: !description },
      ],
      payload: {
        name,
        description: description || undefined,
      },
    })
  }

  return rows
}

const parseRawMaterials = (
  matrix: SpreadsheetMatrix,
  headerIndex: number,
  indexes: Record<string, number>,
  spec: ImportSpec,
): RawMaterialImportRow[] => {
  const rows: RawMaterialImportRow[] = []

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = matrix[index] ?? []
    if (!spec.columns.some((column) => getCell(row, indexes, column.field))) continue

    const name = getCell(row, indexes, 'name')
    const sku = getCell(row, indexes, 'sku')
    const unit = getCell(row, indexes, 'unit')
    const packageUnit = getCell(row, indexes, 'package_unit')
    const qppRaw = getCell(row, indexes, 'quantity_per_package')
    const stockRaw = getCell(row, indexes, 'stock')
    const costRaw = getCell(row, indexes, 'cost')
    const errors: string[] = []

    if (!name) errors.push('Nama bahan wajib diisi.')
    if (!unit) errors.push('Satuan dasar wajib diisi.')

    const quantityPerPackage = parseNumeric(qppRaw)
    if (packageUnit && !qppRaw) {
      errors.push('Isi per kemasan wajib diisi bila satuan kemasan diisi.')
    } else if (!packageUnit && qppRaw) {
      errors.push('Satuan kemasan wajib diisi bila isi per kemasan diisi.')
    } else if (qppRaw && (quantityPerPackage === undefined || quantityPerPackage <= 0)) {
      errors.push(`Isi per kemasan "${qppRaw}" harus angka lebih dari 0.`)
    }

    const stock = parseNumeric(stockRaw)
    if (stockRaw && stock === undefined) errors.push(`Stok awal "${stockRaw}" tidak valid.`)
    else if (stock !== undefined && stock < 0) errors.push('Stok awal tidak boleh negatif.')

    const cost = parseNumeric(costRaw)
    if (costRaw && cost === undefined) {
      errors.push(`HPP per satuan "${costRaw}" tidak valid.`)
    } else if (cost !== undefined && cost < 0) {
      errors.push('HPP per satuan tidak boleh negatif.')
    }

    if (isTemplateExample(row, indexes, spec)) errors.push(EXAMPLE_ROW_ERROR)

    rows.push({
      line: index + 1,
      errors,
      warnings: [],
      cells: [
        { text: name || '—', muted: !name },
        { text: sku || '—', muted: !sku },
        { text: unit || '—', muted: !unit },
        { text: packageUnit || '—', muted: !packageUnit },
        {
          text:
            quantityPerPackage === undefined
              ? qppRaw || '—'
              : formatQuantity(quantityPerPackage),
          numeric: true,
          muted: quantityPerPackage === undefined,
        },
        {
          text: stock === undefined ? stockRaw || '—' : formatQuantity(stock),
          numeric: true,
          muted: stock === undefined,
        },
        {
          text: cost === undefined ? costRaw || '—' : formatIdr(toMinor(cost)),
          numeric: true,
          muted: cost === undefined,
        },
      ],
      payload: {
        name,
        sku: sku || undefined,
        unit,
        package_unit: packageUnit || undefined,
        quantity_per_package: quantityPerPackage,
        stock,
        cost_per_unit_minor: cost === undefined ? undefined : toMinor(cost),
      },
    })
  }

  return rows
}

export function parseImportMatrix(
  kind: ImportKind,
  matrix: SpreadsheetMatrix,
  categories?: ImportCategory[],
): ParsedImport {
  const spec = IMPORT_SPECS[kind]
  const headerIndex = matrix.findIndex((row) =>
    row.some((cell) => cellToString(cell).length > 0),
  )

  if (headerIndex < 0) {
    return {
      kind,
      headerError: 'File kosong. Unduh template dan isi data terlebih dahulu.',
      rows: [],
    }
  }

  const headerRow = matrix[headerIndex] ?? []
  const { indexes, missing } = findColumnIndexes(headerRow, spec)

  if (missing.length > 0) {
    return {
      kind,
      headerError: makeHeaderError(missing),
      rows: [],
    }
  }

  switch (kind) {
    case 'products':
      return {
        kind,
        headerError: null,
        rows: parseProducts(matrix, headerIndex, indexes, spec, categories),
      }
    case 'categories':
      return {
        kind,
        headerError: null,
        rows: parseCategories(matrix, headerIndex, indexes, spec),
      }
    case 'raw-materials':
      return {
        kind,
        headerError: null,
        rows: parseRawMaterials(matrix, headerIndex, indexes, spec),
      }
  }
}

const toMatrix = (rows: unknown[][]): SpreadsheetMatrix =>
  rows.map((row) => row.map((cell) => cellToString(cell)))

export async function readSpreadsheetFile(file: File): Promise<SpreadsheetMatrix> {
  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  return readWorkbook(XLSX, workbook)
}

export async function readSpreadsheetText(text: string): Promise<SpreadsheetMatrix> {
  if (text.includes('\t')) {
    const rows = text.split(/\r?\n/).map((line) => line.split('\t'))
    return trimTrailingBlankRows(toMatrix(rows))
  }

  const XLSX = await import('xlsx')
  const workbook = XLSX.read(text, { type: 'string' })
  return readWorkbook(XLSX, workbook)
}

function readWorkbook(
  XLSX: typeof import('xlsx'),
  workbook: import('xlsx').WorkBook,
): SpreadsheetMatrix {
  const sheetName =
    workbook.SheetNames.find((name) => name.trim().toLowerCase() === 'data') ??
    workbook.SheetNames[0]

  if (!sheetName) {
    throw new Error('File tidak memiliki sheet data.')
  }

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) {
    throw new Error('Sheet data tidak dapat dibaca.')
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    blankrows: true,
    defval: '',
    raw: true,
  })

  return trimTrailingBlankRows(toMatrix(rows))
}

const trimTrailingBlankRows = (matrix: SpreadsheetMatrix): SpreadsheetMatrix => {
  const copy = [...matrix]
  while (copy.length > 0 && copy[copy.length - 1]?.every((cell) => !cell.trim())) {
    copy.pop()
  }
  return copy
}

export function buildImportExampleText(kind: ImportKind): string {
  const spec = IMPORT_SPECS[kind]
  const rows = [spec.columns.map((column) => column.header), ...spec.examples]
  return rows.map((row) => row.map((cell) => String(cell ?? '')).join('\t')).join('\n')
}

export async function downloadImportTemplate(kind: ImportKind): Promise<void> {
  const XLSX = await import('xlsx')
  const spec = IMPORT_SPECS[kind]
  const meta = IMPORT_META[kind]

  const data = [spec.columns.map((column) => column.header), ...spec.examples]
  const dataSheet = XLSX.utils.aoa_to_sheet(data)
  dataSheet['!cols'] = spec.columns.map((column) => ({
    wch: column.width ?? Math.max(16, column.header.length + 2),
  }))

  const guideRows = [
    ['Petunjuk Pengisian Template Impor Massal'],
    [''],
    [`Jenis data: ${meta.label}`],
    [`Format file: .xlsx`],
    [''],
    ['Ketentuan:'],
    ...spec.instructions.map((instruction) => [`• ${instruction}`]),
    [''],
    ['Kolom yang tersedia:'],
    ...spec.columns.map((column) => [
      `${column.header}${column.required ? ' — wajib' : ' — opsional'}`,
    ]),
  ]
  const guideSheet = XLSX.utils.aoa_to_sheet(guideRows)
  guideSheet['!cols'] = [{ wch: 100 }]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Data')
  XLSX.utils.book_append_sheet(workbook, guideSheet, 'Petunjuk')

  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([output as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${meta.fileBase}.xlsx`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
