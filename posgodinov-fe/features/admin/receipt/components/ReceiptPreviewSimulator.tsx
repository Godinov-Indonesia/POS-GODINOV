'use client'

import { Printer } from 'lucide-react'
import Image from 'next/image'
import QRCode from 'qrcode'
import * as React from 'react'

import type { ReceiptTemplateConfig, SeparatorStyle } from '@/lib/api/endpoints/receipt-settings'
import { formatIdr } from '@/lib/money'
import { cn } from '@/lib/utils/cn'

type PaperWidth = '58mm' | '80mm'

export type ReceiptPreviewSimulatorProps = {
  prefix: string
  template: ReceiptTemplateConfig
  businessName: string
  outletName: string
  outletAddress: string
  canCustomize: boolean
}

const SAMPLE_ITEMS = [
  {
    name: 'Kopi Susu Gula Aren (L)',
    qty: 2,
    unitPriceMinor: 2500000,
    note: 'Less sugar, es sedang',
  },
  {
    name: 'Croissant Butter',
    qty: 1,
    unitPriceMinor: 2200000,
    note: 'Hangatkan sebentar',
  },
] as const

const SAMPLE_SUBTOTAL_MINOR = 7200000
const SAMPLE_DISCOUNT_MINOR = 720000
const SAMPLE_TOTAL_MINOR = 6480000
const SAMPLE_PAID_MINOR = 10000000
const SAMPLE_CHANGE_MINOR = 3520000

function ReceiptSeparator({ style }: { style: SeparatorStyle }) {
  if (style === 'CLEAN') {
    return <div className="my-2 border-t border-border/60" aria-hidden="true" />
  }
  if (style === 'EQUALS') {
    return (
      <div
        className="my-1.5 overflow-hidden whitespace-nowrap font-mono text-[10px] tracking-tight text-fg-subtle select-none"
        aria-hidden="true"
      >
        ================================================
      </div>
    )
  }
  if (style === 'DOTTED') {
    return <div className="my-2 border-t border-dotted border-fg/50" aria-hidden="true" />
  }
  return <div className="my-2 border-t border-dashed border-fg/50" aria-hidden="true" />
}

export function ReceiptPreviewSimulator({
  prefix,
  template,
  businessName,
  outletName,
  outletAddress,
  canCustomize,
}: ReceiptPreviewSimulatorProps) {
  const [paperWidth, setPaperWidth] = React.useState<PaperWidth>('58mm')
  const [qrDataUrl, setQrDataUrl] = React.useState<string>('')
  const [failedLogoUrl, setFailedLogoUrl] = React.useState<string | null>(null)

  const normalizedPrefix = prefix.length >= 2 ? prefix : 'GNV'
  const sampleCode = `${normalizedPrefix}-261202-A7F3`
  const effectiveWatermark = template.show_watermark || !canCustomize
  const logoFailed = failedLogoUrl === template.logo_url

  React.useEffect(() => {
    let active = true
    if (!template.show_qr_code) return
    QRCode.toDataURL(sampleCode, { width: 160, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [sampleCode, template.show_qr_code])

  const alignLeft = template.header_alignment === 'LEFT'
  const displayTitle = template.header_title.trim() || businessName || outletName || 'Godinov Coffee'
  const displaySubtitle =
    template.header_subtitle.trim() ||
    (!template.header_title.trim() && outletName && outletName !== displayTitle ? outletName : '')

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-bg-muted p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-pos-sm font-semibold text-fg">
          <Printer className="size-4 text-accent" aria-hidden="true" />
          <span>Simulasi Struk Thermal</span>
        </div>

        <div
          role="group"
          aria-label="Lebar kertas thermal"
          className="inline-flex rounded-lg border border-border bg-surface p-0.5"
        >
          {(['58mm', '80mm'] as const).map((width) => (
            <button
              key={width}
              type="button"
              onClick={() => setPaperWidth(width)}
              className={cn(
                'rounded-md px-2.5 py-1 font-mono text-pos-xs font-semibold transition-colors',
                paperWidth === width
                  ? 'bg-accent text-fg-inverse'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              {width}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-center py-2">
        <div
          className={cn(
            'w-full rounded-md border border-border bg-surface p-4 font-mono text-fg shadow-elevated transition-[max-width] duration-200',
            paperWidth === '58mm' ? 'max-w-[272px] text-[11px] leading-snug' : 'max-w-[360px] text-[12px] leading-snug',
          )}
        >
          {/* Header Toko */}
          <div
            className={cn(
              'flex flex-col gap-1',
              alignLeft ? 'items-start text-left' : 'items-center text-center',
            )}
          >
            {template.show_logo && template.logo_url && !logoFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={template.logo_url}
                alt="Logo toko"
                onError={() => setFailedLogoUrl(template.logo_url)}
                className="mb-1 max-h-14 max-w-[140px] object-contain grayscale contrast-125"
              />
            ) : null}

            <p className="text-[14px] font-bold tracking-tight uppercase">{displayTitle}</p>

            {displaySubtitle ? <p className="font-semibold text-fg-muted">{displaySubtitle}</p> : null}

            {template.show_address && outletAddress.trim() ? (
              <p className="text-fg-muted">{outletAddress}</p>
            ) : null}

            {template.phone_override.trim() ? (
              <p className="text-fg-muted">Telp: {template.phone_override.trim()}</p>
            ) : null}

            {template.header_note.trim() ? (
              <p className="whitespace-pre-wrap text-fg-muted">{template.header_note.trim()}</p>
            ) : null}
          </div>

          <ReceiptSeparator style={template.separator_style} />

          {/* Metadata Transaksi */}
          <div className="space-y-0.5 text-fg-muted">
            <div className="flex justify-between gap-2">
              <span>No. Struk</span>
              <span className="font-semibold text-fg">{sampleCode}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Tanggal</span>
              <span>02 Des 2026 14:35</span>
            </div>
            {template.show_cashier ? (
              <div className="flex justify-between gap-2">
                <span>Kasir</span>
                <span>Rina Putri</span>
              </div>
            ) : null}
            {template.show_customer ? (
              <div className="flex justify-between gap-2">
                <span>Pelanggan</span>
                <span>Budi Santoso</span>
              </div>
            ) : null}
          </div>

          <ReceiptSeparator style={template.separator_style} />

          {/* Daftar Item */}
          <div className="space-y-1.5">
            {SAMPLE_ITEMS.map((item) => {
              const lineTotal = item.qty * item.unitPriceMinor
              return (
                <div key={item.name}>
                  <p className="font-semibold text-fg">{item.name}</p>
                  <div className="flex justify-between gap-2 text-fg-muted">
                    <span>
                      {item.qty} x {formatIdr(item.unitPriceMinor)}
                    </span>
                    <span className="font-medium text-fg">{formatIdr(lineTotal)}</span>
                  </div>
                  {template.show_item_notes && item.note ? (
                    <p className="pl-2 text-[10px] text-fg-subtle italic">
                      Catatan: {item.note}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>

          <ReceiptSeparator style={template.separator_style} />

          {/* Ringkasan Total */}
          <div className="space-y-0.5">
            {template.show_discount_breakdown ? (
              <>
                <div className="flex justify-between gap-2 text-fg-muted">
                  <span>Subtotal</span>
                  <span>{formatIdr(SAMPLE_SUBTOTAL_MINOR)}</span>
                </div>
                <div className="flex justify-between gap-2 text-fg-muted">
                  <span>Diskon (HEMAT10)</span>
                  <span>-{formatIdr(SAMPLE_DISCOUNT_MINOR)}</span>
                </div>
              </>
            ) : null}

            <div className="flex justify-between gap-2 pt-0.5 text-[13px] font-bold text-fg">
              <span>TOTAL</span>
              <span>{formatIdr(SAMPLE_TOTAL_MINOR)}</span>
            </div>

            {template.show_payment_detail ? (
              <div className="space-y-0.5 pt-1 text-fg-muted">
                <div className="flex justify-between gap-2">
                  <span>Tunai</span>
                  <span>{formatIdr(SAMPLE_PAID_MINOR)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Kembali</span>
                  <span>{formatIdr(SAMPLE_CHANGE_MINOR)}</span>
                </div>
              </div>
            ) : null}
          </div>

          <ReceiptSeparator style={template.separator_style} />

          {/* Footer & QR */}
          <div className="flex flex-col items-center gap-2 text-center">
            {template.footer_text.trim() ? (
              <p className="whitespace-pre-wrap text-fg-muted">{template.footer_text.trim()}</p>
            ) : null}

            {template.show_qr_code && qrDataUrl ? (
              <div className="flex flex-col items-center gap-1 pt-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR ${sampleCode}`}
                  className="size-20 object-contain"
                />
                <span className="text-[10px] text-fg-subtle">{sampleCode}</span>
              </div>
            ) : null}

            {effectiveWatermark ? (
              <div className="mt-1 flex w-full flex-col items-center gap-1 border-t border-border/60 pt-2">
                <Image
                  src="/images/godinov_pos_primary_logo.png"
                  alt="Godinov POS"
                  width={152}
                  height={48}
                  className="h-4 w-auto object-contain opacity-80 grayscale"
                />
                <span className="text-[10px] text-fg-subtle">Powered by Godinov POS</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
