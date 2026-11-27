'use client'

import { LogOut, RefreshCw } from 'lucide-react'
import * as React from 'react'

import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { SingleCategoryForm } from '@/features/admin/categories/components/CategoryScreen'
import { RawMaterialCreateForm } from '@/features/admin/inventory/components/RawMaterialForm'
import { OnboardingStepper } from '@/features/admin/onboarding/components/OnboardingStepper'
import type { useOnboardingReadiness } from '@/features/admin/onboarding/hooks/useOnboardingReadiness'
import { OutletForm } from '@/features/admin/outlets/components/OutletForm'
import { ProductCreateForm } from '@/features/admin/products/components/ProductForm'
import { StaffCreateForm } from '@/features/admin/staff/components/StaffForm'
import { hardLogout } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'

type Readiness = ReturnType<typeof useOnboardingReadiness>

/**
 * Gerbang onboarding wajib sebelum pengguna baru dapat mengakses `/admin`.
 * Setiap langkah terkunci berurutan dan beranimasi geser dari kanan ke kiri.
 */
export function OnboardingGate({ readiness }: { readiness: Readiness }) {
  const business = useSessionStore((s) => s.business)
  const {
    steps,
    completion,
    activeStepIndex,
    isLoading,
    isError,
    errorMessage,
    primaryOutletId,
    defaultCategoryId,
    markStepCompleted,
    retryAll,
  } = readiness

  const activeStep = steps[activeStepIndex] ?? steps[0]!

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-4 lg:px-8">
        <div className="flex items-center gap-3">
          <Logo priority className="h-11 sm:h-14" />
          <div className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
          <div className="hidden flex-col leading-tight sm:flex">
            <span className="text-pos-sm font-semibold text-fg">
              {business?.name || 'Setup Bisnis Baru'}
            </span>
            <span className="text-pos-xs text-fg-subtle">
              Lengkapi 5 langkah awal sebelum masuk ke dashboard
            </span>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => hardLogout('logout')}
          className="text-fg-muted hover:text-danger"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Keluar
        </Button>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <OnboardingStepper
          steps={steps}
          completion={completion}
          activeStepIndex={activeStepIndex}
        />

        {isError ? (
          <Banner tone="danger">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span>Gagal memeriksa status persiapan bisnis Anda.</span>
                {errorMessage ? (
                  <span className="text-pos-xs opacity-85">{errorMessage}</span>
                ) : null}
              </div>
              <Button type="button" variant="neutral" size="sm" onClick={() => void retryAll()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Coba Lagi
              </Button>
            </div>
          </Banner>
        ) : isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <div className="overflow-hidden">
            <div key={activeStep.key} className="animate-onboarding-slide-in flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-pos-xs font-semibold uppercase tracking-wide text-accent">
                  Langkah {activeStep.number} dari {steps.length}
                </span>
                <h1 className="text-pos-xl font-bold tracking-tight text-fg">
                  {activeStep.title}
                </h1>
                <p className="text-pos-sm text-fg-muted">{activeStep.description}</p>
              </div>

              {activeStep.key === 'outlet' ? (
                <OutletForm
                  embedded
                  onSuccess={() => {
                    void markStepCompleted('outlet')
                  }}
                />
              ) : null}

              {activeStep.key === 'staff' ? (
                <StaffCreateForm
                  key={primaryOutletId ?? 'staff-step'}
                  embedded
                  defaultOutletId={primaryOutletId ?? undefined}
                  onSuccess={() => {
                    void markStepCompleted('staff')
                  }}
                />
              ) : null}

              {activeStep.key === 'category' ? (
                primaryOutletId ? (
                  <SingleCategoryForm
                    outletId={primaryOutletId}
                    onSuccess={() => {
                      void markStepCompleted('category')
                    }}
                  />
                ) : (
                  <Skeleton className="h-64 w-full" />
                )
              ) : null}

              {activeStep.key === 'rawMaterial' ? (
                <RawMaterialCreateForm
                  embedded
                  onSuccess={() => {
                    void markStepCompleted('rawMaterial')
                  }}
                />
              ) : null}

              {activeStep.key === 'product' ? (
                <ProductCreateForm
                  embedded
                  defaultCategoryId={defaultCategoryId}
                  onSuccess={() => {
                    void markStepCompleted('product')
                  }}
                />
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
