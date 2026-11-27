'use client'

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

export function PromoScheduleFields({
  idPrefix,
  outlets,
  state,
  onChange,
}: {
  idPrefix: string
  outlets: Outlet[]
  state: PromoScheduleState
  onChange: (next: PromoScheduleState) => void
}) {
  const toggleDay = (bit: number) => {
    const nextMask = (state.activeDays & bit) !== 0 ? state.activeDays & ~bit : state.activeDays | bit
    onChange({ ...state, activeDays: nextMask === 0 ? bit : nextMask })
  }

  const toggleOutlet = (outletId: string) => {
    const exists = state.outletIds.includes(outletId)
    const nextIds = exists
      ? state.outletIds.filter((id) => id !== outletId)
      : [...state.outletIds, outletId]
    onChange({ ...state, outletIds: nextIds })
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-bg-muted/50 p-3">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-pos-sm font-medium text-fg">Target Outlet</span>
          <label className="flex cursor-pointer items-center gap-2 text-pos-xs text-fg">
            <input
              type="checkbox"
              checked={state.allOutlets}
              onChange={(e) =>
                onChange({
                  ...state,
                  allOutlets: e.target.checked,
                  outletIds: e.target.checked ? [] : state.outletIds,
                })
              }
            />
            Semua Outlet
          </label>
        </div>

        {!state.allOutlets ? (
          <div className="flex flex-wrap gap-1.5">
            {outlets.map((o) => {
              const selected = state.outletIds.includes(o.id)
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => toggleOutlet(o.id)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-pos-xs font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent-subtle text-accent'
                      : 'border-border bg-surface text-fg-muted hover:bg-bg-muted',
                  )}
                >
                  {o.name}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Mulai Berlaku" htmlFor={`${idPrefix}-start-at`} required>
          <Input
            id={`${idPrefix}-start-at`}
            type="datetime-local"
            value={state.startAt}
            onChange={(e) => onChange({ ...state, startAt: e.target.value })}
            required
          />
        </Field>
        <Field label="Berakhir (Opsional)" htmlFor={`${idPrefix}-end-at`}>
          <Input
            id={`${idPrefix}-end-at`}
            type="datetime-local"
            value={state.endAt}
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
                onClick={() => toggleDay(d.bit)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-pos-xs font-medium transition-colors',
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Jam Mulai (Opsional)" htmlFor={`${idPrefix}-start-time`}>
          <Input
            id={`${idPrefix}-start-time`}
            type="time"
            value={state.startTime}
            onChange={(e) => onChange({ ...state, startTime: e.target.value })}
          />
        </Field>
        <Field label="Jam Selesai (Opsional)" htmlFor={`${idPrefix}-end-time`}>
          <Input
            id={`${idPrefix}-end-time`}
            type="time"
            value={state.endTime}
            onChange={(e) => onChange({ ...state, endTime: e.target.value })}
          />
        </Field>
      </div>
    </div>
  )
}
