"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  Megaphone,
  Coins,
  Landmark,
  LogOut,
  Truck,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { ApiResponse, Supplier } from "@/lib/types";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Katalog Produk", href: "/products", icon: Package },
  { label: "Pesanan Masuk", href: "/orders", icon: ClipboardList },
  { label: "Iklan & Promosi", href: "/ads", icon: Megaphone },
  { label: "Ad Credits", href: "/credits", icon: Coins },
  { label: "Static VA & Profil", href: "/settings/payment-va", icon: Landmark },
];

export default function SupplierDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const { data } = useQuery({
    queryKey: ["supplier-profile"],
    queryFn: () => apiClient<ApiResponse<Supplier>>("/api/supplier/profile"),
  });

  const supplier = data?.data;

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Berhasil keluar");
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex bg-bg text-fg">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 bg-surface-inverse text-white hidden md:flex flex-col border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800">
          <div className="size-8 rounded-lg bg-brand-cobalt flex items-center justify-center">
            <Truck className="size-4 text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight">Godinov Supplier</div>
            <div className="text-[10px] text-slate-400">Marketplace Portal</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-brand-cobalt text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          {supplier && (
            <div className="px-3 py-2 mb-2 rounded-xl bg-slate-900 text-xs">
              <div className="font-semibold truncate">{supplier.company_name}</div>
              <div className="text-[11px] text-slate-400 truncate">{supplier.email}</div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <LogOut className="size-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-surface border-b border-border px-4 md:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-fg md:hidden">Godinov Supplier</span>
            {supplier?.verification_status === "VERIFIED" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="size-3" />
                Terverifikasi Landlord
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-fg-muted hidden sm:inline">
              Ad Credits:{" "}
              <strong className="font-mono text-fg">
                {(supplier?.ad_credit_balance ?? 0).toLocaleString("id-ID")}
              </strong>
            </span>
          </div>
        </header>

        {/* Verification status banner */}
        {supplier?.verification_status === "PENDING_VERIFICATION" && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 md:px-6 py-2.5 flex items-center gap-2.5 text-xs text-amber-800">
            <Clock className="size-4 shrink-0" />
            <span>
              <strong>Menunggu Verifikasi Landlord:</strong> Anda sudah bisa menambahkan katalog produk dan mengatur Static Mock VA, namun produk baru tampil ke Owner setelah akun & listing disetujui Landlord.
            </span>
          </div>
        )}
        {supplier?.verification_status === "REJECTED" && (
          <div className="bg-red-50 border-b border-red-200 px-4 md:px-6 py-2.5 flex items-center gap-2.5 text-xs text-red-700">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>Verifikasi Ditolak:</strong> {supplier.rejection_reason || "Silakan perbaiki data profil Anda."}
            </span>
          </div>
        )}

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
