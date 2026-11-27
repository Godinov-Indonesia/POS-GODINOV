'use client'

import { Check, Lock } from 'lucide-react'
import * as React from 'react'

import type { OnboardingStepKey, OnboardingStepMeta } from '@/features/admin/onboarding/hooks/useOnboardingReadiness'
import { cn } from '@/lib/utils/cn'

/**
 * Stepper lingkaran terhubung di bagian atas wizard onboarding.
 * Langkah yang belum diselesaikan terkunci dan tidak dapat dilompati.
 */
export function OnboardingStepper({
  steps,
  completion,
  activeStepIndex,
}: {
  steps: OnboardingStepMeta[]
  completion: Record<OnboardingStepKey, boolean>
  activeStepIndex: number
}) {
  return (
    <nav aria-label="Progres onboarding bisnis" className="w-full">
      <ol className="flex items-start justify-between gap-1 sm:gap-2">
        {steps.map((step, index) => {
          const isDone = completion[step.key]
          const isActive = index === activeStepIndex && !isDone
          const isLast = index === steps.length - 1

          return (
            <React.Fragment key={step.key}>
              <li className="flex flex-col items-center gap-1.5 text-center">
                <div
                  aria-current={isActive ? 'step' : undefined}
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-pos-sm font-bold transition-all duration-300 sm:size-10',
                    isDone
                      ? 'border-success bg-success text-fg-inverse'
                      : isActive
                        ? 'border-accent bg-accent text-fg-inverse ring-4 ring-accent/20'
                        : 'border-border-strong bg-surface text-fg-subtle',
                  )}
                >
                  {isDone ? (
                    <Check className="size-4 stroke-[2.5]" aria-hidden="true" />
                  ) : isActive ? (
                    <span>{step.number}</span>
                  ) : (
                    <Lock className="size-3.5" aria-hidden="true" />
                  )}
                </div>
                <span
                  className={cn(
                    'max-w-[4.5rem] text-[11px] leading-tight font-medium sm:max-w-28 sm:text-pos-xs',
                    isDone
                      ? 'text-success-text'
                      : isActive
                        ? 'font-semibold text-accent'
                        : 'text-fg-subtle',
                  )}
                >
                  {step.shortTitle}
                </span>
              </li>

              {!isLast ? (
                <div
                  aria-hidden="true"
                  className={cn(
                    'mt-[17px] h-0.5 flex-1 rounded-full transition-colors duration-300 sm:mt-[19px]',
                    isDone ? 'bg-success' : 'bg-border-strong',
                  )}
                />
              ) : null}
            </React.Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
