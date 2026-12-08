'use client'

import { ArrowRight, History, User } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Sheet } from '@/components/ui/sheet'
import { formatActiveDays, formatPromoDateId } from '@/features/admin/promos/lib/promo-helpers'
import { formatDateTimeId } from '@/lib/time'
import type { PromoRevisionDto } from '@/lib/types/api'

const rupiahFmt = new Intl.NumberFormat('id-ID')

function formatRp(amountMajor: number): string {
  return `Rp\u00A0${rupiahFmt.format(Math.round(amountMajor))}`
}

const PROMO_TYPE_LABELS: Record<string, string> = {
  CODE: 'Kode Voucher',
  ITEM_DISCOUNT: 'Diskon Item',
  BUY_X_GET_Y: 'Beli X Gratis Y',
  COMBO: 'Combo',
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Aktif',
  INACTIVE: 'Nonaktif',
  DRAFT: 'Draf',
  DELETED: 'Dihapus',
}

const DISCOUNT_TYPE_LABELS: Record<string, string> = {
  PERCENT: 'Persentase (%)',
  AMOUNT: 'Nominal (Rp)',
  FIXED_PRICE: 'Harga Khusus (Rp)',
  FREE: 'Gratis',
}

type FlatField = {
  key: string
  label: string
  display: string
  rawComparable: string
  isNumeric?: boolean
}

function formatDateField(val: unknown): string {
  if (typeof val !== 'string' || !val.trim()) return 'Tanpa Batas'
  return formatPromoDateId(val)
}

function extractReadableFields(snapshot: Record<string, unknown> | null | undefined): FlatField[] {
  if (!snapshot || typeof snapshot !== 'object') return []
  const fields: FlatField[] = []

  const add = (key: string, label: string, display: string, isNumeric = false) => {
    fields.push({ key, label, display, rawComparable: display, isNumeric })
  }

  if ('name' in snapshot && snapshot.name != null) {
    add('name', 'Nama', String(snapshot.name))
  }

  if ('code' in snapshot && snapshot.code) {
    add('code', 'Kode Voucher', String(snapshot.code))
  }

  if ('type' in snapshot && typeof snapshot.type === 'string') {
    add('type', 'Tipe Promo', PROMO_TYPE_LABELS[snapshot.type] ?? snapshot.type)
  }

  if ('price' in snapshot && typeof snapshot.price === 'number') {
    add('price', 'Harga Paket', formatRp(snapshot.price), true)
  } else if ('price_minor' in snapshot && typeof snapshot.price_minor === 'number') {
    add('price', 'Harga Paket', formatRp(snapshot.price_minor / 100), true)
  }

  if ('status' in snapshot && typeof snapshot.status === 'string') {
    add('status', 'Status', STATUS_LABELS[snapshot.status.toUpperCase()] ?? snapshot.status)
  }

  // Rule details (Promo)
  if ('rule' in snapshot && snapshot.rule && typeof snapshot.rule === 'object') {
    const rule = snapshot.rule as Record<string, unknown>
    if (typeof rule.discount_type === 'string') {
      add(
        'rule.discount_type',
        'Jenis Diskon',
        DISCOUNT_TYPE_LABELS[rule.discount_type] ?? rule.discount_type,
      )
    }
    if (typeof rule.value === 'number') {
      const isPercent = rule.discount_type === 'PERCENT'
      add(
        'rule.value',
        'Nilai Diskon',
        isPercent ? `${rule.value}%` : formatRp(rule.value),
        true,
      )
    }
    if (typeof rule.max_discount === 'number' && rule.max_discount > 0) {
      add('rule.max_discount', 'Maksimal Diskon', formatRp(rule.max_discount), true)
    }
    if (typeof rule.min_purchase === 'number' && rule.min_purchase > 0) {
      add('rule.min_purchase', 'Minimal Belanja', formatRp(rule.min_purchase), true)
    }
    if (rule.reward && typeof rule.reward === 'object') {
      const reward = rule.reward as Record<string, unknown>
      if (typeof reward.type === 'string') {
        const rewardTypeLabel = DISCOUNT_TYPE_LABELS[reward.type] ?? reward.type
        if (reward.type === 'FREE') {
          add('rule.reward', 'Hadiah / Diskon', 'Gratis')
        } else if (typeof reward.value === 'number') {
          add(
            'rule.reward',
            'Hadiah / Diskon',
            reward.type === 'PERCENT'
              ? `${reward.value}% (${rewardTypeLabel})`
              : `${formatRp(reward.value)} (${rewardTypeLabel})`,
            true,
          )
        }
      }
    }
  }

  if ('priority' in snapshot && typeof snapshot.priority === 'number') {
    add('priority', 'Prioritas', String(snapshot.priority), true)
  }

  if ('quota' in snapshot) {
    const q = snapshot.quota
    add('quota', 'Kuota Promo', typeof q === 'number' && q > 0 ? `${rupiahFmt.format(q)}x` : 'Tanpa Batas', true)
  }

  if ('start_at' in snapshot) {
    add('start_at', 'Mulai Berlaku', formatDateField(snapshot.start_at))
  }

  if ('end_at' in snapshot) {
    add('end_at', 'Berakhir', formatDateField(snapshot.end_at))
  }

  if ('active_days' in snapshot && typeof snapshot.active_days === 'number') {
    add('active_days', 'Hari Aktif', formatActiveDays(snapshot.active_days))
  }

  if ('start_time' in snapshot || 'end_time' in snapshot) {
    const st = typeof snapshot.start_time === 'string' && snapshot.start_time ? snapshot.start_time.slice(0, 5) : null
    const et = typeof snapshot.end_time === 'string' && snapshot.end_time ? snapshot.end_time.slice(0, 5) : null
    if (st || et) {
      add('time_window', 'Jam Berlaku', `${st ?? '00:00'} – ${et ?? '23:59'}`, true)
    }
  }

  if ('all_outlets' in snapshot) {
    const all = Boolean(snapshot.all_outlets)
    const outletList = Array.isArray(snapshot.outlet_ids)
      ? snapshot.outlet_ids
      : Array.isArray(snapshot.outlets)
        ? snapshot.outlets
        : []
    add(
      'all_outlets',
      'Cakupan Outlet',
      all ? 'Semua Outlet' : `${outletList.length} Outlet Terpilih`,
    )
  }

  if ('items' in snapshot && Array.isArray(snapshot.items)) {
    const items = snapshot.items as Array<Record<string, unknown>>
    const summary = items
      .map((item) => {
        const qty = typeof item.quantity === 'number' ? `${item.quantity}x ` : ''
        const label =
          (typeof item.product_name === 'string' && item.product_name) ||
          (typeof item.name === 'string' && item.name) ||
          null
        return label ? `${qty}${label}` : null
      })
      .filter(Boolean)
      .join(', ')
    add('items', 'Komponen Paket', summary || `${items.length} item`)
  }

  if ('image_url' in snapshot) {
    add('image_url', 'Gambar Paket', snapshot.image_url ? 'Terpasang' : 'Tidak ada gambar')
  }

  return fields
}

type AuditAction = {
  label: string
  tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral'
}

function inferAuditAction(
  rev: PromoRevisionDto,
  prevRev: PromoRevisionDto | null,
): AuditAction {
  if (!prevRev || rev.revision <= 1) {
    return { label: 'Dibuat', tone: 'info' }
  }
  const prevStatus = String(prevRev.snapshot?.status ?? '').toUpperCase()
  const currStatus = String(rev.snapshot?.status ?? '').toUpperCase()
  if (currStatus === 'DELETED' || rev.snapshot?.deleted_at) {
    return { label: 'Dihapus', tone: 'danger' }
  }
  if (prevStatus !== currStatus) {
    if (currStatus === 'ACTIVE') return { label: 'Diaktifkan', tone: 'success' }
    if (currStatus === 'INACTIVE') return { label: 'Dinonaktifkan', tone: 'warning' }
  }
  return { label: 'Diperbarui', tone: 'neutral' }
}

function getActorName(rev: PromoRevisionDto): string {
  const snap = rev.snapshot ?? {}
  const candidate =
    snap.updated_by_name ??
    snap.actor_name ??
    snap.created_by_name ??
    snap.modifier_name
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim()
  }
  return 'Admin Bisnis'
}

type DiffRow = {
  key: string
  label: string
  oldValue?: string
  newValue: string
  isNumeric?: boolean
}

function computeDiffRows(
  currFields: FlatField[],
  prevFields: FlatField[] | null,
): DiffRow[] {
  if (!prevFields) {
    return currFields.map((f) => ({
      key: f.key,
      label: f.label,
      newValue: f.display,
      isNumeric: f.isNumeric,
    }))
  }

  const prevMap = new Map(prevFields.map((f) => [f.key, f]))
  const currMap = new Map(currFields.map((f) => [f.key, f]))
  const allKeys = Array.from(new Set([...prevMap.keys(), ...currMap.keys()]))

  const diffs: DiffRow[] = []
  for (const key of allKeys) {
    const prev = prevMap.get(key)
    const curr = currMap.get(key)
    if (prev?.rawComparable === curr?.rawComparable) continue
    diffs.push({
      key,
      label: curr?.label ?? prev?.label ?? key,
      oldValue: prev?.display ?? '—',
      newValue: curr?.display ?? '—',
      isNumeric: curr?.isNumeric ?? prev?.isNumeric,
    })
  }
  return diffs
}

export function PromoRevisionsSheet({
  open,
  onClose,
  title,
  revisions,
  isPending,
}: {
  open: boolean
  onClose: () => void
  title: string
  revisions: PromoRevisionDto[] | undefined
  isPending: boolean
}) {
  const sortedAsc = [...(revisions ?? [])].sort((a, b) => a.revision - b.revision)
  const timelineItems = sortedAsc
    .map((rev, idx) => {
      const prevRev = idx > 0 ? sortedAsc[idx - 1]! : null
      const currFields = extractReadableFields(rev.snapshot)
      const prevFields = prevRev ? extractReadableFields(prevRev.snapshot) : null
      const diffs = computeDiffRows(currFields, prevFields)
      const action = inferAuditAction(rev, prevRev)
      return {
        rev,
        isInitial: !prevRev,
        action,
        actor: getActorName(rev),
        diffs,
      }
    })
    .reverse()

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description="Catatan kronologis perubahan aturan dan konfigurasi untuk audit operasional."
      className="lg:w-[42rem]"
      footer={
        <Button variant="neutral" onClick={onClose} className="w-full sm:w-auto">
          Tutup
        </Button>
      }
    >
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        {isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : timelineItems.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada riwayat revisi"
            description="Perubahan akan tercatat otomatis setiap kali aturan dibuat atau diperbarui."
          />
        ) : (
          <ol className="relative space-y-4 border-l-2 border-border pl-5">
            {timelineItems.map(({ rev, isInitial, action, actor, diffs }) => (
              <li key={rev.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-3.5 size-3 rounded-full border-2 border-surface bg-[#004AC6]"
                />
                <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
                  {/* Header Timeline Entry */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={action.tone}>{action.label}</Badge>
                      <span className="rounded-md bg-bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-fg-muted">
                        Revisi #{rev.revision}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-pos-xs text-fg-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-fg">
                        <User className="size-3.5 text-fg-subtle" aria-hidden="true" />
                        {actor}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="tabular-nums">{formatDateTimeId(rev.created_at)}</span>
                    </div>
                  </div>

                  {/* Daftar Perubahan Ramah Manusia */}
                  <div className="mt-3">
                    {diffs.length === 0 ? (
                      <p className="text-pos-xs italic text-fg-muted">
                        Sinkronisasi versi aturan ke outlet tanpa perubahan nilai field.
                      </p>
                    ) : (
                      <dl className="divide-y divide-border/70 text-pos-xs">
                        {diffs.map((row) => (
                          <div
                            key={row.key}
                            className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                          >
                            <dt className="shrink-0 font-semibold text-fg-muted">{row.label}</dt>
                            <dd
                              className={
                                row.isNumeric
                                  ? 'flex flex-wrap items-center gap-1.5 font-mono text-fg tabular-nums sm:justify-end'
                                  : 'flex flex-wrap items-center gap-1.5 text-fg sm:justify-end'
                              }
                            >
                              {!isInitial && row.oldValue !== undefined ? (
                                <>
                                  <span className="text-fg-subtle line-through">
                                    {row.oldValue}
                                  </span>
                                  <ArrowRight
                                    className="size-3.5 shrink-0 text-fg-subtle"
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold text-fg">{row.newValue}</span>
                                </>
                              ) : (
                                <span className="font-medium text-fg">{row.newValue}</span>
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Sheet>
  )
}
