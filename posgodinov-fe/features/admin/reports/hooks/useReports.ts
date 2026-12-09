'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import {
  exportBookkeepingExcel,
  getBookkeeping,
} from '@/lib/api/endpoints/bookkeeping'
import {
  emergencyCloseShift,
  getDashboard,
  getShiftDetail,
  listShiftReconciliation,
  listTransactionReport,
  reviewShiftEvent,
  type EmergencyCloseShiftInput,
  type ReviewShiftEventInput,
} from '@/lib/api/endpoints/reports'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import { REPORT_MAX_RANGE_DAYS } from '@/lib/constants/limits'
import { queryKeys } from '@/lib/query/keys'
import { isRangeWithinLimit, lastNDays, type DateRange } from '@/lib/time'

/** Kebijakan batas riwayat & ekspor laporan dari paket langganan aktif. */
export function useReportPlanPolicy() {
  const query = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: getSubscription,
    staleTime: 60_000,
  })

  const policy = query.data?.effective_policy ?? query.data?.policy
  const planFeatures = query.data?.subscription?.plan?.features

  const rawHistoryLimit =
    policy?.numeric_limits?.history_days_limit ??
    planFeatures?.find((f) => f.feature_key === 'history_days_limit')?.limit_value

  const isUnlimitedHistory = typeof rawHistoryLimit === 'number' && rawHistoryLimit <= 0
  const maxHistoryDays: number | null = isUnlimitedHistory
    ? null
    : typeof rawHistoryLimit === 'number' && rawHistoryLimit > 0
      ? rawHistoryLimit
      : REPORT_MAX_RANGE_DAYS

  const canExportReports =
    policy?.boolean_flags?.export_reports ??
    planFeatures?.find((f) => f.feature_key === 'export_reports')?.is_enabled ??
    false

  return {
    maxHistoryDays,
    isUnlimitedHistory,
    canExportReports,
    planName: policy?.plan_name ?? query.data?.subscription?.plan_name ?? 'Gratis',
    planCode: policy?.plan_code ?? query.data?.subscription?.plan_code ?? 'FREE',
    isPending: query.isPending,
  }
}

/** Default 7 hari — cepat dimuat dan selalu sah pada semua paket. */
export function useDateRange(initialDays = 7) {
  return React.useState<DateRange>(() => lastNDays(initialDays))
}

export function useDashboard(
  outletId: string | null,
  range: DateRange,
  maxDays: number | null = REPORT_MAX_RANGE_DAYS,
) {
  return useQuery({
    queryKey: queryKeys.reportDashboard(outletId ?? '', range),
    queryFn: () => getDashboard(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range, maxDays),
  })
}

export function useTransactionReport(
  outletId: string | null,
  range: DateRange,
  maxDays: number | null = REPORT_MAX_RANGE_DAYS,
) {
  return useQuery({
    queryKey: queryKeys.reportTransactions(outletId ?? '', range),
    queryFn: () => listTransactionReport(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range, maxDays),
  })
}

export function useShiftReconciliation(
  outletId: string | null,
  range: DateRange,
  maxDays: number | null = REPORT_MAX_RANGE_DAYS,
) {
  return useQuery({
    queryKey: queryKeys.reportShiftReconciliation(outletId ?? '', range),
    queryFn: () => listShiftReconciliation(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range, maxDays),
  })
}

export function useShiftDetail(outletId: string | null, shiftId: string | null) {
  return useQuery({
    queryKey: queryKeys.reportShiftDetail(outletId ?? '', shiftId ?? ''),
    queryFn: () => getShiftDetail(outletId!, shiftId!),
    enabled: Boolean(outletId && shiftId),
  })
}

export function useReviewShiftEvent(outletId: string, shiftId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReviewShiftEventInput) => reviewShiftEvent(outletId, shiftId!, input),
    onSuccess: (updatedDetail) => {
      if (shiftId) {
        queryClient.setQueryData(queryKeys.reportShiftDetail(outletId, shiftId), updatedDetail)
      }
      void queryClient.invalidateQueries({
        queryKey: [...queryKeys.outletScope(outletId), 'reports'],
      })
    },
  })
}

export function useEmergencyCloseShift(outletId: string, shiftId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input?: EmergencyCloseShiftInput & { idempotencyKey?: string }) =>
      emergencyCloseShift(outletId, shiftId!, input, input?.idempotencyKey),
    onSuccess: () => {
      if (shiftId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.reportShiftDetail(outletId, shiftId),
        })
      }
      void queryClient.invalidateQueries({
        queryKey: [...queryKeys.outletScope(outletId), 'reports'],
      })
    },
  })
}

export function useBookkeeping(
  outletId: string | null,
  range: DateRange,
  maxDays: number | null = REPORT_MAX_RANGE_DAYS,
) {
  return useQuery({
    queryKey: queryKeys.reportBookkeeping(outletId ?? '', range),
    queryFn: () => getBookkeeping(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range, maxDays),
  })
}

export function useExportBookkeepingExcel(outletId: string) {
  return useMutation({
    mutationFn: (range: DateRange) => exportBookkeepingExcel(outletId, range),
  })
}
