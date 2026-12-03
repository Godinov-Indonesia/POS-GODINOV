'use client'

import { AlertTriangle, Calendar, Check, Clock, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { FilterButton } from '@/components/ui/filter-button'
import { Input } from '@/components/ui/input'
import { REPORT_MAX_RANGE_DAYS, REPORT_PRESETS } from '@/lib/constants/limits'
import {
  formatDateId,
  formatDateRangeId,
  lastNDays,
  monthToDate,
  rangeLengthDays,
  todayKey,
  type DateRange,
} from '@/lib/time'
import { cn } from '@/lib/utils/cn'

export type DateRangeFilterProps = {
  value: DateRange
  onChange: (range: DateRange) => void
  /** Batas maksimal hari sesuai paket. `null` atau `<= 0` berarti tanpa batas (Pro/Enterprise). */
  maxDays?: number | null
  align?: 'left' | 'right'
  className?: string
  /**
   * Jika true, preset buttons juga ditampilkan langsung berdampingan
   * dengan tombol filter pada layar lebar.
   */
  inlinePresets?: boolean
}

/**
 * Filter rentang tanggal reusable dengan popover modern — docs/05 §1.8.3.
 *
 * Mengikuti batas paket langganan: Free (30 hari), Pro/Enterprise (tanpa batas).
 */
export function DateRangeFilter({
  value,
  onChange,
  maxDays = REPORT_MAX_RANGE_DAYS,
  align = 'right',
  className,
  inlinePresets = false,
}: DateRangeFilterProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)

  // Draft state untuk custom input di dalam popover
  const [draftStart, setDraftStart] = React.useState(value.start)
  const [draftEnd, setDraftEnd] = React.useState(value.end)

  const togglePopover = () => {
    setIsOpen((prev) => {
      const next = !prev
      if (next) {
        setDraftStart(value.start)
        setDraftEnd(value.end)
      }
      return next
    })
  }

  const isUnlimited = maxDays === null || maxDays <= 0
  const effectiveMaxDays = isUnlimited ? null : maxDays
  const minAllowedDate =
    !isUnlimited && effectiveMaxDays !== null ? lastNDays(effectiveMaxDays).start : undefined

  const visiblePresets = React.useMemo(
    () =>
      REPORT_PRESETS.filter(
        (preset) => !preset.proOnly || isUnlimited || (effectiveMaxDays !== null && effectiveMaxDays >= 90),
      ),
    [isUnlimited, effectiveMaxDays],
  )

  // Hitung durasi saat ini & draft
  const currentDays = rangeLengthDays(value)
  const draftDays = rangeLengthDays({ start: draftStart, end: draftEnd })
  const isDraftInvalid = draftDays < 1
  const isDraftOverLimit = effectiveMaxDays !== null && draftDays > effectiveMaxDays
  const isCurrentOverLimit = effectiveMaxDays !== null && currentDays > effectiveMaxDays

  // Identifikasi preset aktif
  const activePreset = React.useMemo(() => {
    const today = todayKey()
    if (value.start === today && value.end === today) return 'Hari Ini'

    const sevenDays = lastNDays(7)
    if (value.start === sevenDays.start && value.end === sevenDays.end) return '7 Hari'

    const thirtyDays = lastNDays(30)
    if (value.start === thirtyDays.start && value.end === thirtyDays.end) return '30 Hari'

    const mtd = monthToDate()
    if (value.start === mtd.start && value.end === mtd.end) return 'Bulan Ini'

    if (isUnlimited || (effectiveMaxDays !== null && effectiveMaxDays >= 90)) {
      const ninetyDays = lastNDays(90)
      if (value.start === ninetyDays.start && value.end === ninetyDays.end) return '90 Hari'
    }

    return 'Kustom'
  }, [value.start, value.end, isUnlimited, effectiveMaxDays])

  // Tutup saat klik di luar
  React.useEffect(() => {
    if (!isOpen) return

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handleApplyCustom = () => {
    if (isDraftInvalid || isDraftOverLimit) return
    onChange({ start: draftStart, end: draftEnd })
    setIsOpen(false)
  }

  const handleSelectPreset = (days: number | null) => {
    let next = days === null ? monthToDate() : lastNDays(days)
    if (
      days === null &&
      !isUnlimited &&
      effectiveMaxDays !== null &&
      rangeLengthDays(next) > effectiveMaxDays
    ) {
      next = { start: lastNDays(effectiveMaxDays).start, end: next.end }
    }
    setDraftStart(next.start)
    setDraftEnd(next.end)
    onChange(next)
    setIsOpen(false)
  }

  const formattedRange = formatDateRangeId(value)
  const displayLabel = `${activePreset}${activePreset !== 'Kustom' ? ` (${formattedRange})` : `: ${formattedRange}`}`

  return (
    <div ref={containerRef} className={cn('relative inline-flex flex-wrap items-center gap-2', className)}>
      {/* Preset cepat inline (jika diaktifkan) */}
      {inlinePresets && (
        <div className="hidden sm:inline-flex h-9 shrink-0 flex-nowrap items-center gap-0.5 rounded-xl border border-border bg-bg-muted p-1">
          {visiblePresets.map((preset) => {
            const isActive = activePreset === preset.label
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleSelectPreset(preset.days)}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-pos-xs font-semibold transition-colors cursor-pointer',
                  isActive
                    ? 'bg-surface text-brand-cobalt shadow-xs'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      )}

      {/* Tombol Filter Utama */}
      <FilterButton
        active={activePreset !== 'Kustom' || currentDays > 0}
        icon={Calendar}
        label={displayLabel}
        badge={`${currentDays} hr`}
        hasDropdown
        isOpen={isOpen}
        onClick={togglePopover}
        aria-label="Pilih rentang tanggal filter"
        title="Buka filter rentang tanggal"
        className={cn(
          'h-9 shrink-0 whitespace-nowrap rounded-xl',
          isCurrentOverLimit &&
            'border-warning text-warning-text bg-warning-subtle hover:border-warning',
        )}
      />

      {/* Popover Menu Floating */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Filter Rentang Tanggal"
          className={cn(
            'absolute top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] sm:w-96 rounded-xl border border-border-strong bg-surface p-4 text-fg shadow-overlay animate-in fade-in zoom-in-95 duration-150',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {/* Header Popover */}
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-accent" aria-hidden="true" />
              <div>
                <h3 className="text-pos-sm font-semibold text-fg">Filter Rentang Tanggal</h3>
                <p className="text-[11px] text-fg-muted">
                  {isUnlimited
                    ? 'Riwayat penuh aktif (Pro / Enterprise)'
                    : `Maks. ${effectiveMaxDays} hari per kueri (Gratis)`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-fg-subtle hover:bg-bg-muted hover:text-fg transition-colors"
              aria-label="Tutup popover"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Preset Buttons */}
          <div className="py-3">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle mb-2 block">
              Pilihan Cepat
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {visiblePresets.map((preset) => {
                const isActive = activePreset === preset.label
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleSelectPreset(preset.days)}
                    className={cn(
                      'flex flex-col items-center justify-center rounded-lg border py-2 px-1 text-center transition-all cursor-pointer',
                      isActive
                        ? 'border-accent bg-accent-subtle text-accent font-semibold shadow-xs'
                        : 'border-border bg-surface text-fg hover:border-border-strong hover:bg-bg-muted',
                    )}
                  >
                    <span className="text-pos-xs">{preset.label}</span>
                    <span className="text-[10px] text-fg-subtle">
                      {preset.days ? `${preset.days} hari` : 'Bulan berjalan'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Form Kustom Tanggal */}
          <div className="space-y-3 pt-2 border-t border-border">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle block">
              Kustom Rentang Tanggal
            </label>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-pos-xs text-fg-muted">Dari:</span>
                <Input
                  type="date"
                  value={draftStart}
                  min={minAllowedDate}
                  max={draftEnd}
                  onChange={(e) => setDraftStart(e.target.value)}
                  className="h-9 text-pos-xs px-2"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-pos-xs text-fg-muted">Sampai:</span>
                <Input
                  type="date"
                  value={draftEnd}
                  min={
                    minAllowedDate && draftStart && draftStart < minAllowedDate
                      ? minAllowedDate
                      : draftStart
                  }
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="h-9 text-pos-xs px-2"
                />
              </div>
            </div>

            {/* Status & Validasi */}
            {isDraftInvalid ? (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-pos-xs text-danger rounded-md bg-danger-subtle p-2"
              >
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                Tanggal akhir mendahului tanggal mulai.
              </p>
            ) : isDraftOverLimit ? (
              <div
                role="alert"
                className="flex flex-col gap-1 text-pos-xs text-warning-text rounded-md bg-warning-subtle p-2"
              >
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                  Rentang {draftDays} hari melebihi batas {effectiveMaxDays} hari paket Anda.
                </span>
                <Link
                  href="/admin/subscription"
                  className="font-semibold underline hover:opacity-80 pl-5"
                >
                  Upgrade ke Pro untuk riwayat tanpa batas
                </Link>
              </div>
            ) : (
              <p className="flex items-center gap-1.5 text-pos-xs text-fg-muted p-1">
                <Check className="size-3.5 text-success" aria-hidden="true" />
                Rentang terpilih: <strong className="text-fg">{draftDays} hari</strong> (
                {formatDateId(draftStart)} – {formatDateId(draftEnd)})
              </p>
            )}

            {/* Aksi Terapkan */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsOpen(false)}
                className="h-8 text-pos-xs"
              >
                Batal
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={isDraftInvalid || isDraftOverLimit}
                onClick={handleApplyCustom}
                className="h-8 text-pos-xs"
              >
                Terapkan Filter
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
