'use client'

import { Check, ChevronDown, Store } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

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
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const menuRef = React.useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = React.useState<React.CSSProperties | null>(null)

  // Menu dirender lewat portal + `position: fixed` agar tidak terpotong oleh
  // `overflow-hidden` header dan tetap berada di dalam viewport mobile.
  const updateMenuPosition = React.useCallback(() => {
    const button = buttonRef.current
    if (!button) return
    const rect = button.getBoundingClientRect()
    const width = Math.min(Math.max(rect.width, 256), window.innerWidth - 16)
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    setMenuStyle({ position: 'fixed', top: rect.bottom + 6, left, width })
  }, [])

  React.useEffect(() => {
    if (!open) return
    updateMenuPosition()
    const handleReposition = () => updateMenuPosition()
    window.addEventListener('resize', handleReposition)
    window.addEventListener('scroll', handleReposition, true)
    return () => {
      window.removeEventListener('resize', handleReposition)
      window.removeEventListener('scroll', handleReposition, true)
    }
  }, [open, updateMenuPosition])

  React.useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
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
    return <div className="h-10 w-full animate-pulse rounded-xl bg-bg-muted" aria-hidden="true" />
  }

  if (!outlets?.length) return null

  const activeOutlet = outlets.find((o) => o.id === activeOutletId)

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Pilih outlet aktif"
        onClick={() => {
          if (!open) updateMenuPosition()
          setOpen((v) => !v)
        }}
        className={cn(
          'flex h-10 w-full min-w-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-xl border bg-surface px-2.5 text-left shadow-card transition-colors',
          open
            ? 'border-brand-cobalt ring-2 ring-brand-cobalt/15'
            : 'border-border hover:border-border-strong',
        )}
      >
        <span className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-bg-muted text-brand-cobalt sm:flex">
          <Store className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-none">
          <span className="hidden font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-fg-subtle sm:block">
            Outlet aktif
          </span>
          <span className="mt-0 truncate text-pos-xs font-semibold text-fg sm:mt-0.5">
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

      {open && menuStyle && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label="Daftar outlet"
              style={menuStyle}
              className="fixed z-[60] overflow-hidden rounded-xl border border-border bg-surface p-1.5 shadow-overlay animate-in fade-in zoom-in-95 duration-120"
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
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
