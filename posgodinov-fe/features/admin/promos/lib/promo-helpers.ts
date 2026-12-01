import { format, isValid, parseISO } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'

import { formatIdr } from '@/lib/money'
import type {
  PromoRewardDto,
  PromoRuleBuyXGetYDto,
  PromoRuleCodeDto,
  PromoRuleDto,
  PromoRuleMinQtyDto,
  PromoRuleRewardOnlyDto,
  PromoType,
} from '@/lib/types/api'

export const PROMO_TYPE_LABELS: Record<PromoType, string> = {
  CODE: 'Kode Voucher',
  PRODUCT_DISCOUNT: 'Diskon Produk',
  CATEGORY_DISCOUNT: 'Diskon Kategori',
  MIN_QTY: 'Minimal Qty',
  BUY_X_GET_Y: 'Beli X Gratis Y',
  COMBO: 'Promo Combo',
}

export const DAY_OPTIONS = [
  { bit: 1, label: 'Sen' },
  { bit: 2, label: 'Sel' },
  { bit: 4, label: 'Rab' },
  { bit: 8, label: 'Kam' },
  { bit: 16, label: 'Jum' },
  { bit: 32, label: 'Sab' },
  { bit: 64, label: 'Min' },
] as const

export function formatActiveDays(mask: number): string {
  if (mask === 127) return 'Setiap Hari'
  const active = DAY_OPTIONS.filter((d) => (mask & d.bit) !== 0).map((d) => d.label)
  return active.length > 0 ? active.join(', ') : '—'
}

export function formatRewardSummary(reward: PromoRewardDto): string {
  switch (reward.type) {
    case 'FREE':
      return 'Gratis (100%)'
    case 'PERCENT':
      return `Diskon ${reward.value}%`
    case 'AMOUNT':
      return `Potongan ${formatIdr(reward.value)}`
    case 'FIXED_PRICE':
      return `Harga Tetap ${formatIdr(reward.value)}`
  }
}

export function formatPromoRuleSummary(type: PromoType, rule: PromoRuleDto): string {
  if (type === 'CODE') {
    const r = rule as PromoRuleCodeDto
    const base =
      r.discount_type === 'PERCENT' ? `Diskon ${r.value}%` : `Potongan ${formatIdr(r.value)}`
    const parts = [base]
    if (r.discount_type === 'PERCENT' && r.max_discount && r.max_discount > 0) {
      parts.push(`maks. ${formatIdr(r.max_discount)}`)
    }
    if (r.min_purchase && r.min_purchase > 0) {
      parts.push(`min. ${formatIdr(r.min_purchase)}`)
    }
    return parts.length > 1 ? `${parts[0]} (${parts.slice(1).join(', ')})` : parts[0]
  }
  if (type === 'MIN_QTY') {
    const r = rule as PromoRuleMinQtyDto
    return `Min. ${r.min_qty} item -> ${formatRewardSummary(r.reward)}`
  }
  if (type === 'BUY_X_GET_Y') {
    const r = rule as PromoRuleBuyXGetYDto
    return `Beli ${r.buy_qty} Dapat ${r.get_qty} -> ${formatRewardSummary(r.reward)}`
  }
  const r = rule as PromoRuleRewardOnlyDto
  return formatRewardSummary(r.reward)
}

function toJakartaWallDate(iso?: string | null): Date | null {
  if (!iso) return null
  const parsed = parseISO(iso)
  const date = isValid(parsed) ? parsed : new Date(iso)
  if (Number.isNaN(date.getTime())) return null

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0')

  return new Date(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  )
}

export function formatPromoDateId(iso?: string | null): string {
  const wall = toJakartaWallDate(iso)
  if (!wall) return '—'
  return format(wall, 'd MMM yyyy', { locale: idLocale })
}

export function formatPromoDateTimeId(iso?: string | null): string {
  const wall = toJakartaWallDate(iso)
  if (!wall) return '—'
  return `${format(wall, 'd MMM yyyy, HH:mm', { locale: idLocale })} WIB`
}

export function normalizeTimeValue(raw?: string | null): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/^(\d{2}:\d{2})/)
  return match ? match[1] : trimmed.slice(0, 5)
}

export function toDatetimeLocalValue(iso?: string | null): string {
  const wall = toJakartaWallDate(iso)
  if (!wall) return ''
  return format(wall, "yyyy-MM-dd'T'HH:mm")
}

export function parseDatetimeLocalWib(val: string): Date | null {
  const trimmed = val.trim()
  if (!trimmed) return null
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}:00+07:00`
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)
      ? `${trimmed}+07:00`
      : trimmed
  const d = parseISO(iso)
  return isValid(d) ? d : null
}

export function fromDatetimeLocalValue(val: string): string {
  const d = parseDatetimeLocalWib(val)
  return d ? d.toISOString() : new Date().toISOString()
}

/**
 * Mengurai angka lokal / berpemisah ribuan dengan aman.
 * Contoh: `"45.000"` -> `45000`, `"45,000"` -> `45000`, `"12,5"` -> `12.5`, `""` -> `null`.
 */
export function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/rp/gi, '').replace(/\s+/g, '')
  if (!cleaned) return null

  const sign = cleaned.startsWith('-') ? -1 : 1
  const body = cleaned.replace(/^[+-]/, '')
  if (!body || !/^\d[\d.,]*$/.test(body)) return Number.NaN

  const hasDot = body.includes('.')
  const hasComma = body.includes(',')

  let normalized: string
  if (hasDot && hasComma) {
    const lastDot = body.lastIndexOf('.')
    const lastComma = body.lastIndexOf(',')
    if (lastComma > lastDot) {
      normalized = body.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = body.replace(/,/g, '')
    }
  } else if (hasDot) {
    const parts = body.split('.')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = body.replace(/\./g, '')
    } else {
      normalized = body
    }
  } else if (hasComma) {
    const parts = body.split(',')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = body.replace(/,/g, '')
    } else {
      normalized = body.replace(',', '.')
    }
  } else {
    normalized = body
  }

  const num = Number(normalized)
  return Number.isFinite(num) ? sign * num : Number.NaN
}

export function parseLocalizedInt(raw: string): number | null {
  const num = parseLocalizedNumber(raw)
  if (num === null) return null
  if (!Number.isFinite(num) || !Number.isInteger(num)) return Number.NaN
  return num
}

export function promoTypeSupportsTargets(type: PromoType): boolean {
  return type !== 'CODE'
}

export function promoTypeAllowedTargetKinds(type: PromoType): ('PRODUCT' | 'CATEGORY')[] {
  if (type === 'PRODUCT_DISCOUNT') return ['PRODUCT']
  if (type === 'CATEGORY_DISCOUNT') return ['CATEGORY']
  if (type === 'CODE') return []
  return ['PRODUCT', 'CATEGORY']
}

export function promoTypeUsesRole(type: PromoType): boolean {
  return type === 'BUY_X_GET_Y'
}

export function promoTypeUsesTargetQty(type: PromoType): boolean {
  return type === 'COMBO'
}
