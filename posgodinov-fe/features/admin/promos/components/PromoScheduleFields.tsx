'use client'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DAY_OPTIONS } from '@/features/admin/promos/lib/promo-helpers'
import type { Outlet } from '@/lib/types/api'
import { cn } from '@/lib/utils/cn'

export type PromoScheduleState = {
  allOutlets: boolean
  outletIds: string[]
  startAt: string
  endAt: string
  activeDays: number
  startTime: string
  endTime: string
}

export type PromoScheduleErrors = {
  outlets?: string
  startAt?: string
  endAt?: string
  time?: string
}

export function PromoScheduleFields({
  idPrefix,
  outlets,
  state,
  onChange,
  errors,
  disabled = false,
}: {
  idPrefix: string
  outlets: Outlet[]
  state: PromoScheduleState
  onChange: (next: PromoScheduleState) => void
  errors?: PromoScheduleErrors
  disabled?: boolean
}) {
  const toggleDay = (bit: number) => {
    if (disabled) return
    const nextMask = (state.activeDays & bit) !== 0 ? state.activeDays & ~bit : state.activeDays | bit
    onChange({ ...state, activeDays: nextMask === 0 ? bit : nextMask })
  }

  const toggleOutlet = (outletId: string) => {
    if (disabled) return
    const exists = state.outletIds.includes(outletId)
    const nextIds = exists
      ? state.outletIds.filter((id) => id !== outletId)
      : [...state.outletIds, outletId]
    onChange({ ...state, outletIds: nextIds })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-pos-sm font-medium text-fg">Target Outlet</span>
          <label className="flex cursor-pointer items-center gap-2 text-pos-xs font-medium text-fg">
            <input
              type="checkbox"
              checked={state.allOutlets}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...state,
                  allOutlets: e.target.checked,
                  outletIds: e.target.checked ? [] : state.outletIds,
                })
              }
            />
            Semua Outlet {outlets.length > 0 ? `(${outlets.length})` : ''}
          </label>
        </div>

        {!state.allOutlets ? (
          <div className="flex flex-wrap gap-1.5">
            {outlets.length === 0 ? (
              <p className="text-pos-xs text-fg-muted">Memuat daftar outlet…</p>
            ) : (
              outlets.map((o) => {
                const selected = state.outletIds.includes(o.id)
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleOutlet(o.id)}
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-pos-xs font-medium transition-colors',
                      'disabled:cursor-not-allowed disabled:opacity-50',
                      selected
                        ? 'border-accent bg-accent-subtle text-accent'
                        : 'border-border bg-surface text-fg-muted hover:bg-bg-muted',
                    )}
                  >
                    {o.name}
                  </button>
                )
              })
            )}
          </div>
        ) : (
          <p className="text-pos-xs text-fg-muted">
            Berlaku otomatis di semua outlet aktif bisnis Anda, termasuk outlet baru.
          </p>
        )}

        {errors?.outlets ? (
          <p role="alert" className="flex items-start gap-1 text-pos-xs text-danger">
            <span aria-hidden="true">⚠</span>
            <span>{errors.outlets}</span>
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Mulai Berlaku"
          htmlFor={`${idPrefix}-start-at`}
          required
          error={errors?.startAt}
        >
          <Input
            id={`${idPrefix}-start-at`}
            type="datetime-local"
            value={state.startAt}
            disabled={disabled}
            invalid={Boolean(errors?.startAt)}
            onChange={(e) => onChange({ ...state, startAt: e.target.value })}
            required
          />
        </Field>
        <Field
          label="Berakhir (Opsional)"
          htmlFor={`${idPrefix}-end-at`}
          hint="Kosongkan jika berlaku tanpa batas tanggal."
          error={errors?.endAt}
        >
          <Input
            id={`${idPrefix}-end-at`}
            type="datetime-local"
            value={state.endAt}
            disabled={disabled}
            invalid={Boolean(errors?.endAt)}
            onChange={(e) => onChange({ ...state, endAt: e.target.value })}
          />
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-pos-sm font-medium text-fg">Hari Aktif</span>
        <div className="flex flex-wrap gap-1.5">
          {DAY_OPTIONS.map((d) => {
            const active = (state.activeDays & d.bit) !== 0
            return (
              <button
                key={d.bit}
                type="button"
                disabled={disabled}
                onClick={() => toggleDay(d.bit)}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-pos-xs font-medium transition-colors',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  active
                    ? 'border-accent bg-accent text-fg-inverse'
                    : 'border-border bg-surface text-fg-muted hover:bg-bg-muted',
                )}
              >
                {d.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label="Jam Mulai (Opsional)"
            htmlFor={`${idPrefix}-start-time`}
            error={errors?.time && !state.startTime ? errors.time : undefined}
          >
            <Input
              id={`${idPrefix}-start-time`}
              type="time"
              value={state.startTime}
              disabled={disabled}
              invalid={Boolean(errors?.time)}
              onChange={(e) => onChange({ ...state, startTime: e.target.value })}
            />
          </Field>
          <Field
            label="Jam Selesai (Opsional)"
            htmlFor={`${idPrefix}-end-time`}
            labelAction={
              (state.startTime || state.endTime) && !disabled ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-auto px-1.5 py-0.5 text-pos-xs"
                  onClick={() => onChange({ ...state, startTime: '', endTime: '' })}
                >
                  Reset jam
                </Button>
              ) : null
            }
            error={errors?.time && state.startTime ? errors.time : undefined}
          >
            <Input
              id={`${idPrefix}-end-time`}
              type="time"
              value={state.endTime}
              disabled={disabled}
              invalid={Boolean(errors?.time)}
              onChange={(e) => onChange({ ...state, endTime: e.target.value })}
            />
          </Field>
        </div>
        <p className="text-pos-xs text-fg-muted">
          Isi jam mulai dan jam selesai secara berpasangan (mendukung jam lintas tengah malam, mis. 22:00 - 02:00).
        </p>
      </div>
    </div>
  )
}
