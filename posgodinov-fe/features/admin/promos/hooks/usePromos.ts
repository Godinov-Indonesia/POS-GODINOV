'use client'

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import { listCategories } from '@/lib/api/endpoints/categories'
import { listProducts } from '@/lib/api/endpoints/products'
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
  Category,
  CreatePackageRequest,
  CreatePromoRequest,
  Outlet,
  PackageFilterParams,
  PackageStatus,
  PromoFilterParams,
  PromoType,
  UpdatePackageRequest,
  UpdatePromoRequest,
} from '@/lib/types/api'
import type { ProductView } from '@/lib/types/domain'

export type CatalogProductOption = ProductView & {
  outletName: string
  displayName: string
}

export type CatalogCategoryOption = Category & {
  outletName: string
  displayName: string
}

export function useMultiOutletCatalog(outletIds: string[], outlets: Outlet[]) {
  const uniqueOutletIds = React.useMemo(
    () => Array.from(new Set(outletIds.filter(Boolean))),
    [outletIds],
  )

  const productQueries = useQueries({
    queries: uniqueOutletIds.map((outletId) => ({
      queryKey: queryKeys.products(outletId),
      queryFn: () => listProducts(outletId),
      enabled: !!outletId,
    })),
  })

  const categoryQueries = useQueries({
    queries: uniqueOutletIds.map((outletId) => ({
      queryKey: queryKeys.categories(outletId),
      queryFn: () => listCategories(outletId),
      enabled: !!outletId,
    })),
  })

  const outletNameById = React.useMemo(
    () => new Map(outlets.map((o) => [o.id, o.name])),
    [outlets],
  )

  const products = React.useMemo<CatalogProductOption[]>(() => {
    const byId = new Map<string, ProductView>()
    for (const q of productQueries) {
      for (const p of q.data ?? []) {
        if (!byId.has(p.id)) byId.set(p.id, p)
      }
    }
    const raw = Array.from(byId.values())
    const nameCounts = new Map<string, number>()
    for (const p of raw) {
      const key = p.name.trim().toLowerCase()
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
    }

    return raw
      .map((p) => {
        const outletName = outletNameById.get(p.outlet_id) ?? p.outlet_id
        const isDup = (nameCounts.get(p.name.trim().toLowerCase()) ?? 0) > 1
        return {
          ...p,
          outletName,
          displayName: isDup ? `${p.name} (${outletName})` : p.name,
        }
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'))
  }, [productQueries, outletNameById])

  const categories = React.useMemo<CatalogCategoryOption[]>(() => {
    const byId = new Map<string, Category>()
    for (const q of categoryQueries) {
      for (const c of q.data ?? []) {
        if (!byId.has(c.id)) byId.set(c.id, c)
      }
    }
    const raw = Array.from(byId.values())
    const nameCounts = new Map<string, number>()
    for (const c of raw) {
      const key = c.name.trim().toLowerCase()
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
    }

    return raw
      .map((c) => {
        const outletName = outletNameById.get(c.outlet_id) ?? c.outlet_id
        const isDup = (nameCounts.get(c.name.trim().toLowerCase()) ?? 0) > 1
        return {
          ...c,
          outletName,
          displayName: isDup ? `${c.name} (${outletName})` : c.name,
        }
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'))
  }, [categoryQueries, outletNameById])

  const isPending =
    uniqueOutletIds.length > 0 &&
    (productQueries.some((q) => q.isPending) || categoryQueries.some((q) => q.isPending))

  const isFetching =
    productQueries.some((q) => q.isFetching) || categoryQueries.some((q) => q.isFetching)

  return {
    products,
    categories,
    isPending,
    isFetching,
  }
}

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
