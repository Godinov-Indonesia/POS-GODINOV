'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  createPackage,
  createPromo,
  deletePackage,
  deletePromo,
  getPackage,
  getPromo,
  listPackageRevisions,
  listPackages,
  listPromoRevisions,
  listPromos,
  updatePackage,
  updatePackageStatus,
  updatePromo,
  updatePromoStatus,
} from '@/lib/api/endpoints/promos'
import { getSubscription } from '@/lib/api/endpoints/subscription'
import { queryKeys } from '@/lib/query/keys'
import type {
  CreatePackageRequest,
  CreatePromoRequest,
  PackageFilterParams,
  PackageStatus,
  PromoFilterParams,
  PromoType,
  UpdatePackageRequest,
  UpdatePromoRequest,
} from '@/lib/types/api'

export function usePromoEngineAccess() {
  const query = useQuery({
    queryKey: queryKeys.subscription(),
    queryFn: getSubscription,
    staleTime: 60_000,
  })

  const policy = query.data?.effective_policy ?? query.data?.policy
  const flagFromPolicy = policy?.boolean_flags?.promo_engine
  const flagFromPlan = query.data?.subscription?.plan?.features?.find(
    (f) => f.feature_key === 'promo_engine',
  )?.is_enabled
  const hasAccess = flagFromPolicy ?? flagFromPlan ?? false

  return {
    hasAccess,
    isPending: query.isPending,
    planName: policy?.plan_name ?? query.data?.subscription?.plan_name ?? 'Gratis',
  }
}

export function usePromos(filter: PromoFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.promos(filter),
    queryFn: () => listPromos(filter),
  })
}

export function usePromoDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.promoDetail(id ?? ''),
    queryFn: () => getPromo(id!),
    enabled: !!id,
  })
}

export function usePromoRevisions(id: string | null) {
  return useQuery({
    queryKey: queryKeys.promoRevisions(id ?? ''),
    queryFn: () => listPromoRevisions(id!),
    enabled: !!id,
  })
}

export function useCreatePromo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: CreatePromoRequest) => createPromo(req),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promos'] }),
  })
}

export function useUpdatePromo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, type, input }: { id: string; type: PromoType; input: UpdatePromoRequest }) =>
      updatePromo(id, type, input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promos'] }),
  })
}

export function useDeletePromo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deletePromo(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promos'] }),
  })
}

export function useUpdatePromoStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) =>
      updatePromoStatus(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promos'] }),
  })
}

/* ── Packages Hooks ──────────────────────────────────────────────────────── */

export function usePackages(filter: PackageFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.promoPackages(filter),
    queryFn: () => listPackages(filter),
  })
}

export function usePackageDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.promoPackageDetail(id ?? ''),
    queryFn: () => getPackage(id!),
    enabled: !!id,
  })
}

export function usePackageRevisions(id: string | null) {
  return useQuery({
    queryKey: queryKeys.promoPackageRevisions(id ?? ''),
    queryFn: () => listPackageRevisions(id!),
    enabled: !!id,
  })
}

export function useCreatePackage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: Omit<CreatePackageRequest, 'price'> & { price_minor: number }) =>
      createPackage(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promo-packages'] }),
  })
}

export function useUpdatePackage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Omit<UpdatePackageRequest, 'price'> & { price_minor: number }
    }) => updatePackage(id, input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promo-packages'] }),
  })
}

export function useDeletePackage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deletePackage(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promo-packages'] }),
  })
}

export function useUpdatePackageStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PackageStatus }) =>
      updatePackageStatus(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['promo-packages'] }),
  })
}
