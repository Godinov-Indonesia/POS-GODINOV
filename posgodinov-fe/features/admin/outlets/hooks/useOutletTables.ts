'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getBusinessMe, updateMenuSubdomain } from '@/lib/api/endpoints/auth'
import {
  createOutletTables,
  deleteOutletTable,
  getOutletTables,
  updateOutletMenuSettings,
  updateOutletTable,
} from '@/lib/api/endpoints/outlets'
import { useSessionStore } from '@/lib/auth/session-store'
import { queryKeys } from '@/lib/query/keys'
import type {
  CreateOutletTableRequest,
  UpdateOutletMenuSettingsRequest,
  UpdateOutletTableRequest,
} from '@/lib/types/api'

export function useBusinessProfile() {
  return useQuery({
    queryKey: ['business-me'],
    queryFn: async () => {
      const biz = await getBusinessMe()
      useSessionStore.getState().setBusiness(biz)
      return biz
    },
  })
}

export function useUpdateMenuSubdomain(outletId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (subdomain: string) => updateMenuSubdomain(subdomain),
    onSuccess: (biz) => {
      useSessionStore.getState().setBusiness(biz)
      void queryClient.invalidateQueries({ queryKey: ['business-me'] })
      if (outletId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.outletTables(outletId) })
      }
    },
  })
}

export function useOutletTables(outletId: string) {
  return useQuery({
    queryKey: queryKeys.outletTables(outletId),
    queryFn: () => getOutletTables(outletId),
    enabled: Boolean(outletId),
  })
}

export function useUpdateOutletMenuSettings(outletId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateOutletMenuSettingsRequest) =>
      updateOutletMenuSettings(outletId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.outletTables(outletId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.outlets() })
    },
  })
}

export function useCreateOutletTables(outletId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateOutletTableRequest) => createOutletTables(outletId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.outletTables(outletId) })
    },
  })
}

export function useUpdateOutletTable(outletId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tableId, body }: { tableId: string; body: UpdateOutletTableRequest }) =>
      updateOutletTable(outletId, tableId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.outletTables(outletId) })
    },
  })
}

export function useDeleteOutletTable(outletId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tableId: string) => deleteOutletTable(outletId, tableId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.outletTables(outletId) })
    },
  })
}
