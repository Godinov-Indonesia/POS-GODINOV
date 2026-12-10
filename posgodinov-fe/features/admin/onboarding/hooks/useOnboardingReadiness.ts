'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import { getSessionBootstrap } from '@/lib/api/endpoints/auth'
import { applyBootstrapSession } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'
import { queryKeys } from '@/lib/query/keys'
import type { BusinessBootstrapPayload } from '@/lib/types/api'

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

/**
 * Menghitung kesiapan onboarding dari endpoint tunggal `GET /api/auth/bootstrap`
 * (yang memanggil `GET /v1/business/bootstrap` di BE).
 *
 * Sumber kebenaran tunggal ini menghilangkan 5 query list berat saat boot dan
 * memastikan tidak ada flash halaman onboarding pada akun yang sudah selesai.
 */
export function useOnboardingReadiness(bootstrapOverride?: BusinessBootstrapPayload | null) {
  const queryClient = useQueryClient()
  const activeOutletId = useSessionStore((s) => s.activeOutletId)
  const setActiveOutlet = useSessionStore((s) => s.setActiveOutlet)

  const [optimisticDone, setOptimisticDone] = React.useState<
    Partial<Record<OnboardingStepKey, boolean>>
  >({})

  const bootstrapQ = useQuery({
    queryKey: queryKeys.bootstrap(),
    queryFn: getSessionBootstrap,
    enabled: !bootstrapOverride,
    staleTime: 60_000,
    retry: false,
  })

  const bootstrap = bootstrapOverride ?? bootstrapQ.data ?? null
  const outlets = React.useMemo(() => bootstrap?.outlets ?? [], [bootstrap?.outlets])
  const firstOutletId = outlets[0]?.id ?? null
  const serverSteps = bootstrap?.onboarding.steps

  // Pastikan `activeOutletId` valid dan milik bisnis saat ini.
  React.useEffect(() => {
    if (!outlets.length) return
    const valid = Boolean(activeOutletId && outlets.some((o) => o.id === activeOutletId))
    if (!valid) {
      setActiveOutlet(outlets[0]!.id)
    }
  }, [outlets, activeOutletId, setActiveOutlet])

  const completion = React.useMemo<Record<OnboardingStepKey, boolean>>(
    () => ({
      outlet: Boolean(optimisticDone.outlet || serverSteps?.outlet),
      staff: Boolean(optimisticDone.staff || serverSteps?.staff),
      category: Boolean(optimisticDone.category || serverSteps?.category),
      rawMaterial: Boolean(optimisticDone.rawMaterial || serverSteps?.raw_material),
      product: Boolean(optimisticDone.product || serverSteps?.product),
    }),
    [optimisticDone, serverSteps],
  )

  const isLoading = !bootstrap && bootstrapQ.isPending
  const isError = !bootstrap && bootstrapQ.isError
  const errorMessage = bootstrapQ.error instanceof Error ? bootstrapQ.error.message : null

  const firstIncompleteIndex = ONBOARDING_STEPS.findIndex((s) => !completion[s.key])
  const isComplete = Boolean(
    bootstrap && (bootstrap.onboarding.completed || firstIncompleteIndex === -1),
  )

  const markStepCompleted = React.useCallback(
    async (key: OnboardingStepKey) => {
      setOptimisticDone((prev) => ({ ...prev, [key]: true }))
      if (key === 'outlet') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.outlets() })
      } else if (key === 'staff') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.allStaff() })
      } else if (firstOutletId && key === 'category') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.categories(firstOutletId) })
      } else if (firstOutletId && key === 'rawMaterial') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.rawMaterials(firstOutletId) })
      } else if (firstOutletId && key === 'product') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.products(firstOutletId) })
      }

      const fresh = await queryClient.fetchQuery({
        queryKey: queryKeys.bootstrap(),
        queryFn: getSessionBootstrap,
      })
      applyBootstrapSession(fresh)
    },
    [firstOutletId, queryClient],
  )

  const retryAll = React.useCallback(async () => {
    const res = await bootstrapQ.refetch()
    if (res.data) {
      applyBootstrapSession(res.data)
    }
  }, [bootstrapQ])

  return {
    steps: ONBOARDING_STEPS,
    completion,
    activeStepIndex:
      firstIncompleteIndex === -1 ? ONBOARDING_STEPS.length - 1 : firstIncompleteIndex,
    isComplete,
    isLoading,
    isError,
    errorMessage,
    primaryOutletId: firstOutletId,
    defaultCategoryId: bootstrap?.onboarding.default_category_id ?? undefined,
    markStepCompleted,
    retryAll,
  }
}
