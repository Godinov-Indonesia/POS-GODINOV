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
const VIEWPORT_MARGIN = 12
const APPROX_CARD_HEIGHT = 220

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
  const [cardHeight, setCardHeight] = React.useState(APPROX_CARD_HEIGHT)
  const cardRef = React.useRef<HTMLDivElement>(null)

  const activeStep = steps[stepIndex] ?? null

  /**
   * Hanya membaca posisi target. Tidak memanggil `scrollIntoView` di sini agar
   * event scroll/resize (termasuk scroll manual pengguna) tidak memicu scroll
   * balik secara terus-menerus.
   */
  const measureTarget = React.useCallback(() => {
    if (!open || !activeStep || typeof window === 'undefined') return

    const w = window.innerWidth
    const h = window.innerHeight
    setViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))

    const el = document.querySelector(`[data-tour="${activeStep.target}"]`)
    if (!el) {
      setRect(null)
      return
    }

    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) {
      setRect(null)
      return
    }

    const next: HighlightRect = {
      top: Math.max(4, r.top - PAD),
      left: Math.max(4, r.left - PAD),
      width: r.width + PAD * 2,
      height: r.height + PAD * 2,
    }

    setRect((prev) => {
      if (
        prev &&
        Math.abs(prev.top - next.top) < 0.5 &&
        Math.abs(prev.left - next.left) < 0.5 &&
        Math.abs(prev.width - next.width) < 0.5 &&
        Math.abs(prev.height - next.height) < 0.5
      ) {
        return prev
      }
      return next
    })
  }, [open, activeStep])

  React.useEffect(() => {
    if (!open || !activeStep) return
    onPrepareStep?.(activeStep)

    const el = document.querySelector(`[data-tour="${activeStep.target}"]`)
    if (!el) {
      // Bersihkan highlight pada frame berikutnya (bukan setState sinkron di
      // effect) agar target yang hilang tidak menyisakan kotak lama.
      const clearRaf = window.requestAnimationFrame(() => measureTarget())
      return () => window.cancelAnimationFrame(clearRaf)
    }

    // Selalu bawa target ke tengah viewport saat step berganti.
    const scrollTargetIntoView = () => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
    }

    // Scroll halus butuh beberapa frame. Ukur ulang setelahnya (dan saat
    // scroll/resize terjadi) supaya highlight & popover tetap presisi.
    const raf = window.requestAnimationFrame(() => {
      scrollTargetIntoView()
      measureTarget()
    })
    const timers = [80, 200, 380, 650, 1000].map((delay) =>
      window.setTimeout(measureTarget, delay),
    )

    const handleScrollEnd = () => measureTarget()
    window.addEventListener('resize', measureTarget)
    window.addEventListener('scroll', measureTarget, true)
    window.addEventListener('scrollend', handleScrollEnd, true)

    return () => {
      window.cancelAnimationFrame(raf)
      for (const id of timers) window.clearTimeout(id)
      window.removeEventListener('resize', measureTarget)
      window.removeEventListener('scroll', measureTarget, true)
      window.removeEventListener('scrollend', handleScrollEnd, true)
    }
  }, [open, activeStep, onPrepareStep, measureTarget])

  // Ukur tinggi kartu yang sebenarnya agar flip/clamping tidak menebak-nebak.
  React.useLayoutEffect(() => {
    if (!open) return
    const el = cardRef.current
    if (!el) return

    const measureCard = () => {
      const next = Math.min(el.getBoundingClientRect().height, window.innerHeight - VIEWPORT_MARGIN * 2)
      setCardHeight((prev) => (Math.abs(prev - next) < 0.5 ? prev : next))
    }

    measureCard()
    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(measureCard)
    observer.observe(el)
    return () => observer.disconnect()
  }, [open, activeStep, viewport.w, viewport.h])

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

  const cardWidth = Math.min(CARD_WIDTH, viewport.w - VIEWPORT_MARGIN * 2)
  const cardPos = computeCardPosition(
    rect,
    viewport.w,
    viewport.h,
    cardWidth,
    cardHeight,
  )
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
        ref={cardRef}
        style={{
          top: cardPos.top,
          left: cardPos.left,
          width: cardWidth,
        }}
        className="fixed z-[95] flex max-h-[calc(100dvh-24px)] flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface p-4 text-fg shadow-overlay"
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
  measuredCardHeight: number,
): { top: number; left: number } {
  const margin = VIEWPORT_MARGIN
  // Jangan pernah menghitung dengan tinggi melebihi area pandang; kartu punya
  // `max-h` + scroll internal agar tombol aksi tetap bisa dijangkau.
  const cardHeight = Math.min(
    measuredCardHeight || APPROX_CARD_HEIGHT,
    vh - margin * 2,
  )

  if (!rect) {
    return {
      top: clamp(Math.round((vh - cardHeight) / 2), margin, vh - cardHeight - margin),
      left: clamp(Math.round((vw - cardWidth) / 2), margin, vw - cardWidth - margin),
    }
  }

  const spaceBelow = vh - (rect.top + rect.height) - margin
  const spaceAbove = rect.top - margin

  // Default: di bawah target. Jika tidak cukup, flip ke atas target. Saat
  // keduanya sempit (layar kecil), pilih sisi dengan ruang lebih banyak lalu
  // clamping memastikan kartu tetap berada di dalam viewport.
  let top: number
  if (spaceBelow >= cardHeight + margin) {
    top = rect.top + rect.height + margin
  } else if (spaceAbove >= cardHeight + margin) {
    top = rect.top - margin - cardHeight
  } else {
    top =
      spaceBelow >= spaceAbove
        ? rect.top + rect.height + margin
        : rect.top - margin - cardHeight
  }

  // Clamping agar popover tidak keluar viewport; tombol di bawah tetap tampil.
  top = clamp(top, margin, vh - cardHeight - margin)
  const left = clamp(rect.left, margin, vw - cardWidth - margin)

  return { top, left }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), Math.max(min, max))
}
