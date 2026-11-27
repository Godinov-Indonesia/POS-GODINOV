'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import {
  getDashboard,
  getShiftDetail,
  listShiftReconciliation,
  listTransactionReport,
  reviewShiftEvent,
  type ReviewShiftEventInput,
} from '@/lib/api/endpoints/reports'
import { queryKeys } from '@/lib/query/keys'
import { isRangeWithinLimit, lastNDays, type DateRange } from '@/lib/time'

/** Default 7 hari — sama dengan batas keras, sehingga selalu sah. */
export function useDateRange(initialDays = 7) {
  return React.useState<DateRange>(() => lastNDays(initialDays))
}

export function useDashboard(outletId: string | null, range: DateRange) {
  return useQuery({
    queryKey: queryKeys.reportDashboard(outletId ?? '', range),
    queryFn: () => getDashboard(outletId!, range),
    // Rentang di luar batas TIDAK dikirim: request-nya sah menurut backend,
    // tetapi responsnya berpotensi puluhan megabita ([03 §11.2]).
    enabled: !!outletId && isRangeWithinLimit(range),
  })
}

export function useTransactionReport(outletId: string | null, range: DateRange) {
  return useQuery({
    queryKey: queryKeys.reportTransactions(outletId ?? '', range),
    queryFn: () => listTransactionReport(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range),
  })
}

/**
 * Rekonsiliasi shift — butir 9 ([11 §M15.3]).
 *
 * Memakai batas rentang yang sama dengan laporan transaksi. Alasannya berbeda,
 * dan lebih longgar: barisnya satu per shift, bukan satu per transaksi beserta
 * itemnya. Batasnya dipertahankan agar seluruh layar laporan berperilaku sama —
 * pemilik yang belajar "maksimal 7 hari" di satu layar tidak perlu menemukan
 * aturan berbeda di layar berikutnya.
 */
export function useShiftReconciliation(outletId: string | null, range: DateRange) {
  return useQuery({
    queryKey: queryKeys.reportShiftReconciliation(outletId ?? '', range),
    queryFn: () => listShiftReconciliation(outletId!, range),
    enabled: !!outletId && isRangeWithinLimit(range),
  })
}

/**
 * Mengambil rincian mendalam satu shift (on-demand / lazy-loading saat drawer dibuka).
 */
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
      queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] })
    },
  })
}
