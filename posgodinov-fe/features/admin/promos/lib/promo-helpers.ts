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
    return r.min_purchase ? `${base} (min. ${formatIdr(r.min_purchase)})` : base
  }
  if (type === 'MIN_QTY') {
    const r = rule as PromoRuleMinQtyDto
    return `Min. ${r.min_qty} item → ${formatRewardSummary(r.reward)}`
  }
  if (type === 'BUY_X_GET_Y') {
    const r = rule as PromoRuleBuyXGetYDto
    return `Beli ${r.buy_qty} Dapat ${r.get_qty} → ${formatRewardSummary(r.reward)}`
  }
  const r = rule as PromoRuleRewardOnlyDto
  return formatRewardSummary(r.reward)
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDatetimeLocalValue(val: string): string {
  if (!val) return new Date().toISOString()
  return new Date(val).toISOString()
}
