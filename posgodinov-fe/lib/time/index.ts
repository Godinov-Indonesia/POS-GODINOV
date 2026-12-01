/**
 * Waktu & deteksi jam melenceng — docs/05 §1.8.2 & §1.8.3.
 *
 * Berkas ini sengaja **tidak** mengimpor `lib/db`: Admin memakainya untuk
 * rentang laporan, dan menarik Dexie ke bundle Admin melanggar batas modul
 * ([05 §1.1.4]). Efek samping penyimpanan skew didaftarkan POS lewat
 * `subscribeClockSkew()`.
 */

import { REPORT_MAX_RANGE_DAYS } from '@/lib/constants/limits'

/** Seluruh field `client_*` dikirim ISO-8601 dengan zona waktu ([04 §C.5]). */
export const nowIso = (): string => new Date().toISOString()

/** Ambang peringatan: 5 menit. Di bawah ini, laporan masih dapat dipercaya. */
export const SKEW_WARN_MS = 5 * 60_000

export type ClockSkewListener = (skewMs: number, significant: boolean) => void

const skewListeners = new Set<ClockSkewListener>()

export function subscribeClockSkew(listener: ClockSkewListener): () => void {
  skewListeners.add(listener)
  return () => skewListeners.delete(listener)
}

/**
 * Dipanggil dari header `Date` setiap response ([05 §1.8.2]).
 *
 * ⚠️ **Jangan mengoreksi otomatis.** Menggeser `client_created_at` berdasarkan
 * skew membuat data lokal tidak konsisten dengan struk yang sudah tercetak.
 * Peringatkan operator dan minta jam perangkat diperbaiki.
 */
export function detectClockSkew(serverDateHeader: string | null): void {
  if (!serverDateHeader) return

  const serverMs = new Date(serverDateHeader).getTime()
  if (Number.isNaN(serverMs)) return

  const skew = Date.now() - serverMs
  const significant = Math.abs(skew) > SKEW_WARN_MS

  for (const listener of skewListeners) listener(skew, significant)
}

export const formatSkewMinutes = (skewMs: number): number => Math.round(Math.abs(skewMs) / 60_000)

/* ───────────────────────── Rentang tanggal laporan ───────────────────────── */

export type DateRange = {
  /** `YYYY-MM-DD` */
  start: string
  /** `YYYY-MM-DD` */
  end: string
}

const MS_PER_DAY = 24 * 60 * 60 * 1000
const JAKARTA_TZ = 'Asia/Jakarta'

function jakartaDateParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0')
  return { year: get('year'), month: get('month'), day: get('day') }
}

function formatUtcDateKey(utcMs: number): string {
  const d = new Date(utcMs)
  const y = d.getUTCFullYear()
  const m = `${d.getUTCMonth() + 1}`.padStart(2, '0')
  const day = `${d.getUTCDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseUtcDayMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (!match) return Number.NaN
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/** `YYYY-MM-DD` menurut zona waktu Asia/Jakarta (WIB). */
export function toDateKey(date: Date): string {
  const { year, month, day } = jakartaDateParts(date)
  return `${year}-${`${month}`.padStart(2, '0')}-${`${day}`.padStart(2, '0')}`
}

export function todayKey(): string {
  return toDateKey(new Date())
}

/** Rentang `days` hari yang berakhir hari ini (inklusif, WIB). `days = 1` → hanya hari ini. */
export function lastNDays(days: number): DateRange {
  const { year, month, day } = jakartaDateParts(new Date())
  const endUtc = Date.UTC(year, month - 1, day)
  const startUtc = Date.UTC(year, month - 1, day - (days - 1))
  return { start: formatUtcDateKey(startUtc), end: formatUtcDateKey(endUtc) }
}

/** Dari tanggal 1 bulan berjalan sampai hari ini (WIB) — bisa melebihi batas 30 hari pada bulan 31 hari. */
export function monthToDate(): DateRange {
  const { year, month, day } = jakartaDateParts(new Date())
  const startUtc = Date.UTC(year, month - 1, 1)
  const endUtc = Date.UTC(year, month - 1, day)
  return { start: formatUtcDateKey(startUtc), end: formatUtcDateKey(endUtc) }
}

/** Selisih hari inklusif: `2026-08-10` → `2026-08-10` bernilai 1. */
export function rangeLengthDays(range: DateRange): number {
  if (!range.start || !range.end) return 0
  const start = parseUtcDayMs(range.start)
  const end = parseUtcDayMs(range.end)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.floor((end - start) / MS_PER_DAY) + 1
}

/**
 * Memeriksa apakah rentang tanggal valid dan masuk batas hari paket.
 * `maxDays === null` atau `maxDays <= 0` berarti tanpa batas (Pro / Enterprise).
 */
export function isRangeWithinLimit(
  range: DateRange,
  maxDays: number | null = REPORT_MAX_RANGE_DAYS,
): boolean {
  const length = rangeLengthDays(range)
  if (length < 1) return false
  if (maxDays === null || maxDays <= 0) return true
  return length <= maxDays
}

/** Waktu tampil ringkas untuk struk & riwayat, mis. `10 Agu 2026 14.05`. */
export function formatDateTimeId(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function formatTimeId(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  )
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T00:00:00`)
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function formatDateShortId(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T00:00:00`)
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(d)
}

export function formatDateRangeId(range: DateRange): string {
  if (!range.start || !range.end) return ''
  if (range.start === range.end) return formatDateId(range.start)

  const d1 = new Date(`${range.start}T00:00:00`)
  const d2 = new Date(`${range.end}T00:00:00`)

  if (d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth()) {
    return `${d1.getDate()} – ${formatDateId(range.end)}`
  }
  if (d1.getFullYear() === d2.getFullYear()) {
    return `${formatDateShortId(range.start)} – ${formatDateId(range.end)}`
  }
  return `${formatDateId(range.start)} – ${formatDateId(range.end)}`
}
