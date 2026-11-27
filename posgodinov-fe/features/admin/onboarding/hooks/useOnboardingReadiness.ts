'use client'

import { useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import { useCategories } from '@/features/admin/categories/hooks/useCategories'
import { useRawMaterials } from '@/features/admin/inventory/hooks/useRawMaterials'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { useProducts } from '@/features/admin/products/hooks/useProducts'
import { useStaffList } from '@/features/admin/staff/hooks/useStaff'
import { useSessionStore } from '@/lib/auth/session-store'
import { queryKeys } from '@/lib/query/keys'

export type OnboardingStepKey = 'outlet' | 'staff' | 'category' | 'rawMaterial' | 'product'

export type OnboardingStepMeta = {
  key: OnboardingStepKey
  number: number
  title: string
  shortTitle: string
  description: string
}

export const ONBOARDING_STEPS: OnboardingStepMeta[] = [
  {
    key: 'outlet',
    number: 1,
    title: 'Buat Outlet Pertama',
    shortTitle: 'Outlet',
    description: 'Outlet menjadi pusat data staf, stok bahan baku, produk, dan transaksi kasir.',
  },
  {
    key: 'staff',
    number: 2,
    title: 'Daftarkan Staff Pertama',
    shortTitle: 'Staff',
    description: 'Buat akun kasir atau pengelola beserta PIN 4–6 digit untuk perangkat POS.',
  },
  {
    key: 'category',
    number: 3,
    title: 'Tambah Kategori Produk Pertama',
    shortTitle: 'Kategori',
    description: 'Kelompokkan menu di layar kasir agar lebih cepat dipindai saat transaksi.',
  },
  {
    key: 'rawMaterial',
    number: 4,
    title: 'Masukkan Bahan Baku Pertama',
    shortTitle: 'Bahan Baku',
    description: 'Catat bahan baku utama beserta satuan dasar agar stok dapat dipantau.',
  },
  {
    key: 'product',
    number: 5,
    title: 'Buat Produk / Resep Pertama',
    shortTitle: 'Produk',
    description: 'Tambahkan menu jual pertama. Penautan resep bahan baku bersifat opsional.',
  },
]

const ONBOARDING_CACHE_PREFIX = 'godinov.admin.onboarding-done.'

function hasLocalOnboardingDone(businessId?: string | null): boolean {
  if (typeof window === 'undefined' || !businessId) return false
  return window.localStorage.getItem(`${ONBOARDING_CACHE_PREFIX}${businessId}`) === '1'
}

function markLocalOnboardingDone(businessId?: string | null): void {
  if (typeof window === 'undefined' || !businessId) return
  window.localStorage.setItem(`${ONBOARDING_CACHE_PREFIX}${businessId}`, '1')
}

/**
 * Menghitung kesiapan onboarding dari data riil backend sehingga progres
 * bertahan walau pengguna logout lalu login ulang di perangkat lain.
 */
export function useOnboardingReadiness() {
  const queryClient = useQueryClient()
  const businessId = useSessionStore((s) => s.business?.id ?? null)
  const activeOutletId = useSessionStore((s) => s.activeOutletId)
  const setActiveOutlet = useSessionStore((s) => s.setActiveOutlet)

  const [optimisticDone, setOptimisticDone] = React.useState<
    Partial<Record<OnboardingStepKey, boolean>>
  >({})

  const outletsQ = useOutlets()
  const firstOutletId = outletsQ.data?.[0]?.id ?? null

  const staffQ = useStaffList(null)
  const categoriesQ = useCategories(firstOutletId)
  const rawMaterialsQ = useRawMaterials(firstOutletId)
  const productsQ = useProducts(firstOutletId)

  // Pastikan `activeOutletId` valid dan milik bisnis saat ini (bukan sisa sesi akun lain).
  React.useEffect(() => {
    if (!outletsQ.data?.length) return
    const valid = Boolean(activeOutletId && outletsQ.data.some((o) => o.id === activeOutletId))
    if (!valid) {
      setActiveOutlet(outletsQ.data[0]!.id)
    }
  }, [outletsQ.data, activeOutletId, setActiveOutlet])

  const completion = React.useMemo<Record<OnboardingStepKey, boolean>>(
    () => ({
      outlet: Boolean(optimisticDone.outlet || (outletsQ.data?.length ?? 0) > 0),
      staff: Boolean(optimisticDone.staff || (staffQ.data?.length ?? 0) > 0),
      category: Boolean(optimisticDone.category || (categoriesQ.data?.length ?? 0) > 0),
      rawMaterial: Boolean(optimisticDone.rawMaterial || (rawMaterialsQ.data?.length ?? 0) > 0),
      product: Boolean(optimisticDone.product || (productsQ.data?.length ?? 0) > 0),
    }),
    [
      optimisticDone,
      outletsQ.data,
      staffQ.data,
      categoriesQ.data,
      rawMaterialsQ.data,
      productsQ.data,
    ],
  )

  const isLoading =
    outletsQ.isPending ||
    staffQ.isPending ||
    (!!firstOutletId &&
      (categoriesQ.isPending || rawMaterialsQ.isPending || productsQ.isPending))

  const firstError =
    outletsQ.error ??
    staffQ.error ??
    (firstOutletId ? (categoriesQ.error ?? rawMaterialsQ.error ?? productsQ.error) : null)
  const isError = Boolean(firstError)
  const errorMessage = firstError instanceof Error ? firstError.message : null

  const firstIncompleteIndex = ONBOARDING_STEPS.findIndex((s) => !completion[s.key])
  const allServerStepsDone = !isLoading && !isError && firstIncompleteIndex === -1

  // Cache lokal memastikan pengguna yang sudah menuntaskan onboarding tidak
  // terjebak di gerbang jika ada kegagalan jaringan sesaat pada refetch anak.
  const isComplete =
    allServerStepsDone ||
    (!outletsQ.isPending &&
      !outletsQ.isError &&
      (outletsQ.data?.length ?? 0) > 0 &&
      hasLocalOnboardingDone(businessId))

  React.useEffect(() => {
    if (allServerStepsDone && businessId) {
      markLocalOnboardingDone(businessId)
    }
  }, [allServerStepsDone, businessId])

  const markStepCompleted = React.useCallback(
    async (key: OnboardingStepKey) => {
      setOptimisticDone((prev) => ({ ...prev, [key]: true }))
      if (key === 'outlet') {
        await queryClient.refetchQueries({ queryKey: queryKeys.outlets() })
      } else if (key === 'staff') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.allStaff() })
      } else if (firstOutletId && key === 'category') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.categories(firstOutletId) })
      } else if (firstOutletId && key === 'rawMaterial') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.rawMaterials(firstOutletId) })
      } else if (firstOutletId && key === 'product') {
        if (businessId) markLocalOnboardingDone(businessId)
        await queryClient.refetchQueries({ queryKey: queryKeys.products(firstOutletId) })
      }
    },
    [businessId, firstOutletId, queryClient],
  )

  const retryAll = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.outlets() })
    await outletsQ.refetch()
    await staffQ.refetch()
    if (firstOutletId) {
      await Promise.all([
        categoriesQ.refetch(),
        rawMaterialsQ.refetch(),
        productsQ.refetch(),
      ])
    }
  }, [queryClient, outletsQ, staffQ, categoriesQ, rawMaterialsQ, productsQ, firstOutletId])

  return {
    steps: ONBOARDING_STEPS,
    completion,
    activeStepIndex: firstIncompleteIndex === -1 ? ONBOARDING_STEPS.length - 1 : firstIncompleteIndex,
    isComplete,
    isLoading,
    isError,
    errorMessage,
    primaryOutletId: firstOutletId,
    defaultCategoryId: categoriesQ.data?.[0]?.id,
    markStepCompleted,
    retryAll,
  }
}
