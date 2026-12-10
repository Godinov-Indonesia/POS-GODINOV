"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Megaphone,
  Plus,
  Upload,
  Pause,
  Play,
  Eye,
  MousePointerClick,
  Coins,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, uploadImageDirect } from "@/lib/api/client";
import {
  ApiResponse,
  SupplierAd,
  SupplierAdApprovalStatus,
  SupplierAdPlacement,
  SupplierProduct,
} from "@/lib/types";

const PLACEMENT_META: Record<SupplierAdPlacement, { label: string; desc: string }> = {
  PO_HERO_CAROUSEL: {
    label: "PO Hero Carousel (Semua Owner)",
    desc: "Banner besar di halaman Purchase Order Owner — tampil untuk semua tier (FREE & PRO/Enterprise).",
  },
  DASHBOARD_CAROUSEL: {
    label: "Dashboard Carousel (Tier FREE)",
    desc: "Banner atas di dashboard Owner tier FREE berbasis saldo Ad Credits.",
  },
  DASHBOARD_POPUP: {
    label: "Dashboard Popup (Tier FREE)",
    desc: "Popup modal di dashboard Owner tier FREE berbasis saldo Ad Credits.",
  },
};

const STATUS_BADGE: Record<SupplierAdApprovalStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  PENDING_APPROVAL: { label: "Menunggu Review", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  APPROVED: { label: "Disetujui", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REJECTED: { label: "Ditolak", cls: "bg-red-50 text-red-700 border-red-200" },
  PAUSED: { label: "Dijeda", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  TAKEDOWN: { label: "Takedown", cls: "bg-red-50 text-red-700 border-red-200" },
};

function defaultDateRange() {
  const now = new Date();
  const end = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const toLocal = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return { start: toLocal(now), end: toLocal(end) };
}

export default function SupplierAdsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dates = defaultDateRange();
  const [form, setForm] = useState({
    supplier_product_id: "",
    title: "",
    subtitle: "",
    image_url: "",
    cta_label: "Pesan Sekarang",
    placement: "PO_HERO_CAROUSEL" as SupplierAdPlacement,
    daily_budget_credits: "100",
    total_budget_credits: "1000",
    starts_at: dates.start,
    ends_at: dates.end,
  });

  const { data: adsRes, isLoading } = useQuery({
    queryKey: ["supplier-ads"],
    queryFn: () => apiClient<ApiResponse<SupplierAd[]>>("/api/supplier/ads?limit=50"),
  });

  const { data: prodRes } = useQuery({
    queryKey: ["supplier-products-approved"],
    queryFn: () =>
      apiClient<ApiResponse<SupplierProduct[]>>(
        "/api/supplier/products?status=APPROVED&limit=100"
      ),
  });

  const ads = adsRes?.data ?? [];
  const approvedProducts = prodRes?.data ?? [];

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient("/api/supplier/ads", {
        method: "POST",
        body: JSON.stringify({
          supplier_product_id: form.supplier_product_id,
          title: form.title.trim(),
          subtitle: form.subtitle.trim(),
          image_url: form.image_url.trim(),
          cta_label: form.cta_label.trim() || "Pesan Sekarang",
          placement: form.placement,
          daily_budget_credits: form.daily_budget_credits ? Number(form.daily_budget_credits) : null,
          total_budget_credits: form.total_budget_credits ? Number(form.total_budget_credits) : null,
          starts_at: new Date(form.starts_at).toISOString(),
          ends_at: new Date(form.ends_at).toISOString(),
        }),
      }),
    onSuccess: () => {
      toast.success("Iklan diajukan & menunggu approval Landlord");
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["supplier-ads"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pauseMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiClient(`/api/supplier/ads/${id}/pause`, {
        method: "POST",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => {
      toast.success("Status iklan diperbarui");
      queryClient.invalidateQueries({ queryKey: ["supplier-ads"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageDirect(file, "ads");
      setForm((p) => ({ ...p, image_url: url }));
      toast.success("Banner iklan diunggah");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-fg">Iklan & Promosi Produk</h1>
          <p className="text-xs text-fg-muted mt-1">
            Iklankan produk yang sudah disetujui ke Carousel PO (semua Owner) dan Dashboard Banner/Popup (Owner FREE) berbasis Ad Credits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="h-10 px-4 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="size-4" /> Buat Campaign Iklan
        </button>
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center text-xs text-fg-muted">
          Memuat daftar iklan...
        </div>
      ) : ads.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-10 text-center space-y-2">
          <Megaphone className="size-8 text-fg-muted mx-auto" />
          <p className="text-sm font-semibold text-fg">Belum ada campaign iklan</p>
          <p className="text-xs text-fg-muted">
            Buat iklan untuk mendorong produk unggulan Anda tampil di halaman PO & Dashboard Owner.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => {
            const badge = STATUS_BADGE[ad.approval_status];
            return (
              <div
                key={ad.id}
                className="rounded-2xl bg-surface border border-border overflow-hidden flex flex-col"
              >
                <div className="h-36 bg-slate-900 relative overflow-hidden">
                  {ad.image_url && (
                    <img src={ad.image_url} alt={ad.title} className="w-full h-full object-cover" />
                  )}
                  <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="rounded-full bg-black/70 text-white px-2.5 py-0.5 text-[10px] font-semibold">
                      {ad.placement}
                    </span>
                  </div>
                </div>
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between text-xs">
                  <div>
                    <div className="font-bold text-sm text-fg">{ad.title}</div>
                    {ad.subtitle && <p className="text-fg-muted mt-0.5">{ad.subtitle}</p>}
                    <div className="text-[11px] text-fg-muted mt-1.5">
                      Produk: <strong className="text-fg">{ad.product_name || "-"}</strong> · Tarif{" "}
                      {ad.cost_per_impression} cr/imp, {ad.cost_per_click} cr/klik
                    </div>
                    {ad.rejection_reason && (
                      <div className="mt-2 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] text-red-700">
                        Alasan: {ad.rejection_reason}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-bg p-2">
                        <div className="text-[10px] text-fg-muted flex items-center justify-center gap-1">
                          <Eye className="size-3" /> Impresi
                        </div>
                        <div className="font-mono font-bold text-fg mt-0.5">
                          {ad.impression_count}
                        </div>
                      </div>
                      <div className="rounded-lg bg-bg p-2">
                        <div className="text-[10px] text-fg-muted flex items-center justify-center gap-1">
                          <MousePointerClick className="size-3" /> Klik
                        </div>
                        <div className="font-mono font-bold text-fg mt-0.5">{ad.click_count}</div>
                      </div>
                      <div className="rounded-lg bg-bg p-2">
                        <div className="text-[10px] text-fg-muted flex items-center justify-center gap-1">
                          <Coins className="size-3" /> Terpakai
                        </div>
                        <div className="font-mono font-bold text-fg mt-0.5">
                          {ad.spent_credits}
                          {ad.total_budget_credits ? `/${ad.total_budget_credits}` : ""}
                        </div>
                      </div>
                    </div>

                    {ad.approval_status === "APPROVED" && (
                      <button
                        type="button"
                        onClick={() => pauseMutation.mutate({ id: ad.id, is_active: !ad.is_active })}
                        className="w-full h-8 rounded-xl border border-border hover:bg-bg-muted text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {ad.is_active ? (
                          <>
                            <Pause className="size-3.5" /> Jeda Iklan
                          </>
                        ) : (
                          <>
                            <Play className="size-3.5" /> Aktifkan Kembali
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-fg">Buat Campaign Iklan Baru</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {approvedProducts.length === 0 ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-amber-800">
                Belum ada produk berstatus <strong>Tayang (APPROVED)</strong>. Hanya produk yang sudah disetujui Landlord yang dapat diiklankan.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-fg block mb-1">Produk yang Diiklankan *</label>
                  <select
                    value={form.supplier_product_id}
                    onChange={(e) => setForm({ ...form, supplier_product_id: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  >
                    <option value="">-- Pilih produk disetujui --</option>
                    {approvedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unit_label} · Rp {p.price.toLocaleString("id-ID")})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-fg block mb-1">Placement Iklan *</label>
                  <select
                    value={form.placement}
                    onChange={(e) =>
                      setForm({ ...form, placement: e.target.value as SupplierAdPlacement })
                    }
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  >
                    {(Object.keys(PLACEMENT_META) as SupplierAdPlacement[]).map((k) => (
                      <option key={k} value={k}>
                        {PLACEMENT_META[k].label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-fg-muted mt-1">
                    {PLACEMENT_META[form.placement].desc}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-fg block mb-1">Judul Iklan *</label>
                  <input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Contoh: Diskon Susu UHT Grosir Khusus Mitra Godinov!"
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold text-fg block mb-1">Subjudul</label>
                  <input
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    placeholder="Pengiriman cepat same-day, stok selalu segar"
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="font-semibold text-fg block">Gambar Banner Iklan *</label>
                  <div className="flex gap-2">
                    <input
                      value={form.image_url}
                      onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                      placeholder="https://..."
                      className="flex-1 h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                    />
                    <label className="h-10 px-3.5 rounded-xl border border-border bg-surface hover:bg-bg-muted font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="size-3.5" /> {uploading ? "Upload..." : "Upload"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading}
                        onChange={handleUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-fg block mb-1">Batas Harian (Credits)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.daily_budget_credits}
                    onChange={(e) => setForm({ ...form, daily_budget_credits: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-fg block mb-1">Total Budget (Credits)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.total_budget_credits}
                    onChange={(e) => setForm({ ...form, total_budget_credits: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-fg block mb-1">Mulai Tayang *</label>
                  <input
                    type="datetime-local"
                    value={form.starts_at}
                    onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-fg block mb-1">Selesai Tayang *</label>
                  <input
                    type="datetime-local"
                    value={form.ends_at}
                    onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-border font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  approvedProducts.length === 0 ||
                  !form.supplier_product_id ||
                  !form.title.trim() ||
                  !form.image_url.trim() ||
                  createMutation.isPending
                }
                onClick={() => createMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-cobalt text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                {createMutation.isPending ? "Mengajukan..." : "Ajukan ke Landlord"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
