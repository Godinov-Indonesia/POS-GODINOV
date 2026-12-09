import { formatQuantity } from '@/components/ui/money'
import type { RestockRecommendationItemView } from '@/lib/api/endpoints/restock-recommendations'
import { formatIdr } from '@/lib/money'
import { formatDateTimeId, todayKey } from '@/lib/time'

export type ShoppingListPreset = 'a4' | 'thermal-80' | 'thermal-58'

export type ShoppingListMeta = {
  outletName: string
  businessName?: string | null
  outletAddress?: string | null
  scopeLabel: string
  excludedBelowPackageCount: number
  generatedAtIso: string
}

export const SHOPPING_LIST_PRESETS: ReadonlyArray<{
  id: ShoppingListPreset
  label: string
  shortLabel: string
  sublabel: string
  badge: string
  pngWidth: number
}> = [
  {
    id: 'a4',
    label: 'Ukuran A4',
    shortLabel: 'Kertas A4',
    sublabel: 'Portrait A4, tabel lengkap & area catatan',
    badge: 'A4',
    pngWidth: 1240,
  },
  {
    id: 'thermal-80',
    label: 'Struk Thermal 80mm',
    shortLabel: 'Thermal 80mm',
    sublabel: 'Printer kasir 80mm (lebar cetak 74mm)',
    badge: '80mm',
    pngWidth: 576,
  },
  {
    id: 'thermal-58',
    label: 'Struk Thermal 58mm',
    shortLabel: 'Thermal 58mm',
    sublabel: 'Printer Bluetooth/USB 58mm (lebar 52mm)',
    badge: '58mm',
    pngWidth: 384,
  },
]

export function formatDaysCompact(days: number): string {
  if (days <= 0) return '0'
  if (days < 10) {
    const rounded = Math.round(days * 10) / 10
    return String(rounded).replace('.', ',')
  }
  return String(Math.round(days))
}

export function formatUrgencyLabel(
  item: Pick<RestockRecommendationItemView, 'urgency' | 'estimatedDaysLeft' | 'currentStock'>,
): string {
  if (item.urgency === 'CRITICAL') {
    if (item.currentStock <= 0) return 'Kritis · Stok Habis'
    if (item.estimatedDaysLeft != null) return `Kritis · ±${formatDaysCompact(item.estimatedDaysLeft)} hr`
    return 'Kritis'
  }
  if (item.urgency === 'SOON') {
    if (item.estimatedDaysLeft != null) return `Segera · ±${formatDaysCompact(item.estimatedDaysLeft)} hr`
    return 'Segera'
  }
  return 'Normal'
}

export function formatUsageBreakdown(
  item: Pick<RestockRecommendationItemView, 'soldBaseUnits' | 'wastedBaseUnits' | 'returnedBaseUnits'>,
): string {
  const parts = [`Jual: ${formatQuantity(item.soldBaseUnits)}`]
  if (item.wastedBaseUnits > 0) parts.push(`Waste: ${formatQuantity(item.wastedBaseUnits)}`)
  if (item.returnedBaseUnits > 0) parts.push(`Retur: -${formatQuantity(item.returnedBaseUnits)}`)
  return parts.join(' · ')
}

export function hasSeparatePackage(
  item: Pick<RestockRecommendationItemView, 'packageUnit' | 'unit' | 'quantityPerPackage'>,
): boolean {
  return item.packageUnit !== item.unit || item.quantityPerPackage !== 1
}

export function formatPackageContent(
  item: Pick<RestockRecommendationItemView, 'packageUnit' | 'unit' | 'quantityPerPackage'>,
): string {
  if (hasSeparatePackage(item)) {
    return `${formatQuantity(item.quantityPerPackage)} ${item.unit}/${item.packageUnit}`
  }
  return `1 ${item.unit}`
}

export function formatCurrentStockSummary(
  item: Pick<
    RestockRecommendationItemView,
    'packageUnit' | 'unit' | 'quantityPerPackage' | 'currentPackageStock' | 'currentLooseStock' | 'currentStock'
  >,
): string {
  if (hasSeparatePackage(item) && (item.currentPackageStock > 0 || item.currentLooseStock > 0)) {
    const pkgPart = `${formatQuantity(item.currentPackageStock)} ${item.packageUnit}`
    if (item.currentLooseStock > 0) {
      return `${pkgPart} + ${formatQuantity(item.currentLooseStock)} ${item.unit}`
    }
    return pkgPart
  }
  return `${formatQuantity(item.currentStock)} ${item.unit}`
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function sumTotals(items: RestockRecommendationItemView[]) {
  let totalCostMinor = 0
  let totalPackages = 0
  for (const item of items) {
    totalCostMinor += item.estimatedTotalCostMinor
    totalPackages += item.recommendedPackages
  }
  return { totalCostMinor, totalPackages }
}

function buildA4Html(meta: ShoppingListMeta, items: RestockRecommendationItemView[]): string {
  const { totalCostMinor, totalPackages } = sumTotals(items)
  const printedAt = formatDateTimeId(meta.generatedAtIso)
  const headerBrand =
    meta.businessName && meta.businessName !== meta.outletName
      ? `${meta.businessName} · ${meta.outletName}`
      : meta.outletName

  const rowsHtml = items
    .map((item) => {
      const urgencyText = formatUrgencyLabel(item)
      const urgencyClass =
        item.urgency === 'CRITICAL'
          ? 'badge badge-critical'
          : item.urgency === 'SOON'
            ? 'badge badge-soon'
            : 'badge badge-normal'
      const pkgContent = formatPackageContent(item)
      const breakdown = formatUsageBreakdown(item)
      const lastRestockText = item.lastRestockAt
        ? `Restock terakhir: ${formatDateTimeId(item.lastRestockAt)}`
        : 'Belum pernah restock'

      return `
        <tr>
          <td class="col-check"><span class="checkbox"></span></td>
          <td class="col-item">
            <div class="item-name">${escapeHtml(item.name)}</div>
            <div class="item-meta">
              ${item.sku ? `<span class="mono">${escapeHtml(item.sku)}</span>` : ''}
              ${item.sku && item.lastSupplierName ? ' · ' : ''}
              ${item.lastSupplierName ? `<span>Supplier: ${escapeHtml(item.lastSupplierName)}</span>` : ''}
            </div>
            <div class="item-sub">${escapeHtml(lastRestockText)}</div>
          </td>
          <td class="col-prio">
            <span class="${urgencyClass}">${escapeHtml(urgencyText)}</span>
            <div class="item-sub">Stok: ${escapeHtml(formatCurrentStockSummary(item))}</div>
          </td>
          <td class="col-num">
            <div class="mono bold">${escapeHtml(formatQuantity(item.deductedBaseUnits))} ${escapeHtml(item.unit)}</div>
            <div class="item-sub">${escapeHtml(breakdown)}</div>
          </td>
          <td class="col-num">
            <div class="mono qty-buy">${item.recommendedPackages} ${escapeHtml(item.packageUnit)}</div>
            ${
              item.remainderLooseUnits > 0
                ? `<div class="item-sub">Sisa +${escapeHtml(formatQuantity(item.remainderLooseUnits))} ${escapeHtml(item.unit)}</div>`
                : ''
            }
          </td>
          <td class="col-num mono">${escapeHtml(pkgContent)}</td>
          <td class="col-num mono">${escapeHtml(formatIdr(item.costPerPackageMinor))}</td>
          <td class="col-num mono bold">${escapeHtml(formatIdr(item.estimatedTotalCostMinor))}</td>
        </tr>
      `
    })
    .join('')

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Daftar Belanja Restock — ${escapeHtml(meta.outletName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; background: #fff; color: #111; font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 10pt; line-height: 1.35; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #374151; }
    .title { font-size: 16pt; font-weight: 800; margin: 2px 0; color: #000; }
    .addr { font-size: 8.5pt; color: #4b5563; margin: 0; }
    .meta { text-align: right; font-size: 8.5pt; color: #374151; }
    .meta p { margin: 0 0 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    th { background: #f3f4f6; color: #111; font-weight: 700; border: 1px solid #9ca3af; padding: 6px 7px; text-align: left; }
    td { border: 1px solid #d1d5db; padding: 6px 7px; vertical-align: top; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    .col-check { width: 28px; text-align: center; vertical-align: middle; }
    .col-num { text-align: right; white-space: nowrap; }
    th.col-num { text-align: right; }
    .col-prio { white-space: nowrap; }
    .checkbox { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #111; border-radius: 2px; }
    .item-name { font-weight: 700; color: #000; font-size: 9pt; }
    .item-meta { font-size: 7.5pt; color: #374151; margin-top: 2px; }
    .item-sub { font-size: 7.2pt; color: #4b5563; margin-top: 2px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .bold { font-weight: 700; }
    .qty-buy { font-size: 9.5pt; font-weight: 800; color: #000; }
    .badge { display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 7.2pt; font-weight: 700; border: 1px solid #111; }
    .badge-critical { background: #111; color: #fff; border-color: #111; }
    .badge-soon { background: #e5e7eb; color: #111; border-color: #374151; }
    .badge-normal { background: #fff; color: #374151; border-color: #9ca3af; }
    tfoot td { background: #f9fafb; font-weight: 700; border-top: 2px solid #111; padding: 8px 7px; }
    .total-val { font-size: 10.5pt; font-weight: 800; color: #000; }
    .notes { margin-top: 16px; border: 1px solid #9ca3af; border-radius: 4px; padding: 10px 12px; page-break-inside: avoid; break-inside: avoid; }
    .notes-title { font-size: 8.5pt; font-weight: 700; margin: 0 0 8px; color: #111; }
    .note-line { border-bottom: 1px dashed #9ca3af; height: 22px; }
    .footer-note { margin-top: 10px; font-size: 7.5pt; color: #4b5563; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(headerBrand)}</div>
      <div class="title">DAFTAR BELANJA RESTOCK</div>
      ${meta.outletAddress ? `<p class="addr">${escapeHtml(meta.outletAddress)}</p>` : ''}
    </div>
    <div class="meta">
      <p><strong>Acuan:</strong> ${escapeHtml(meta.scopeLabel)}</p>
      <p><strong>Dicetak:</strong> ${escapeHtml(printedAt)}</p>
      <p><strong>Ringkasan:</strong> ${items.length} bahan (${totalPackages} kemasan)</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="col-check">Beli</th>
        <th>Bahan Baku / SKU / Supplier</th>
        <th>Prioritas</th>
        <th class="col-num">Pemakaian</th>
        <th class="col-num">Qty Beli</th>
        <th class="col-num">Isi / Kemasan</th>
        <th class="col-num">Est. Harga</th>
        <th class="col-num">Est. Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">Estimasi Total Belanja (${items.length} bahan · ${totalPackages} kemasan)</td>
        <td colspan="3" class="col-num">TOTAL ESTIMASI</td>
        <td class="col-num mono total-val">${escapeHtml(formatIdr(totalCostMinor))}</td>
      </tr>
    </tfoot>
  </table>

  <div class="notes">
    <p class="notes-title">Catatan Belanja / Perubahan Harga:</p>
    <div class="note-line"></div>
    <div class="note-line"></div>
    <div class="note-line"></div>
  </div>

  <div class="footer-note">
    <span>Centang kotak [ ] di kolom kiri saat barang sudah dibeli.</span>
    <span>${
      meta.excludedBelowPackageCount > 0
        ? `${meta.excludedBelowPackageCount} bahan di bawah 1 kemasan tidak dimasukkan.`
        : 'Semua bahan memenuhi batas kemasan.'
    }</span>
  </div>
</body>
</html>`
}

function buildThermalHtml(
  preset: 'thermal-80' | 'thermal-58',
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): string {
  const is58 = preset === 'thermal-58'
  const pageWidth = is58 ? '58mm' : '80mm'
  const margin = is58 ? '2mm' : '3mm'
  const contentWidth = is58 ? '52mm' : '74mm'
  const fontSize = is58 ? '9px' : '11px'
  const titleSize = is58 ? '11px' : '13px'
  const subSize = is58 ? '8px' : '9.5px'

  const { totalCostMinor, totalPackages } = sumTotals(items)
  const printedAt = formatDateTimeId(meta.generatedAtIso)

  const itemsHtml = items
    .map((item) => {
      const urgTag =
        item.urgency === 'CRITICAL' ? '[KRITIS]' : item.urgency === 'SOON' ? '[SEGERA]' : ''
      const pkgText = hasSeparatePackage(item) ? `Isi: ${formatPackageContent(item)}` : ''
      const supplierText = item.lastSupplierName
        ? `${is58 ? 'Sup' : 'Supplier'}: ${item.lastSupplierName}`
        : ''
      const costLine = is58
        ? `Est: ${formatIdr(item.estimatedTotalCostMinor)}`
        : `Est: ${formatIdr(item.costPerPackageMinor)} x ${item.recommendedPackages} = ${formatIdr(item.estimatedTotalCostMinor)}`

      return `
        <div class="item">
          <div class="item-head">
            <span class="chk">[ ]</span>
            <span class="item-title">${item.recommendedPackages} ${escapeHtml(item.packageUnit)} ${escapeHtml(item.name)}</span>
            ${urgTag ? `<span class="urg">${urgTag}</span>` : ''}
          </div>
          ${pkgText ? `<div class="detail">${escapeHtml(pkgText)}</div>` : ''}
          ${supplierText ? `<div class="detail">${escapeHtml(supplierText)}</div>` : ''}
          ${
            !is58
              ? `<div class="detail">Pakai: ${escapeHtml(formatQuantity(item.deductedBaseUnits))} ${escapeHtml(item.unit)} | Stok: ${escapeHtml(formatCurrentStockSummary(item))}</div>`
              : ''
          }
          <div class="detail cost">${escapeHtml(costLine)}</div>
        </div>
      `
    })
    .join('')

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Daftar Belanja Restock — ${escapeHtml(meta.outletName)}</title>
  <style>
    @page { size: ${pageWidth} auto; margin: ${margin}; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0; padding: 0; background: #fff; color: #000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace;
      font-size: ${fontSize}; line-height: 1.3;
    }
    .receipt { width: ${contentWidth}; max-width: 100%; margin: 0 auto; }
    .center { text-align: center; }
    .outlet { font-weight: 700; font-size: ${titleSize}; text-transform: uppercase; word-break: break-word; }
    .doc-title { font-weight: 800; font-size: ${titleSize}; letter-spacing: 0.03em; margin-top: 2px; }
    .meta { font-size: ${subSize}; margin-top: 2px; word-break: break-word; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .divider-solid { border-top: 1.5px solid #000; margin: 6px 0; }
    .item { padding: 4px 0; border-bottom: 1px dotted #000; page-break-inside: avoid; break-inside: avoid; }
    .item:last-child { border-bottom: none; }
    .item-head { font-weight: 700; word-break: break-word; }
    .chk { margin-right: 3px; }
    .urg { display: inline-block; margin-left: 3px; font-weight: 800; font-size: ${subSize}; }
    .detail { font-size: ${subSize}; padding-left: ${is58 ? '16px' : '20px'}; word-break: break-word; }
    .cost { font-weight: 700; }
    .summary-row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
    .summary-total { font-weight: 800; font-size: ${titleSize}; }
    .foot { margin-top: 6px; font-size: ${subSize}; text-align: center; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      ${meta.businessName && meta.businessName !== meta.outletName ? `<div class="meta">${escapeHtml(meta.businessName)}</div>` : ''}
      <div class="outlet">${escapeHtml(meta.outletName)}</div>
      <div class="doc-title">DAFTAR BELANJA RESTOCK</div>
      <div class="meta">${escapeHtml(meta.scopeLabel)}</div>
      <div class="meta">${escapeHtml(printedAt)}</div>
    </div>

    <div class="divider-solid"></div>
    ${itemsHtml}
    <div class="divider-solid"></div>

    <div class="summary-row">
      <span>TOTAL ITEM</span>
      <span>${items.length} bahan (${totalPackages} pkg)</span>
    </div>
    <div class="summary-row summary-total">
      <span>EST. BELANJA</span>
      <span>${escapeHtml(formatIdr(totalCostMinor))}</span>
    </div>

    <div class="divider"></div>
    <div class="foot">
      <div>Centang [ ] saat barang dibeli</div>
      ${
        meta.excludedBelowPackageCount > 0
          ? `<div>(${meta.excludedBelowPackageCount} bahan &lt; 1 kemasan dilewati)</div>`
          : ''
      }
    </div>
  </div>
</body>
</html>`
}

export function buildShoppingListHtml(
  preset: ShoppingListPreset,
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): string {
  if (preset === 'a4') return buildA4Html(meta, items)
  return buildThermalHtml(preset, meta, items)
}

/**
 * Cetak atau Simpan PDF dengan ukuran @page tepat (A4 / 80mm / 58mm)
 * melalui hidden iframe (fallback ke window popup jika iframe terblokir).
 */
export function printShoppingList(
  preset: ShoppingListPreset,
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): void {
  if (!items.length) return
  const html = buildShoppingListHtml(preset, meta, items)

  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.style.visibility = 'hidden'
  document.body.appendChild(iframe)

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe)
  }

  const win = iframe.contentWindow
  const doc = iframe.contentDocument
  if (!win || !doc) {
    cleanup()
    const popup = window.open('', '_blank', 'width=820,height=720')
    if (!popup) return
    popup.document.open()
    popup.document.write(html)
    popup.document.close()
    popup.focus()
    window.setTimeout(() => popup.print(), 180)
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  let cleaned = false
  const safeCleanup = () => {
    if (cleaned) return
    cleaned = true
    cleanup()
  }

  win.addEventListener('afterprint', safeCleanup, { once: true })
  window.setTimeout(() => {
    try {
      win.focus()
      win.print()
    } finally {
      window.setTimeout(safeCleanup, 60_000)
    }
  }, 150)
}

/* ───────────────────────── HTML5 Canvas PNG Export ───────────────────────── */

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number,
): string[] {
  const clean = text.trim()
  if (!clean) return []
  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''

  const pushWordBroken = (word: string) => {
    let chunk = ''
    for (const ch of word) {
      if (ctx.measureText(chunk + ch).width <= maxWidth) {
        chunk += ch
      } else {
        if (chunk) lines.push(chunk)
        chunk = ch
      }
    }
    current = chunk
  }

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else if (!current) {
      pushWordBroken(word)
    } else {
      lines.push(current)
      if (ctx.measureText(word).width <= maxWidth) {
        current = word
      } else {
        pushWordBroken(word)
      }
    }
    if (maxLines && lines.length >= maxLines) break
  }

  if (current && (!maxLines || lines.length < maxLines)) {
    lines.push(current)
  }

  if (maxLines && lines.length > maxLines) {
    lines.length = maxLines
  }

  return lines
}

function renderA4Canvas(
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): HTMLCanvasElement {
  const W = 1240
  const PAD = 56
  const innerW = W - PAD * 2
  const { totalCostMinor, totalPackages } = sumTotals(items)
  const printedAt = formatDateTimeId(meta.generatedAtIso)

  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) throw new Error('Canvas context tidak tersedia')

  const FONT_SANS = 'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif'
  const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

  // Column widths summing to innerW (1128px)
  const cols = {
    check: 48,
    item: 342,
    prio: 148,
    usage: 162,
    qty: 120,
    pkg: 112,
    sub: 196,
  }

  type MeasuredRow = {
    item: RestockRecommendationItemView
    nameLines: string[]
    metaLines: string[]
    usageSubLines: string[]
    urgencyText: string
    stockText: string
    pkgText: string
    height: number
  }

  const measuredRows: MeasuredRow[] = items.map((item) => {
    mctx.font = `700 20px ${FONT_SANS}`
    const nameLines = wrapCanvasText(mctx, item.name, cols.item - 20, 2)

    const metaParts: string[] = []
    if (item.sku) metaParts.push(item.sku)
    if (item.lastSupplierName) metaParts.push(`Supplier: ${item.lastSupplierName}`)
    metaParts.push(
      item.lastRestockAt ? `Restock: ${formatDateTimeId(item.lastRestockAt)}` : 'Belum pernah restock',
    )
    mctx.font = `400 15px ${FONT_SANS}`
    const metaLines = wrapCanvasText(mctx, metaParts.join(' · '), cols.item - 20, 2)

    const usageSubLines = wrapCanvasText(mctx, formatUsageBreakdown(item), cols.usage - 16, 2)
    const urgencyText = formatUrgencyLabel(item)
    const stockText = `Stok: ${formatCurrentStockSummary(item)}`
    const pkgText = formatPackageContent(item)

    const leftH = 16 + nameLines.length * 25 + metaLines.length * 20 + 14
    const rightH = 16 + 24 + Math.max(usageSubLines.length, 1) * 20 + 14
    const height = Math.max(78, leftH, rightH)

    return { item, nameLines, metaLines, usageSubLines, urgencyText, stockText, pkgText, height }
  })

  const headerH = 148
  const tableHeadH = 48
  const rowsTotalH = measuredRows.reduce((s, r) => s + r.height, 0)
  const tableFootH = 56
  const notesH = 160
  const footerH = 44
  const contentH = PAD + headerH + tableHeadH + rowsTotalH + tableFootH + 28 + notesH + footerH + PAD
  const H = Math.max(1754, contentH)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas context tidak tersedia')

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  // Header
  let y = PAD
  const brandLine =
    meta.businessName && meta.businessName !== meta.outletName
      ? `${meta.businessName} · ${meta.outletName}`
      : meta.outletName

  ctx.fillStyle = '#374151'
  ctx.font = `700 18px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.fillText(brandLine.toUpperCase(), PAD, y + 20)

  ctx.fillStyle = '#000000'
  ctx.font = `800 34px ${FONT_SANS}`
  ctx.fillText('DAFTAR BELANJA RESTOCK', PAD, y + 60)

  if (meta.outletAddress) {
    ctx.fillStyle = '#4B5563'
    ctx.font = `400 17px ${FONT_SANS}`
    const addrLine = wrapCanvasText(ctx, meta.outletAddress, 620, 1)[0] ?? meta.outletAddress
    ctx.fillText(addrLine, PAD, y + 88)
  }

  // Right header metadata
  ctx.textAlign = 'right'
  ctx.fillStyle = '#111827'
  ctx.font = `600 17px ${FONT_SANS}`
  ctx.fillText(`Acuan: ${meta.scopeLabel}`, W - PAD, y + 26)
  ctx.font = `400 16px ${FONT_SANS}`
  ctx.fillStyle = '#374151'
  ctx.fillText(`Dicetak: ${printedAt}`, W - PAD, y + 52)
  ctx.fillText(`Ringkasan: ${items.length} bahan (${totalPackages} kemasan)`, W - PAD, y + 78)

  y += 116
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(PAD, y)
  ctx.lineTo(W - PAD, y)
  ctx.stroke()

  y += 24

  // Table header
  ctx.fillStyle = '#F3F4F6'
  ctx.fillRect(PAD, y, innerW, tableHeadH)
  ctx.strokeStyle = '#6B7280'
  ctx.lineWidth = 1.5
  ctx.strokeRect(PAD, y, innerW, tableHeadH)

  const colX = {
    check: PAD,
    item: PAD + cols.check,
    prio: PAD + cols.check + cols.item,
    usage: PAD + cols.check + cols.item + cols.prio,
    qty: PAD + cols.check + cols.item + cols.prio + cols.usage,
    pkg: PAD + cols.check + cols.item + cols.prio + cols.usage + cols.qty,
    sub: PAD + cols.check + cols.item + cols.prio + cols.usage + cols.qty + cols.pkg,
  }

  ctx.fillStyle = '#111827'
  ctx.font = `700 16px ${FONT_SANS}`
  ctx.textAlign = 'center'
  ctx.fillText('Beli', colX.check + cols.check / 2, y + 30)
  ctx.textAlign = 'left'
  ctx.fillText('Bahan Baku / SKU / Supplier', colX.item + 10, y + 30)
  ctx.fillText('Prioritas', colX.prio + 10, y + 30)
  ctx.textAlign = 'right'
  ctx.fillText('Pemakaian', colX.usage + cols.usage - 10, y + 30)
  ctx.fillText('Qty Beli', colX.qty + cols.qty - 10, y + 30)
  ctx.fillText('Isi/Kms', colX.pkg + cols.pkg - 10, y + 30)
  ctx.fillText('Est. Biaya', colX.sub + cols.sub - 10, y + 30)

  y += tableHeadH

  // Table rows
  for (const row of measuredRows) {
    const { item } = row
    ctx.strokeStyle = '#D1D5DB'
    ctx.lineWidth = 1
    ctx.strokeRect(PAD, y, innerW, row.height)

    // Vertical column borders
    for (const x of [colX.item, colX.prio, colX.usage, colX.qty, colX.pkg, colX.sub]) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + row.height)
      ctx.stroke()
    }

    // Checkbox
    const boxSize = 20
    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 2
    ctx.strokeRect(
      colX.check + (cols.check - boxSize) / 2,
      y + (row.height - boxSize) / 2,
      boxSize,
      boxSize,
    )

    // Item name + meta
    ctx.textAlign = 'left'
    ctx.fillStyle = '#000000'
    ctx.font = `700 20px ${FONT_SANS}`
    let textY = y + 30
    for (const line of row.nameLines) {
      ctx.fillText(line, colX.item + 10, textY)
      textY += 25
    }
    ctx.fillStyle = '#4B5563'
    ctx.font = `400 15px ${FONT_SANS}`
    for (const line of row.metaLines) {
      ctx.fillText(line, colX.item + 10, textY)
      textY += 20
    }

    // Priority badge + stock
    const badgeX = colX.prio + 10
    const badgeY = y + 14
    const badgeW = cols.prio - 20
    const badgeH = 26
    if (item.urgency === 'CRITICAL') {
      ctx.fillStyle = '#111827'
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH)
      ctx.fillStyle = '#FFFFFF'
    } else if (item.urgency === 'SOON') {
      ctx.fillStyle = '#E5E7EB'
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH)
      ctx.strokeStyle = '#374151'
      ctx.lineWidth = 1
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH)
      ctx.fillStyle = '#111827'
    } else {
      ctx.fillStyle = '#FFFFFF'
      ctx.strokeStyle = '#9CA3AF'
      ctx.lineWidth = 1
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH)
      ctx.fillStyle = '#374151'
    }
    ctx.font = `700 13px ${FONT_SANS}`
    ctx.textAlign = 'center'
    const badgeText = wrapCanvasText(ctx, row.urgencyText, badgeW - 8, 1)[0] ?? row.urgencyText
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 18)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#4B5563'
    ctx.font = `400 14px ${FONT_SANS}`
    const stockLine = wrapCanvasText(ctx, row.stockText, cols.prio - 16, 1)[0] ?? row.stockText
    ctx.fillText(stockLine, colX.prio + 10, badgeY + 46)

    // Usage
    ctx.textAlign = 'right'
    ctx.fillStyle = '#000000'
    ctx.font = `700 17px ${FONT_MONO}`
    ctx.fillText(`${formatQuantity(item.deductedBaseUnits)} ${item.unit}`, colX.usage + cols.usage - 10, y + 30)
    ctx.fillStyle = '#4B5563'
    ctx.font = `400 13px ${FONT_SANS}`
    row.usageSubLines.forEach((line, idx) => {
      ctx.fillText(line, colX.usage + cols.usage - 10, y + 50 + idx * 18)
    })

    // Qty to buy
    ctx.fillStyle = '#000000'
    ctx.font = `800 20px ${FONT_MONO}`
    ctx.fillText(`${item.recommendedPackages} ${item.packageUnit}`, colX.qty + cols.qty - 10, y + 32)
    if (item.remainderLooseUnits > 0) {
      ctx.fillStyle = '#4B5563'
      ctx.font = `400 13px ${FONT_SANS}`
      ctx.fillText(
        `+${formatQuantity(item.remainderLooseUnits)} ${item.unit}`,
        colX.qty + cols.qty - 10,
        y + 52,
      )
    }

    // Isi / kemasan
    ctx.fillStyle = '#111827'
    ctx.font = `500 15px ${FONT_MONO}`
    const pkgLine = wrapCanvasText(ctx, row.pkgText, cols.pkg - 14, 1)[0] ?? row.pkgText
    ctx.fillText(pkgLine, colX.pkg + cols.pkg - 10, y + 32)

    // Subtotal + unit price
    ctx.fillStyle = '#000000'
    ctx.font = `700 18px ${FONT_MONO}`
    ctx.fillText(formatIdr(item.estimatedTotalCostMinor), colX.sub + cols.sub - 10, y + 32)
    ctx.fillStyle = '#4B5563'
    ctx.font = `400 14px ${FONT_MONO}`
    ctx.fillText(
      `@${formatIdr(item.costPerPackageMinor)}/${item.packageUnit}`,
      colX.sub + cols.sub - 10,
      y + 54,
    )

    y += row.height
  }

  // Table Footer
  ctx.fillStyle = '#F3F4F6'
  ctx.fillRect(PAD, y, innerW, tableFootH)
  ctx.strokeStyle = '#111827'
  ctx.lineWidth = 2
  ctx.strokeRect(PAD, y, innerW, tableFootH)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#111827'
  ctx.font = `700 18px ${FONT_SANS}`
  ctx.fillText(
    `ESTIMASI TOTAL BELANJA (${items.length} bahan · ${totalPackages} kemasan)`,
    PAD + 14,
    y + 35,
  )
  ctx.textAlign = 'right'
  ctx.fillStyle = '#000000'
  ctx.font = `800 24px ${FONT_MONO}`
  ctx.fillText(formatIdr(totalCostMinor), W - PAD - 12, y + 36)

  y += tableFootH + 28

  // Notes area
  ctx.strokeStyle = '#9CA3AF'
  ctx.lineWidth = 1.5
  ctx.strokeRect(PAD, y, innerW, notesH)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#111827'
  ctx.font = `700 16px ${FONT_SANS}`
  ctx.fillText('Catatan Belanja / Perubahan Harga:', PAD + 16, y + 30)

  ctx.setLineDash([6, 6])
  ctx.strokeStyle = '#9CA3AF'
  for (let i = 1; i <= 3; i++) {
    const lineY = y + 34 + i * 36
    ctx.beginPath()
    ctx.moveTo(PAD + 16, lineY)
    ctx.lineTo(W - PAD - 16, lineY)
    ctx.stroke()
  }
  ctx.setLineDash([])

  y += notesH + 28

  // Footer note
  ctx.fillStyle = '#4B5563'
  ctx.font = `400 15px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.fillText('Centang kotak [ ] di kolom kiri saat barang sudah dibeli.', PAD, y)
  if (meta.excludedBelowPackageCount > 0) {
    ctx.textAlign = 'right'
    ctx.fillText(
      `${meta.excludedBelowPackageCount} bahan di bawah 1 kemasan tidak dimasukkan.`,
      W - PAD,
      y,
    )
  }

  return canvas
}

function renderThermalCanvas(
  preset: 'thermal-80' | 'thermal-58',
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): HTMLCanvasElement {
  const is58 = preset === 'thermal-58'
  const W = is58 ? 384 : 576
  const PAD = is58 ? 16 : 24
  const innerW = W - PAD * 2
  const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

  const titleSize = is58 ? 20 : 26
  const bodySize = is58 ? 16 : 21
  const subSize = is58 ? 14 : 18
  const lineGap = is58 ? 22 : 28
  const subGap = is58 ? 19 : 24

  const { totalCostMinor, totalPackages } = sumTotals(items)
  const printedAt = formatDateTimeId(meta.generatedAtIso)

  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) throw new Error('Canvas context tidak tersedia')

  type ThermalBlock = {
    headLines: string[]
    detailLines: string[]
    costLine: string
  }

  mctx.font = `700 ${bodySize}px ${FONT}`
  const headerOutletLines = wrapCanvasText(mctx, meta.outletName.toUpperCase(), innerW)
  mctx.font = `400 ${subSize}px ${FONT}`
  const headerScopeLines = wrapCanvasText(mctx, meta.scopeLabel, innerW)

  const blocks: ThermalBlock[] = items.map((item) => {
    const urg =
      item.urgency === 'CRITICAL' ? ' [KRITIS]' : item.urgency === 'SOON' ? ' [SEGERA]' : ''
    mctx.font = `700 ${bodySize}px ${FONT}`
    const headLines = wrapCanvasText(
      mctx,
      `[ ] ${item.recommendedPackages} ${item.packageUnit} ${item.name}${urg}`,
      innerW,
    )

    mctx.font = `400 ${subSize}px ${FONT}`
    const indentW = innerW - (is58 ? 22 : 30)
    const detailLines: string[] = []
    if (hasSeparatePackage(item)) {
      detailLines.push(...wrapCanvasText(mctx, `Isi: ${formatPackageContent(item)}`, indentW))
    }
    if (item.lastSupplierName) {
      detailLines.push(
        ...wrapCanvasText(mctx, `${is58 ? 'Sup' : 'Supplier'}: ${item.lastSupplierName}`, indentW),
      )
    }
    if (!is58) {
      detailLines.push(
        ...wrapCanvasText(
          mctx,
          `Pakai: ${formatQuantity(item.deductedBaseUnits)} ${item.unit} | Stok: ${formatCurrentStockSummary(item)}`,
          indentW,
        ),
      )
    }

    const costLine = is58
      ? `Est: ${formatIdr(item.estimatedTotalCostMinor)}`
      : `Est: ${formatIdr(item.costPerPackageMinor)} x ${item.recommendedPackages} = ${formatIdr(item.estimatedTotalCostMinor)}`

    return { headLines, detailLines, costLine }
  })

  // Calculate exact height
  let totalH = PAD
  if (meta.businessName && meta.businessName !== meta.outletName) totalH += subGap
  totalH += headerOutletLines.length * (titleSize + 4)
  totalH += titleSize + 8
  totalH += headerScopeLines.length * subGap
  totalH += subGap + 24

  for (const block of blocks) {
    totalH += 8
    totalH += block.headLines.length * lineGap
    totalH += block.detailLines.length * subGap
    totalH += subGap + 12
  }

  totalH += 24 + lineGap + (titleSize + 10) + 24 + subGap * (meta.excludedBelowPackageCount > 0 ? 2 : 1) + PAD

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = Math.ceil(totalH)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas context tidak tersedia')

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, canvas.height)

  let y = PAD + 14
  ctx.fillStyle = '#000000'
  ctx.textAlign = 'center'

  if (meta.businessName && meta.businessName !== meta.outletName) {
    ctx.font = `400 ${subSize}px ${FONT}`
    ctx.fillText(meta.businessName, W / 2, y)
    y += subGap
  }

  ctx.font = `700 ${titleSize}px ${FONT}`
  for (const line of headerOutletLines) {
    ctx.fillText(line, W / 2, y)
    y += titleSize + 4
  }

  ctx.font = `800 ${titleSize}px ${FONT}`
  ctx.fillText('DAFTAR BELANJA RESTOCK', W / 2, y)
  y += titleSize + 6

  ctx.font = `400 ${subSize}px ${FONT}`
  for (const line of headerScopeLines) {
    ctx.fillText(line, W / 2, y)
    y += subGap
  }
  ctx.fillText(printedAt, W / 2, y)
  y += 14

  const drawSolidRule = (ruleY: number) => {
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(PAD, ruleY)
    ctx.lineTo(W - PAD, ruleY)
    ctx.stroke()
  }

  const drawDashedRule = (ruleY: number) => {
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 1.5
    ctx.setLineDash([6, 5])
    ctx.beginPath()
    ctx.moveTo(PAD, ruleY)
    ctx.lineTo(W - PAD, ruleY)
    ctx.stroke()
    ctx.setLineDash([])
  }

  drawSolidRule(y)
  y += 16

  const indentX = PAD + (is58 ? 22 : 30)
  blocks.forEach((block, idx) => {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#000000'
    ctx.font = `700 ${bodySize}px ${FONT}`
    for (const line of block.headLines) {
      ctx.fillText(line, PAD, y)
      y += lineGap
    }

    ctx.font = `400 ${subSize}px ${FONT}`
    for (const line of block.detailLines) {
      ctx.fillText(line, indentX, y)
      y += subGap
    }

    ctx.font = `700 ${subSize}px ${FONT}`
    ctx.fillText(block.costLine, indentX, y)
    y += subGap

    if (idx < blocks.length - 1) {
      drawDashedRule(y - 6)
      y += 12
    }
  })

  y += 6
  drawSolidRule(y)
  y += lineGap

  ctx.font = `600 ${bodySize}px ${FONT}`
  ctx.textAlign = 'left'
  ctx.fillText('TOTAL ITEM', PAD, y)
  ctx.textAlign = 'right'
  ctx.fillText(`${items.length} bahan (${totalPackages} pkg)`, W - PAD, y)
  y += lineGap + 4

  ctx.font = `800 ${titleSize}px ${FONT}`
  ctx.textAlign = 'left'
  ctx.fillText('EST. BELANJA', PAD, y)
  ctx.textAlign = 'right'
  ctx.fillText(formatIdr(totalCostMinor), W - PAD, y)
  y += 18

  drawDashedRule(y)
  y += subGap + 4

  ctx.textAlign = 'center'
  ctx.font = `400 ${subSize}px ${FONT}`
  ctx.fillText('Centang [ ] saat barang dibeli', W / 2, y)
  if (meta.excludedBelowPackageCount > 0) {
    y += subGap
    ctx.fillText(`(${meta.excludedBelowPackageCount} bahan < 1 kemasan dilewati)`, W / 2, y)
  }

  return canvas
}

export function downloadShoppingListPng(
  preset: ShoppingListPreset,
  meta: ShoppingListMeta,
  items: RestockRecommendationItemView[],
): string {
  if (!items.length) return ''
  const canvas =
    preset === 'a4'
      ? renderA4Canvas(meta, items)
      : renderThermalCanvas(preset, meta, items)

  const datePart = todayKey().replaceAll('-', '')
  const presetSlug =
    preset === 'a4' ? 'a4' : preset === 'thermal-80' ? 'thermal-80mm' : 'thermal-58mm'
  const filename = `daftar-belanja-${presetSlug}-${datePart}.png`

  const link = document.createElement('a')
  link.download = filename
  link.href = canvas.toDataURL('image/png')
  link.click()
  return filename
}
