'use client'

import { Check, Download, Printer, QrCode, StickyNote, X } from 'lucide-react'
import QRCode from 'qrcode'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { formatQuantity } from '@/components/ui/money'
import { toast } from '@/components/ui/toaster'
import { cn } from '@/lib/utils/cn'

export type QrLabelItem = {
  id: string
  name: string
  sku: string
  unit: string
  package_unit?: string | null
  quantity_per_package?: number | null
}

type LabelPreset = 'thermal-50x30' | 'thermal-58' | 'a4-grid'

const PRESETS: {
  id: LabelPreset
  label: string
  sublabel: string
  badge: string
}[] = [
  {
    id: 'thermal-50x30',
    label: 'Stiker 50×30 mm',
    sublabel: 'Label tempel barcode thermal',
    badge: 'Landscape',
  },
  {
    id: 'thermal-58',
    label: 'Thermal 58 mm',
    sublabel: 'Printer struk kasir (potong & tempel)',
    badge: 'Struk',
  },
  {
    id: 'a4-grid',
    label: 'Kertas A4 / Stiker',
    sublabel: 'Grid 3 kolom + garis potong',
    badge: 'A4',
  },
]

function formatUnitMeta(item: QrLabelItem): string {
  if (item.package_unit && item.quantity_per_package) {
    return `1 ${item.package_unit} = ${formatQuantity(item.quantity_per_package)} ${item.unit}`
  }
  return `Satuan: ${item.unit}`
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Render satu label lengkap (QR + Nama Bahan + SKU + Satuan) ke Canvas 300 DPI
 * berwarna hitam-putih kontras tinggi agar tajam di printer thermal maupun stiker.
 */
async function renderLabelCanvas(item: QrLabelItem, preset: LabelPreset): Promise<HTMLCanvasElement> {
  const qrDataUrl = await QRCode.toDataURL(item.sku, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 480,
    color: { dark: '#000000', light: '#FFFFFF' },
  })

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = qrDataUrl
  })

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas context tidak tersedia')

  const wrapLines = (text: string, maxWidth: number, maxLines: number): string[] => {
    const words = text.trim().split(/\s+/)
    const lines: string[] = []
    let current = ''
    for (const word of words) {
      const test = current ? `${current} ${word}` : word
      if (ctx.measureText(test).width <= maxWidth) {
        current = test
      } else {
        if (current) lines.push(current)
        current = word
        if (lines.length === maxLines - 1) break
      }
    }
    if (current && lines.length < maxLines) lines.push(current)
    // Truncate last line with ellipsis if overflowing
    if (lines.length === maxLines) {
      let last = lines[maxLines - 1]
      while (last.length > 3 && ctx.measureText(last).width > maxWidth) {
        last = last.slice(0, -1)
      }
      if (last !== lines[maxLines - 1]) {
        lines[maxLines - 1] = `${last.trimEnd()}…`
      }
    }
    return lines
  }

  const unitMeta = formatUnitMeta(item)

  if (preset === 'thermal-50x30') {
    // 50mm x 30mm @ ~300 DPI => 600 x 360 px (horizontal: QR kiri, info kanan)
    canvas.width = 600
    canvas.height = 360

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Frame bersih
    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 3
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)

    // QR Code kiri
    const qrSize = 270
    ctx.drawImage(qrImg, 28, 45, qrSize, qrSize)

    // Divider vertikal tipis
    ctx.strokeStyle = '#D1D5DB'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(314, 34)
    ctx.lineTo(314, canvas.height - 34)
    ctx.stroke()

    const textX = 334
    const maxTextW = canvas.width - textX - 28

    // Brand tag kecil
    ctx.fillStyle = '#000000'
    ctx.font = '700 18px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillText('GODINOV SO', textX, 62)

    // Nama bahan (maks 3 baris)
    ctx.font = '700 28px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillStyle = '#000000'
    const nameLines = wrapLines(item.name, maxTextW, 3)
    nameLines.forEach((line, i) => {
      ctx.fillText(line, textX, 112 + i * 36)
    })

    // Satuan
    ctx.font = '500 20px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillStyle = '#374151'
    const unitLines = wrapLines(unitMeta, maxTextW, 1)
    ctx.fillText(unitLines[0] ?? unitMeta, textX, 248)

    // Box SKU monospace tegas di bawah
    ctx.fillStyle = '#000000'
    ctx.fillRect(textX, 274, maxTextW, 48)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace'
    const skuText = wrapLines(item.sku, maxTextW - 20, 1)[0] ?? item.sku
    ctx.fillText(skuText, textX + 12, 306)
  } else {
    // Vertical card (58mm thermal & A4 card): 560 x 720 px
    canvas.width = 560
    canvas.height = 720

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28)

    // Header bar
    ctx.fillStyle = '#000000'
    ctx.font = '700 22px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('GODINOV STOCK OPNAME', canvas.width / 2, 66)

    // Garis pemisah tipis
    ctx.strokeStyle = '#E5E7EB'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(44, 86)
    ctx.lineTo(canvas.width - 44, 86)
    ctx.stroke()

    // QR Code di tengah
    const qrSize = 360
    ctx.drawImage(qrImg, (canvas.width - qrSize) / 2, 108, qrSize, qrSize)

    // Nama Bahan Baku
    ctx.fillStyle = '#000000'
    ctx.font = '700 32px ui-sans-serif, system-ui, -apple-system, sans-serif'
    const nameLines = wrapLines(item.name, canvas.width - 80, 2)
    nameLines.forEach((line, i) => {
      ctx.fillText(line, canvas.width / 2, 520 + i * 40)
    })

    // Info satuan
    ctx.fillStyle = '#374151'
    ctx.font = '500 22px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillText(unitMeta, canvas.width / 2, 608)

    // Badge SKU kontras tinggi
    const pillW = canvas.width - 88
    const pillX = 44
    const pillY = 630
    ctx.fillStyle = '#000000'
    ctx.fillRect(pillX, pillY, pillW, 56)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace'
    const skuText = wrapLines(item.sku, pillW - 24, 1)[0] ?? item.sku
    ctx.fillText(skuText, canvas.width / 2, pillY + 37)
  }

  return canvas
}

/**
 * Modal preview, unduh PNG (300 DPI), dan cetak label QR Bahan Baku by SKU.
 * Mendukung 1 item (dari baris tabel/form) maupun cetak massal semua bahan baku.
 */
export function RawMaterialQrModal({
  open,
  onClose,
  items,
}: {
  open: boolean
  onClose: () => void
  items: QrLabelItem[]
}) {
  const ref = React.useRef<HTMLDialogElement>(null)
  const [preset, setPreset] = React.useState<LabelPreset>('thermal-50x30')
  const itemsKey = React.useMemo(() => items.map((it) => it.id).join(','), [items])
  const [excludedByKey, setExcludedByKey] = React.useState<Record<string, string[]>>({})
  const [qrMap, setQrMap] = React.useState<Record<string, string>>({})
  const [downloading, setDownloading] = React.useState(false)

  const isBulk = items.length > 1
  const excludedIds = React.useMemo(() => excludedByKey[itemsKey] ?? [], [excludedByKey, itemsKey])
  const selectedIds = React.useMemo(
    () => items.map((it) => it.id).filter((id) => !excludedIds.includes(id)),
    [items, excludedIds],
  )

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  React.useEffect(() => {
    if (!open || !items.length) return
    let active = true
    ;(async () => {
      const entries = await Promise.all(
        items.map(async (item) => {
          const url = await QRCode.toDataURL(item.sku, {
            errorCorrectionLevel: 'M',
            margin: 1,
            width: 320,
            color: { dark: '#000000', light: '#FFFFFF' },
          })
          return [item.id, url] as const
        }),
      )
      if (active) {
        setQrMap(Object.fromEntries(entries))
      }
    })()
    return () => {
      active = false
    }
  }, [open, items])

  const selectedItems = React.useMemo(
    () => items.filter((it) => selectedIds.includes(it.id)),
    [items, selectedIds],
  )

  const previewItem = selectedItems[0] ?? items[0] ?? null

  const toggleItem = (id: string) => {
    setExcludedByKey((prev) => {
      const current = prev[itemsKey] ?? []
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
      return { ...prev, [itemsKey]: next }
    })
  }

  const toggleAll = () => {
    setExcludedByKey((prev) => ({
      ...prev,
      [itemsKey]: selectedIds.length === items.length ? items.map((it) => it.id) : [],
    }))
  }

  const handleDownloadPng = async () => {
    if (!selectedItems.length) {
      toast.error('Pilih minimal satu bahan baku terlebih dahulu')
      return
    }
    setDownloading(true)
    try {
      for (const item of selectedItems) {
        const canvas = await renderLabelCanvas(item, preset)
        const link = document.createElement('a')
        const safeSku = item.sku.replace(/[^a-zA-Z0-9_-]/g, '_')
        link.download = `QR-${safeSku}.png`
        link.href = canvas.toDataURL('image/png')
        link.click()
        if (selectedItems.length > 1) {
          await new Promise((r) => setTimeout(r, 140))
        }
      }
      toast.success(
        selectedItems.length === 1
          ? `Label QR ${selectedItems[0].sku} berhasil diunduh`
          : `${selectedItems.length} label QR berhasil diunduh`,
      )
    } catch {
      toast.error('Gagal membuat gambar PNG label QR')
    } finally {
      setDownloading(false)
    }
  }

  const handlePrint = async () => {
    if (!selectedItems.length) {
      toast.error('Pilih minimal satu bahan baku terlebih dahulu')
      return
    }

    const rendered = await Promise.all(
      selectedItems.map(async (item) => ({
        item,
        qr:
          qrMap[item.id] ??
          (await QRCode.toDataURL(item.sku, {
            errorCorrectionLevel: 'M',
            margin: 1,
            width: 360,
            color: { dark: '#000000', light: '#FFFFFF' },
          })),
      })),
    )

    const printWin = window.open('', '_blank', 'width=820,height=700')
    if (!printWin) {
      toast.error('Popup cetak diblokir browser. Izinkan popup lalu coba lagi.')
      return
    }

    const pageCss =
      preset === 'thermal-50x30'
        ? `
          @page { size: 50mm 30mm; margin: 0; }
          body { margin: 0; padding: 0; background: #fff; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
          .sheet { display: block; }
          .label {
            width: 50mm; height: 30mm; box-sizing: border-box;
            padding: 2mm; page-break-after: always; break-after: page;
            display: flex; align-items: center; gap: 2mm; background: #fff;
          }
          .label:last-child { page-break-after: auto; break-after: auto; }
          .qr { width: 24mm; height: 24mm; flex-shrink: 0; image-rendering: pixelated; }
          .info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; height: 24mm; }
          .brand { font-size: 6.5pt; font-weight: 700; letter-spacing: 0.08em; color: #000; }
          .name { font-size: 9pt; font-weight: 700; line-height: 1.15; color: #000; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
          .unit { font-size: 6.5pt; color: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .sku { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 7.5pt; font-weight: 700; background: #000; color: #fff; padding: 1mm 1.5mm; text-align: center; letter-spacing: 0.03em; }
        `
        : preset === 'thermal-58'
          ? `
            @page { size: 58mm auto; margin: 2mm; }
            body { margin: 0; padding: 0; background: #fff; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
            .sheet { display: flex; flex-direction: column; gap: 4mm; }
            .label {
              width: 54mm; box-sizing: border-box; padding: 3mm 2mm;
              border-bottom: 1px dashed #000; text-align: center;
              page-break-inside: avoid; break-inside: avoid;
            }
            .brand { font-size: 7pt; font-weight: 700; letter-spacing: 0.1em; margin-bottom: 1.5mm; }
            .qr { width: 38mm; height: 38mm; margin: 0 auto 2mm; display: block; image-rendering: pixelated; }
            .name { font-size: 10pt; font-weight: 700; line-height: 1.2; color: #000; margin-bottom: 1mm; }
            .unit { font-size: 7.5pt; color: #333; margin-bottom: 2mm; }
            .sku { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5pt; font-weight: 700; background: #000; color: #fff; padding: 1.2mm 2mm; display: inline-block; width: 100%; box-sizing: border-box; }
          `
          : `
            @page { size: A4 portrait; margin: 10mm; }
            body { margin: 0; padding: 0; background: #fff; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
            .sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
            .label {
              border: 1px dashed #9ca3af; border-radius: 3mm; padding: 3.5mm;
              text-align: center; page-break-inside: avoid; break-inside: avoid;
              display: flex; flex-direction: column; align-items: center;
            }
            .brand { font-size: 7pt; font-weight: 700; letter-spacing: 0.1em; color: #111; margin-bottom: 2mm; }
            .qr { width: 34mm; height: 34mm; margin-bottom: 2mm; image-rendering: pixelated; }
            .name { font-size: 10pt; font-weight: 700; line-height: 1.2; color: #000; margin-bottom: 1mm; }
            .unit { font-size: 7.5pt; color: #4b5563; margin-bottom: 2mm; }
            .sku { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5pt; font-weight: 700; background: #000; color: #fff; padding: 1.2mm 2.5mm; border-radius: 1.5mm; width: 100%; box-sizing: border-box; }
          `

    const labelsHtml = rendered
      .map(({ item, qr }) => {
        const unitMeta = escapeHtml(formatUnitMeta(item))
        const name = escapeHtml(item.name)
        const sku = escapeHtml(item.sku)

        if (preset === 'thermal-50x30') {
          return `
            <div class="label">
              <img class="qr" src="${qr}" alt="QR ${sku}" />
              <div class="info">
                <div class="brand">GODINOV SO</div>
                <div class="name">${name}</div>
                <div class="unit">${unitMeta}</div>
                <div class="sku">${sku}</div>
              </div>
            </div>
          `
        }
        return `
          <div class="label">
            <div class="brand">GODINOV STOCK OPNAME</div>
            <img class="qr" src="${qr}" alt="QR ${sku}" />
            <div class="name">${name}</div>
            <div class="unit">${unitMeta}</div>
            <div class="sku">${sku}</div>
          </div>
        `
      })
      .join('')

    printWin.document.open()
    printWin.document.write(`
      <!doctype html>
      <html lang="id">
        <head>
          <meta charset="utf-8" />
          <title>Cetak Label QR Bahan Baku — Godinov SO</title>
          <style>
            * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            ${pageCss}
          </style>
        </head>
        <body>
          <div class="sheet">${labelsHtml}</div>
          <script>
            window.onload = function () {
              setTimeout(function () { window.print(); }, 180);
            };
          </script>
        </body>
      </html>
    `)
    printWin.document.close()
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cn(
        'm-auto w-[min(44rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-fg shadow-overlay',
        'backdrop:bg-brand/40',
      )}
      aria-labelledby="qr-modal-title"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-accent">
            <QrCode className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="qr-modal-title" className="text-pos-lg font-semibold leading-tight">
              {isBulk ? 'Cetak & Unduh Label QR Bahan Baku' : 'Label QR Bahan Baku'}
            </h2>
            <p className="text-pos-xs text-fg-muted">
              Scan label ini dengan aplikasi Godinov SO untuk langsung membuka form hitung item.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-fg-muted transition hover:bg-surface-muted hover:text-fg"
          aria-label="Tutup modal"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex max-h-[75vh] flex-col gap-5 overflow-y-auto p-5">
        {/* Preset ukuran printer */}
        <div className="flex flex-col gap-2">
          <span className="text-pos-xs font-semibold uppercase tracking-wider text-fg-muted">
            Format Printer / Tempelan
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {PRESETS.map((p) => {
              const active = preset === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition',
                    active
                      ? 'border-accent bg-accent-subtle/60 ring-1 ring-accent'
                      : 'border-border bg-surface hover:bg-surface-muted/60',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-pos-sm font-semibold text-fg">{p.label}</span>
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                        active ? 'bg-accent text-white' : 'bg-surface-muted text-fg-muted',
                      )}
                    >
                      {p.badge}
                    </span>
                  </div>
                  <span className="text-pos-xs text-fg-muted">{p.sublabel}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Preview Label Clean Monochrome */}
        {previewItem ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface-muted/60 p-5">
            <span className="text-pos-xs font-medium text-fg-muted">
              Pratinjau Label ({PRESETS.find((p) => p.id === preset)?.label})
            </span>

            {preset === 'thermal-50x30' ? (
              <div className="flex w-full max-w-[340px] items-center gap-3.5 rounded-xl border-2 border-neutral-900 bg-white p-3.5 text-neutral-900 shadow-sm">
                <div className="flex size-[108px] shrink-0 items-center justify-center rounded-md bg-white">
                  {qrMap[previewItem.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrMap[previewItem.id]}
                      alt={`QR ${previewItem.sku}`}
                      className="size-[104px] [image-rendering:pixelated]"
                    />
                  ) : (
                    <div className="size-[104px] animate-pulse rounded bg-neutral-200" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch border-l border-neutral-200 pl-3">
                  <span className="text-[10px] font-bold tracking-[0.12em] text-neutral-600">
                    GODINOV SO
                  </span>
                  <div className="my-1">
                    <p className="line-clamp-2 text-sm font-bold leading-snug text-black">
                      {previewItem.name}
                    </p>
                    <p className="truncate text-[11px] text-neutral-600">
                      {formatUnitMeta(previewItem)}
                    </p>
                  </div>
                  <div className="truncate rounded bg-black px-2 py-1 text-center font-mono text-xs font-bold tracking-wide text-white">
                    {previewItem.sku}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex w-[224px] flex-col items-center rounded-xl border-2 border-neutral-900 bg-white p-4 text-center text-neutral-900 shadow-sm">
                <span className="mb-2 text-[10px] font-bold tracking-[0.14em] text-neutral-700">
                  GODINOV STOCK OPNAME
                </span>
                <div className="mb-2.5 flex size-[148px] items-center justify-center">
                  {qrMap[previewItem.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrMap[previewItem.id]}
                      alt={`QR ${previewItem.sku}`}
                      className="size-[144px] [image-rendering:pixelated]"
                    />
                  ) : (
                    <div className="size-[144px] animate-pulse rounded bg-neutral-200" />
                  )}
                </div>
                <p className="line-clamp-2 text-sm font-bold leading-snug text-black">
                  {previewItem.name}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-600">
                  {formatUnitMeta(previewItem)}
                </p>
                <div className="mt-2.5 w-full truncate rounded-md bg-black px-2.5 py-1.5 font-mono text-xs font-bold tracking-wide text-white">
                  {previewItem.sku}
                </div>
              </div>
            )}

            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-fg-muted">
              <StickyNote className="size-3.5 shrink-0" aria-hidden="true" />
              Desain monokrom hitam-putih kontras tinggi agar mudah terbaca &amp; tajam di printer thermal.
            </p>
          </div>
        ) : null}

        {/* Daftar pilihan bahan baku (khusus mode cetak massal) */}
        {isBulk ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-pos-xs font-semibold uppercase tracking-wider text-fg-muted">
                Pilih Bahan Baku ({selectedItems.length}/{items.length} dipilih)
              </span>
              <button
                type="button"
                onClick={toggleAll}
                className="text-pos-xs font-medium text-accent hover:underline"
              >
                {selectedIds.length === items.length ? 'Batal Pilih Semua' : 'Pilih Semua'}
              </button>
            </div>
            <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-border p-2 sm:grid-cols-2">
              {items.map((item) => {
                const checked = selectedIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition',
                      checked
                        ? 'border-accent/50 bg-accent-subtle/40'
                        : 'border-transparent hover:bg-surface-muted/70',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded border',
                        checked
                          ? 'border-accent bg-accent text-white'
                          : 'border-border bg-surface',
                      )}
                    >
                      {checked ? <Check className="size-3" /> : null}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-pos-xs font-semibold text-fg">{item.name}</div>
                      <div className="truncate font-mono text-[11px] text-fg-muted">{item.sku}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-4">
        <Button variant="neutral" onClick={onClose}>
          Tutup
        </Button>
        <div className="flex items-center gap-2">
          <Button
            variant="neutral"
            onClick={handleDownloadPng}
            disabled={downloading || selectedItems.length === 0}
          >
            <Download className="size-4" aria-hidden="true" />
            {downloading
              ? 'Menyiapkan PNG…'
              : selectedItems.length > 1
                ? `Unduh ${selectedItems.length} PNG`
                : 'Unduh PNG'}
          </Button>
          <Button
            variant="primary"
            onClick={handlePrint}
            disabled={selectedItems.length === 0}
          >
            <Printer className="size-4" aria-hidden="true" />
            {selectedItems.length > 1
              ? `Cetak ${selectedItems.length} Label`
              : 'Cetak Label'}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
