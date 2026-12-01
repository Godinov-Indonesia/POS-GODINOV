'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getOutletReceiptSettings,
  updateOutletReceiptSettings,
  type ReceiptSettingsResponse,
  type UpdateReceiptSettingsRequest,
} from '@/lib/api/endpoints/receipt-settings'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import { queryKeys } from '@/lib/query/keys'

export const receiptSettingsKey = queryKeys.receiptSettings

export function useCustomReceiptAccess() {
  const query = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: getSubscription,
    staleTime: 60_000,
  })

  const policy = query.data?.effective_policy ?? query.data?.policy
  const flagFromPolicy = policy?.boolean_flags?.custom_receipt
  const flagFromPlan = query.data?.subscription?.plan?.features?.find(
    (f) => f.feature_key === 'custom_receipt',
  )?.is_enabled
  const hasAccess = flagFromPolicy ?? flagFromPlan ?? false

  return {
    hasAccess,
    isPending: query.isPending,
    planName:
      policy?.plan_name ??
      query.data?.subscription?.plan?.name ??
      query.data?.subscription?.plan_name ??
      'Gratis',
  }
}

export function useReceiptSettings(outletId: string | null | undefined) {
  return useQuery({
    queryKey: receiptSettingsKey(outletId ?? ''),
    queryFn: () => getOutletReceiptSettings(outletId!),
    enabled: Boolean(outletId),
  })
}

export function useUpdateReceiptSettings(outletId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: UpdateReceiptSettingsRequest) =>
      updateOutletReceiptSettings(outletId, body),
    onSuccess: (updated: ReceiptSettingsResponse, variables) => {
      queryClient.setQueryData(receiptSettingsKey(outletId), updated)
      if (variables.apply_to_all_outlets) {
        void queryClient.invalidateQueries({
          predicate: (q) => q.queryKey[0] === 'outlet' && q.queryKey[2] === 'receipt-settings',
        })
      } else {
        void queryClient.invalidateQueries({ queryKey: receiptSettingsKey(outletId) })
      }
    },
  })
}
