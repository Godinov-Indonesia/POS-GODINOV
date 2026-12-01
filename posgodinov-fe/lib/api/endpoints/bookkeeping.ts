import { adminRequest } from '@/lib/api/admin-client'
import { PosApiError } from '@/lib/api/errors'
import { BASE_URL } from '@/lib/api/http'
import { getValidAccessToken, refreshAccessToken } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'
import { toMinor } from '@/lib/money'
import type { DateRange } from '@/lib/time'
import type { ApiErrorBody, OutletId } from '@/lib/types/api'

export type BookkeepingSummaryDto = {
  gross_sales?: number
  total_discount?: number
  total_refunds?: number
  net_sales?: number
  estimated_cogs?: number
  estimated_gross_profit?: number
  restock_purchases?: number
  estimated_waste_loss?: number
  opname_variance_value?: number
  shift_cash_variance?: number
  transaction_count?: number
  payment_breakdown?: Record<string, number> | null
  cogs_disclaimer?: string | null
}

export type BookkeepingDailyRowDto = {
  date: string
  transaction_count?: number
  gross_sales?: number
  discount?: number
  total_discount?: number
  refunds?: number
  total_refunds?: number
  net_sales?: number
  cash_sales?: number
  non_cash_sales?: number
  estimated_cogs?: number
  estimated_gross_profit?: number
  restock_purchases?: number
}

export type BookkeepingResponseDto = BookkeepingSummaryDto & {
  start_date?: string
  end_date?: string
  cogs_note?: string | null
  was_clamped?: boolean
  history_days_limit?: number | null
  can_export_excel?: boolean | null
  summary?: BookkeepingSummaryDto | null
  daily_ledger?: BookkeepingDailyRowDto[] | null
  daily?: BookkeepingDailyRowDto[] | null
  ledger?: BookkeepingDailyRowDto[] | null
}

export type BookkeepingDailyRowView = {
  date: string
  transactionCount: number
  grossSalesMinor: number
  totalDiscountMinor: number
  totalRefundsMinor: number
  netSalesMinor: number
  cashSalesMinor: number
  nonCashSalesMinor: number
  estimatedCogsMinor: number
  estimatedGrossProfitMinor: number
  restockPurchasesMinor: number
}

export type BookkeepingView = {
  startDate: string
  endDate: string
  grossSalesMinor: number
  totalDiscountMinor: number
  totalRefundsMinor: number
  netSalesMinor: number
  estimatedCogsMinor: number
  estimatedGrossProfitMinor: number
  restockPurchasesMinor: number
  estimatedWasteLossMinor: number
  opnameVarianceValueMinor: number
  shiftCashVarianceMinor: number
  transactionCount: number
  paymentBreakdownMinor: Record<string, number>
  cogsDisclaimer: string | null
  wasClamped: boolean
  historyDaysLimit: number | null
  canExportExcel: boolean | null
  dailyLedger: BookkeepingDailyRowView[]
}

const rangeQuery = (range: DateRange): string =>
  `?start_date=${encodeURIComponent(range.start)}&end_date=${encodeURIComponent(range.end)}`

export async function getBookkeeping(
  outletId: OutletId,
  range: DateRange,
): Promise<BookkeepingView> {
  const dto = await adminRequest<BookkeepingResponseDto | null>(
    `/v1/business/outlets/${outletId}/reports/bookkeeping${rangeQuery(range)}`,
  )

  const src = dto?.summary ?? dto ?? {}
  const paymentBreakdownMinor: Record<string, number> = {}
  if (src.payment_breakdown) {
    for (const [method, amount] of Object.entries(src.payment_breakdown)) {
      const normalized = method.toUpperCase()
      paymentBreakdownMinor[normalized] =
        (paymentBreakdownMinor[normalized] ?? 0) + toMinor(amount ?? 0)
    }
  }

  const rawLedger = dto?.daily_ledger ?? dto?.daily ?? dto?.ledger ?? []

  return {
    startDate: dto?.start_date ?? range.start,
    endDate: dto?.end_date ?? range.end,
    grossSalesMinor: toMinor(src.gross_sales ?? 0),
    totalDiscountMinor: toMinor(src.total_discount ?? 0),
    totalRefundsMinor: toMinor(src.total_refunds ?? 0),
    netSalesMinor: toMinor(src.net_sales ?? 0),
    estimatedCogsMinor: toMinor(src.estimated_cogs ?? 0),
    estimatedGrossProfitMinor: toMinor(src.estimated_gross_profit ?? 0),
    restockPurchasesMinor: toMinor(src.restock_purchases ?? 0),
    estimatedWasteLossMinor: toMinor(src.estimated_waste_loss ?? 0),
    opnameVarianceValueMinor: toMinor(src.opname_variance_value ?? 0),
    shiftCashVarianceMinor: toMinor(src.shift_cash_variance ?? 0),
    transactionCount: src.transaction_count ?? 0,
    paymentBreakdownMinor,
    cogsDisclaimer: dto?.cogs_note ?? src.cogs_disclaimer ?? null,
    wasClamped: Boolean(dto?.was_clamped),
    historyDaysLimit: dto?.history_days_limit ?? null,
    canExportExcel: dto?.can_export_excel ?? null,
    dailyLedger: rawLedger.map((row) => ({
      date: row.date,
      transactionCount: row.transaction_count ?? 0,
      grossSalesMinor: toMinor(row.gross_sales ?? 0),
      totalDiscountMinor: toMinor(row.discount ?? row.total_discount ?? 0),
      totalRefundsMinor: toMinor(row.refunds ?? row.total_refunds ?? 0),
      netSalesMinor: toMinor(row.net_sales ?? 0),
      cashSalesMinor: toMinor(row.cash_sales ?? 0),
      nonCashSalesMinor: toMinor(row.non_cash_sales ?? 0),
      estimatedCogsMinor: toMinor(row.estimated_cogs ?? 0),
      estimatedGrossProfitMinor: toMinor(row.estimated_gross_profit ?? 0),
      restockPurchasesMinor: toMinor(row.restock_purchases ?? 0),
    })),
  }
}

function parseFilenameFromHeader(headerValue: string | null, fallback: string): string {
  if (!headerValue) return fallback
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(headerValue)
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim())
    } catch {
      return utf8Match[1].trim()
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(headerValue)
  return plainMatch?.[1]?.trim() || fallback
}

async function fetchExcelWithAuth(path: string, businessId: string, token: string): Promise<Response> {
  try {
    return await fetch(`${BASE_URL}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Business-ID': businessId,
      },
    })
  } catch (cause) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine
    const detail = cause instanceof Error ? cause.message : String(cause)
    throw new PosApiError(
      0,
      offline
        ? 'Perangkat sedang offline. Ekspor membutuhkan koneksi internet.'
        : `Server tidak merespons di ${BASE_URL}.`,
      { network: detail },
      path,
    )
  }
}

export async function exportBookkeepingExcel(
  outletId: OutletId,
  range: DateRange,
): Promise<string> {
  const businessId = useSessionStore.getState().business?.id
  if (!businessId) {
    throw new PosApiError(401, 'Business ID tidak tersedia — silakan login ulang')
  }

  const path = `/v1/business/outlets/${outletId}/reports/bookkeeping/export${rangeQuery(range)}`
  let token = await getValidAccessToken()
  let res = await fetchExcelWithAuth(path, businessId, token)

  if (res.status === 401) {
    token = await refreshAccessToken()
    res = await fetchExcelWithAuth(path, businessId, token)
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as ApiErrorBody | null
    throw new PosApiError(
      res.status,
      errBody?.message ?? 'Gagal mengekspor laporan Excel pembukuan',
      errBody?.errors,
      path,
    )
  }

  const blob = await res.blob()
  const fallbackName = `pembukuan-${outletId}-${range.start}-sd-${range.end}.xlsx`
  const filename = parseFilenameFromHeader(res.headers.get('Content-Disposition'), fallbackName)

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)

  return filename
}
