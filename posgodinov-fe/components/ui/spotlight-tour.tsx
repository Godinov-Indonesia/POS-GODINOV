'use client'

import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { Button } from '@/components/ui/button'

export type TourStep = {
  id: string
  target: string
  title: string
  description: string
  area?: 'sidebar' | 'header' | 'main'
}

type HighlightRect = {
  top: number
  left: number
  width: number
  height: number
}

const PAD = 6
const CARD_WIDTH = 336

export function SpotlightTour({
  open,
  steps,
  stepIndex,
  onStepChange,
  onClose,
  onPrepareStep,
  secondaryAction,
}: {
  open: boolean
  steps: TourStep[]
  stepIndex: number
  onStepChange: (nextIndex: number) => void
  onClose: () => void
  onPrepareStep?: (step: TourStep) => void
  secondaryAction?: { label: string; onClick: () => void }
}) {
  const [rect, setRect] = React.useState<HighlightRect | null>(null)
  const [viewport, setViewport] = React.useState({ w: 1280, h: 800 })

  const activeStep = steps[stepIndex] ?? null

  const measureTarget = React.useCallback(() => {
    if (!open || !activeStep || typeof window === 'undefined') return
    setViewport({ w: window.innerWidth, h: window.innerHeight })

    const el = document.querySelector(`[data-tour="${activeStep.target}"]`)
    if (!el) {
      setRect(null)
      return
    }
    el.scrollIntoView({
      behavior: activeStep.area === 'sidebar' ? 'auto' : 'smooth',
      block: 'center',
      inline: 'nearest',
    })
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) {
      setRect(null)
      return
    }
    setRect({
      top: Math.max(4, r.top - PAD),
      left: Math.max(4, r.left - PAD),
      width: r.width + PAD * 2,
      height: r.height + PAD * 2,
    })
  }, [open, activeStep])

  React.useEffect(() => {
    if (!open || !activeStep) return
    onPrepareStep?.(activeStep)

    // Tunggu animasi sidebar / scroll selesai lalu ukur ulang agar kotak tepat sasaran
    const raf = window.requestAnimationFrame(measureTarget)
    const timer1 = window.setTimeout(measureTarget, 160)
    const timer2 = window.setTimeout(measureTarget, 320)

    window.addEventListener('resize', measureTarget)
    window.addEventListener('scroll', measureTarget, true)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer1)
      window.clearTimeout(timer2)
      window.removeEventListener('resize', measureTarget)
      window.removeEventListener('scroll', measureTarget, true)
    }
  }, [open, activeStep, onPrepareStep, measureTarget])

  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') {
        if (stepIndex < steps.length - 1) onStepChange(stepIndex + 1)
        else onClose()
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        onStepChange(stepIndex - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, stepIndex, steps.length, onStepChange, onClose])

  if (!open || !activeStep || typeof document === 'undefined') return null

  const cardWidth = Math.min(CARD_WIDTH, viewport.w - 24)
  const cardPos = computeCardPosition(rect, viewport.w, viewport.h, cardWidth)
  const isLast = stepIndex === steps.length - 1

  return createPortal(
    <div
      className="fixed inset-0 z-[90]"
      role="dialog"
      aria-modal="true"
      aria-label={`Panduan tour: ${activeStep.title}`}
    >
      {/* Lapisan penangkap klik agar pengguna tidak menekan menu di belakang tour */}
      <div className="fixed inset-0 bg-transparent" onClick={onClose} aria-hidden="true" />

      {/* Spotlight meluncur ke koordinat target aktif (portal di atas sidebar & header) */}
      {rect ? (
        <div
          aria-hidden="true"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow:
              '0 0 0 9999px rgba(15, 23, 42, 0.72), 0 0 0 4px rgba(59, 130, 246, 0.9), 0 0 22px 2px rgba(255, 255, 255, 0.45)',
          }}
          className="pointer-events-none fixed z-[91] rounded-xl border-2 border-white/95 transition-[top,left,width,height] duration-300 ease-out"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[91] bg-slate-900/70 transition-opacity duration-200"
        />
      )}

      {/* Kartu Popover Penjelasan */}
      <div
        style={{
          top: cardPos.top,
          left: cardPos.left,
          width: cardWidth,
        }}
        className="fixed z-[95] flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-fg shadow-overlay transition-[top,left] duration-300 ease-out"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-pos-xs font-semibold uppercase tracking-wide text-accent">
              Langkah {stepIndex + 1} dari {steps.length}
            </span>
            <h3 className="text-pos-base font-semibold text-fg">{activeStep.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan tour"
            className="rounded-md p-1 text-fg-muted hover:bg-bg-muted hover:text-fg"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-pos-sm leading-relaxed text-fg-muted">{activeStep.description}</p>

        {/* Progress dots */}
        <div className="flex items-center gap-1.5">
          {steps.map((s, i) => (
            <span
              key={s.id}
              className={
                i === stepIndex
                  ? 'h-1.5 w-5 rounded-full bg-accent transition-all'
                  : 'size-1.5 rounded-full bg-border-strong'
              }
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
              Lewati
            </Button>
            {secondaryAction ? (
              <Button type="button" size="sm" variant="ghost" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            {stepIndex > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="neutral"
                onClick={() => onStepChange(stepIndex - 1)}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Kembali
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => (isLast ? onClose() : onStepChange(stepIndex + 1))}
            >
              {isLast ? 'Selesai' : 'Lanjut'}
              {!isLast ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function computeCardPosition(
  rect: HighlightRect | null,
  vw: number,
  vh: number,
  cardWidth: number,
): { top: number; left: number } {
  const margin = 12
  const approxCardHeight = 220

  if (!rect) {
    return {
      top: Math.max(margin, Math.round((vh - approxCardHeight) / 2)),
      left: Math.max(margin, Math.round((vw - cardWidth) / 2)),
    }
  }

  // Prioritas 1: di kanan target (ideal untuk item sidebar di desktop)
  if (rect.left + rect.width + margin + cardWidth <= vw - margin && vw >= 768) {
    return {
      top: clamp(rect.top, margin, vh - approxCardHeight - margin),
      left: rect.left + rect.width + margin,
    }
  }

  // Prioritas 2: di bawah target
  if (rect.top + rect.height + margin + approxCardHeight <= vh - margin) {
    return {
      top: rect.top + rect.height + margin,
      left: clamp(rect.left, margin, vw - cardWidth - margin),
    }
  }

  // Prioritas 3: di atas target
  if (rect.top - margin - approxCardHeight >= margin) {
    return {
      top: rect.top - margin - approxCardHeight,
      left: clamp(rect.left, margin, vw - cardWidth - margin),
    }
  }

  // Fallback di tengah bawah layar
  return {
    top: clamp(vh - approxCardHeight - margin, margin, vh - margin),
    left: clamp(Math.round((vw - cardWidth) / 2), margin, vw - cardWidth - margin),
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), Math.max(min, max))
}
