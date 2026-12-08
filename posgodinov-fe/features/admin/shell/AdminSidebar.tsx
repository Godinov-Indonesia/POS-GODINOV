'use client'

import {
  BookOpen,
  Boxes,
  ClipboardCheck,
  CreditCard,
  FileBarChart,
  Layers,
  LayoutDashboard,
  Minus,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  ReceiptText,
  Smartphone,
  Store,
  Tag,
  Tags,
  Trash2,
  Upload,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as React from 'react'

import { Logo } from '@/components/brand/Logo'
import { cn } from '@/lib/utils/cn'

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  tourId?: string
  badge?: string
}
type NavGroup = { title?: string; items: NavItem[] }

/**
 * Navigasi Admin — docs/06 §3.8.
 *
 * Urutan grup mengikuti urutan setup yang wajib ([04 §B.3]): outlet → staff →
 * kategori → bahan baku → produk. Menu yang endpoint-nya tidak ada tidak
 * dimunculkan sama sekali ([05 §3.5]).
 */
const NAV: NavGroup[] = [
  {
    items: [
      { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, tourId: 'nav-dashboard' },
      { href: '/admin/outlets', label: 'Outlet', icon: Store, tourId: 'nav-outlets' },
      { href: '/admin/staff', label: 'Staff', icon: Users, tourId: 'nav-staff' },
    ],
  },
  {
    title: 'Produk',
    items: [
      { href: '/admin/categories', label: 'Kategori', icon: Tags, tourId: 'nav-categories' },
      { href: '/admin/products', label: 'Produk', icon: Package, tourId: 'nav-products' },
      { href: '/admin/products/import', label: 'Impor Massal', icon: Upload, tourId: 'nav-products-import' },
    ],
  },
  {
    title: 'Promosi',
    items: [
      { href: '/admin/promos', label: 'Promo & Kupon', icon: Tag, tourId: 'nav-promos' },
      { href: '/admin/promo-packages', label: 'Paket Bundling', icon: Layers, tourId: 'nav-promo-packages' },
    ],
  },
  {
    title: 'Inventaris',
    items: [
      { href: '/admin/inventory', label: 'Bahan Baku', icon: Boxes, tourId: 'nav-inventory' },
      { href: '/admin/inventory/restock', label: 'Restock', icon: Plus, tourId: 'nav-restock' },
      { href: '/admin/inventory/waste', label: 'Waste', icon: Minus, tourId: 'nav-waste' },
      { href: '/admin/inventory/opname', label: 'Opname', icon: ClipboardCheck, tourId: 'nav-opname' },
    ],
  },
  {
    title: 'Laporan',
    items: [
      {
        href: '/admin/reports/transactions',
        label: 'Transaksi',
        icon: Receipt,
        tourId: 'nav-reports',
      },
      {
        href: '/admin/reports/shift-reconciliation',
        label: 'Rekonsiliasi Shift',
        icon: Wallet,
        tourId: 'nav-reports-shift',
      },
      {
        href: '/admin/reports/bookkeeping',
        label: 'Pembukuan',
        icon: BookOpen,
        tourId: 'nav-reports-bookkeeping',
      },
      { href: '/admin/reports/restock', label: 'Restock', icon: FileBarChart, tourId: 'nav-reports-restock' },
      { href: '/admin/reports/waste', label: 'Waste', icon: Trash2, tourId: 'nav-reports-waste' },
    ],
  },
  {
    title: 'Pengaturan & Perangkat',
    items: [
      {
        href: '/admin/settings/receipt',
        label: 'Desain Struk',
        icon: ReceiptText,
        tourId: 'nav-settings-receipt',
      },
      {
        href: '/admin/subscription',
        label: 'Langganan',
        icon: CreditCard,
        tourId: 'nav-subscription',
      },
      {
        href: '/admin/unduh-app',
        label: 'Unduh Aplikasi',
        icon: Smartphone,
        tourId: 'nav-app-download',
        badge: 'Android',
      },
    ],
  },
]

function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export interface AdminSidebarProps {
  /** Drawer overlay mobile/tablet (< 1024px) — ditutup/dibuka lewat hamburger di header. */
  isMobileOpen: boolean
  /** Rail ikon desktop (≥ 1024px) — sidebar tidak pernah hilang total, hanya menyusut. */
  isCollapsed: boolean
  onCloseMobile: () => void
  onToggleCollapse: () => void
}

export function AdminSidebar({
  isMobileOpen,
  isCollapsed,
  onCloseMobile,
  onToggleCollapse,
}: AdminSidebarProps) {
  const pathname = usePathname()

  // Tutup drawer di layar mobile/tab saat menekan Escape
  React.useEffect(() => {
    if (!isMobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isMobileOpen, onCloseMobile])

  const handleLinkClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onCloseMobile()
    }
  }

  return (
    <>
      {/* Backdrop semi-transparan untuk tampilan mobile / tablet (tab) */}
      {isMobileOpen ? (
        <div
          className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={cn(
          'absolute inset-y-0 left-0 z-40 flex h-full w-64 shrink-0 flex-col bg-surface-inverse text-fg-inverse transition-transform duration-200 ease-in-out',
          // Tampilan tab & mobile (drawer overlay)
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
          // Tampilan desktop: panel statis dalam flex flow, lebar bertransisi
          // mulus antara penuh (256px) dan rail ikon (72px) — tidak pernah
          // `hidden` total agar jejak navigasi tetap terlihat ([06 §2.1]).
          'lg:static lg:z-auto lg:translate-x-0 lg:transition-[width] lg:duration-200 lg:ease-in-out',
          isCollapsed ? 'lg:w-18' : 'lg:w-64',
        )}
      >
        {/* Header Brand di puncak Sidebar + tombol collapse kompak */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-white/10 px-4',
            isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between gap-2',
          )}
        >
          <Link
            href="/admin"
            onClick={handleLinkClick}
            className={cn('flex items-center overflow-hidden', isCollapsed && 'lg:hidden')}
            aria-label="Godinov POS Dashboard"
          >
            <Logo theme="dark" priority className="h-7 w-auto" />
          </Link>

          <button
            type="button"
            data-tour="sidebar-collapse"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
            title={isCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
            className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-white lg:flex cursor-pointer"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="size-4.5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="no-scrollbar flex-1 overflow-y-auto overflow-x-hidden px-3 py-3" aria-label="Navigasi admin">
          {NAV.map((group, groupIndex) => (
            <div
              key={group.title ?? groupIndex}
              className={cn(groupIndex > 0 && 'mt-3 border-t border-white/[0.08] pt-3')}
            >
              {group.title ? (
                <p
                  className={cn(
                    'mb-1.5 px-3 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/45 whitespace-nowrap',
                    isCollapsed && 'lg:hidden',
                  )}
                >
                  {group.title}
                </p>
              ) : null}

              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href)
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        data-tour={item.tourId}
                        onClick={handleLinkClick}
                        aria-current={active ? 'page' : undefined}
                        title={
                          isCollapsed
                            ? item.badge
                              ? `${item.label} (${item.badge})`
                              : item.label
                            : undefined
                        }
                        className={cn(
                          'group flex h-10 items-center gap-3 rounded-xl px-3 text-pos-sm whitespace-nowrap transition-colors',
                          active
                            ? isCollapsed
                              ? 'lg:justify-center bg-accent font-semibold text-white shadow-[0_8px_20px_rgba(37,99,235,0.24)] lg:px-0'
                              : 'bg-accent font-semibold text-white shadow-[0_8px_20px_rgba(37,99,235,0.24)]'
                            : cn(
                                'text-white/75 hover:bg-white/[0.06] hover:text-white',
                                isCollapsed && 'lg:justify-center lg:px-0',
                              ),
                        )}
                      >
                        <item.icon
                          className={cn(
                            'size-4.5 shrink-0',
                            active ? 'text-white' : 'text-white/55 group-hover:text-white',
                          )}
                          aria-hidden="true"
                        />
                        <span className={cn('truncate', isCollapsed && 'lg:hidden')}>{item.label}</span>
                        {item.badge ? (
                          <span
                            className={cn(
                              'ml-auto shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                              active
                                ? 'border-white/25 bg-white/15 text-white'
                                : 'border-white/10 bg-white/[0.06] text-white/55 group-hover:text-white/80',
                              isCollapsed && 'lg:hidden',
                            )}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer status sinkronisasi */}
        <div className={cn('shrink-0 px-3 pb-3 pt-1', isCollapsed && 'lg:hidden')}>
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <span className="size-2 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-white/85">Sinkronisasi aktif</p>
              <p className="truncate font-mono text-[10px] text-white/45">Semua outlet terhubung</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}
