'use client'

import { Check, ChevronDown, Store } from 'lucide-react'
import * as React from 'react'

import { useActiveOutletId, useOutletSwitcher, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { cn } from '@/lib/utils/cn'

/**
 * Outlet Switcher global — docs/04 §B.2, docs/06 §3.8.
 *
 * Custom dropdown menu bersih agar tampilan konsisten lintas OS tanpa
 * menu `<select>` bawaan browser yang kaku.
 */
export function OutletSwitcher() {
  const { data: outlets, isPending } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const switchOutlet = useOutletSwitcher()
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  if (isPending) {
    return <div className="h-10 w-56 animate-pulse rounded-xl bg-bg-muted" aria-hidden="true" />
  }

  if (!outlets?.length) return null

  const activeOutlet = outlets.find((o) => o.id === activeOutletId)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Pilih outlet aktif"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-10 min-w-[220px] max-w-[280px] cursor-pointer items-center gap-2.5 rounded-xl border bg-surface px-2.5 text-left shadow-card transition-colors',
          open
            ? 'border-brand-cobalt ring-2 ring-brand-cobalt/15'
            : 'border-border hover:border-border-strong',
        )}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-bg-muted text-brand-cobalt">
          <Store className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-none">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
            Outlet aktif
          </span>
          <span className="mt-0.5 truncate text-pos-xs font-semibold text-fg">
            {activeOutlet?.name ?? 'Pilih outlet…'}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'size-3.5 shrink-0 text-fg-subtle transition-transform duration-150',
            open && 'rotate-180 text-brand-cobalt',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Daftar outlet"
          className="absolute left-0 top-full z-50 mt-1.5 min-w-full w-64 overflow-hidden rounded-xl border border-border bg-surface p-1.5 shadow-overlay animate-in fade-in zoom-in-95 duration-120"
        >
          {outlets.map((outlet) => {
            const selected = outlet.id === activeOutletId
            return (
              <button
                key={outlet.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  if (!selected) switchOutlet(outlet.id)
                  setOpen(false)
                }}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-pos-xs transition-colors',
                  selected
                    ? 'bg-accent-subtle font-semibold text-brand-cobalt'
                    : 'font-medium text-fg hover:bg-bg-muted',
                )}
              >
                <span className="truncate">{outlet.name}</span>
                {selected ? (
                  <Check className="size-3.5 shrink-0 text-brand-cobalt" aria-hidden="true" />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
