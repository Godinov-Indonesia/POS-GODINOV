"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Layers,
  Globe,
  Megaphone,
  ScrollText,
  LogOut,
  Database,
  Smartphone,
  CreditCard,
  Truck,
  PackageCheck,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/Logo";

type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavGroup = {
  title?: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Workspace",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
      },
      {
        label: "Tenants",
        href: "/tenants",
        icon: Building2,
      },
      {
        label: "Plans",
        href: "/plans",
        icon: Layers,
      },
    ],
  },
  {
    title: "Marketplace",
    items: [
      {
        label: "Suppliers",
        href: "/suppliers",
        icon: Truck,
      },
      {
        label: "Supplier Products",
        href: "/supplier-products",
        icon: PackageCheck,
      },
      {
        label: "Supplier Ads",
        href: "/supplier-ads",
        icon: Megaphone,
      },
    ],
  },
  {
    title: "Platform",
    items: [
      {
        label: "POS Credentials",
        href: "/pos-credentials",
        icon: Smartphone,
      },
      {
        label: "Payment Gateway",
        href: "/payment-gateway",
        icon: CreditCard,
      },
      {
        label: "Campaigns",
        href: "/campaigns",
        icon: Megaphone,
      },
      {
        label: "CMS",
        href: "/cms",
        icon: Globe,
      },
      {
        label: "Backups",
        href: "/backups",
        icon: Database,
      },
      {
        label: "Audit Logs",
        href: "/audit-logs",
        icon: ScrollText,
      },
    ],
  },
];

export function Sidebar({
  mobileOpen = false,
  isCollapsed = false,
  onToggleCollapse,
  onClose,
}: {
  mobileOpen?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Berhasil keluar");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Gagal keluar");
    }
  };

  const isLinkActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Tutup navigasi"
          className="fixed inset-0 z-40 bg-[#0F172A]/65 backdrop-blur-sm md:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col border-r border-white/10 bg-[#0F172A] text-white shadow-2xl transition-[width,transform] duration-200 ease-out",
          "md:sticky md:top-0 md:z-30 md:translate-x-0 md:shadow-none",
          isCollapsed ? "md:w-[72px]" : "md:w-64",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4",
            isCollapsed && "md:justify-center md:px-2"
          )}
        >
          <Link
            href="/dashboard"
            className={cn(
              "flex min-w-0 items-center gap-2",
              isCollapsed && "md:hidden"
            )}
            onClick={onClose}
          >
            <Logo theme="dark" priority className="h-9 w-auto" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup sidebar"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white md:hidden"
          >
            <X className="size-4" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
            title={isCollapsed ? "Perbesar sidebar" : "Perkecil sidebar"}
            className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-white md:flex"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="size-4.5" />
            ) : (
              <PanelLeftClose className="size-4.5" />
            )}
          </button>
        </div>

        {/* Nav Menu */}
        <nav
          className={cn(
            "flex-1 space-y-5 overflow-y-auto px-3 py-4",
            isCollapsed && "md:px-2"
          )}
        >
          {NAV_GROUPS.map((group, groupIdx) => (
            <div key={group.title ?? groupIdx}>
              {group.title && (
                <p
                  className={cn(
                    "px-3 pb-2 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#64748B]",
                    isCollapsed && "md:hidden"
                  )}
                >
                  {group.title}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isLinkActive(item.href);
                  const Icon = item.icon;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        title={isCollapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex h-10 items-center gap-2.5 rounded-xl px-3 text-[12px] font-medium transition-colors",
                          isCollapsed && "md:justify-center md:px-0",
                          active
                            ? "bg-[#2563EB] font-semibold text-white shadow-[0_8px_20px_rgba(37,99,235,0.24)]"
                            : "text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white"
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-4 shrink-0",
                            active
                              ? "text-white"
                              : "text-[#94A3B8] group-hover:text-white"
                          )}
                        />
                        <span
                          className={cn(
                            "truncate",
                            isCollapsed && "md:hidden"
                          )}
                        >
                          {item.label}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer Profile & Logout */}
        <div className="shrink-0 border-t border-white/10 p-3">
          <div
            className={cn(
              "mb-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5",
              isCollapsed && "md:hidden"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-white">
                Superadmin
              </span>
              <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-blue-200">
                Landlord
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="size-1.5 shrink-0 rounded-full bg-[#10B981]" />
              <span className="truncate text-[10px] text-white/45">
                Godinov Central Console
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
