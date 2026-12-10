"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Package, CheckCircle2, Clock, Coins, Copy, Landmark, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { ApiResponse, Supplier, SupplierProduct } from "@/lib/types";

export default function SupplierDashboardPage() {
  const { data: profileRes } = useQuery({
    queryKey: ["supplier-profile"],
    queryFn: () => apiClient<ApiResponse<Supplier>>("/api/supplier/profile"),
  });

  const { data: productsRes } = useQuery({
    queryKey: ["supplier-products", "ALL", ""],
    queryFn: () =>
      apiClient<ApiResponse<SupplierProduct[]>>("/api/supplier/products?limit=100"),
  });

  const supplier = profileRes?.data;
  const products = productsRes?.data ?? [];
  const approvedCount = products.filter((p) => p.approval_status === "APPROVED").length;
  const pendingCount = products.filter((p) => p.approval_status === "PENDING_APPROVAL").length;

  const copyVA = async () => {
    if (!supplier?.static_va_number) return;
    await navigator.clipboard.writeText(supplier.static_va_number);
    toast.success("Nomor Static VA disalin");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">
          Halo, {supplier?.company_name || "Mitra Supplier"}
        </h1>
        <p className="text-xs text-fg-muted mt-1">
          Ringkasan katalog produk, saldo Ad Credits, dan Static Mock Virtual Account Anda.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-surface border border-border p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Total Produk</span>
            <Package className="size-4 text-brand-cobalt" />
          </div>
          <div className="text-2xl font-bold font-mono text-fg mt-2">{products.length}</div>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Produk Tayang</span>
            <CheckCircle2 className="size-4 text-success" />
          </div>
          <div className="text-2xl font-bold font-mono text-fg mt-2">{approvedCount}</div>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Menunggu Review</span>
            <Clock className="size-4 text-warning" />
          </div>
          <div className="text-2xl font-bold font-mono text-fg mt-2">{pendingCount}</div>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Saldo Ad Credits</span>
            <Coins className="size-4 text-brand-teal" />
          </div>
          <div className="text-2xl font-bold font-mono text-fg mt-2">
            {(supplier?.ad_credit_balance ?? 0).toLocaleString("id-ID")}
          </div>
        </div>
      </div>

      {/* Static Mock Virtual Account Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-surface border border-border p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Landmark className="size-4 text-brand-cobalt" />
              <h2 className="text-sm font-bold text-fg">Static Mock Virtual Account Anda</h2>
            </div>
            <Link
              href="/settings/payment-va"
              className="text-xs font-semibold text-brand-cobalt hover:underline inline-flex items-center gap-1"
            >
              Ubah VA <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="rounded-xl bg-surface-inverse text-white p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Bank {supplier?.static_va_bank || "BCA"} · Static Mock VA</span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">Aktif untuk PO</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-lg font-bold tracking-wider">
                {supplier?.static_va_number || "-"}
              </span>
              <button
                type="button"
                onClick={copyVA}
                className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="size-3.5" /> Salin
              </button>
            </div>
            <div className="text-xs text-slate-300">
              a.n. {supplier?.static_va_account_name || supplier?.company_name || "-"}
            </div>
          </div>
          <p className="text-xs text-fg-muted">
            {supplier?.payment_instructions ||
              "Nomor Virtual Account statis ini ditampilkan otomatis ke Owner saat checkout Purchase Order."}
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-border p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-fg">Langkah Cepat Mulai Jualan</h2>
            <ol className="text-xs text-fg-muted space-y-2 list-decimal list-inside">
              <li>Lengkapi profil perusahaan dan periksa instruksi Static Mock VA Anda.</li>
              <li>Tambahkan produk bahan baku lengkap dengan kemasan & konversi satuan dasar.</li>
              <li>Tunggu review cepat dari Landlord agar produk tampil di halaman Purchase Order Owner.</li>
            </ol>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/products"
              className="h-9 px-4 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Package className="size-3.5" /> Kelola Katalog Produk
            </Link>
            <Link
              href="/settings/payment-va"
              className="h-9 px-4 rounded-xl bg-bg-muted hover:bg-border text-fg text-xs font-semibold inline-flex items-center gap-2"
            >
              <Landmark className="size-3.5" /> Atur Static VA
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
