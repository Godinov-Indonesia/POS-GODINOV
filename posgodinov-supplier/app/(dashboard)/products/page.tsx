"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Search,
  X,
  Image as ImageIcon,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, uploadImageDirect } from "@/lib/api/client";
import {
  ApiResponse,
  SupplierProduct,
  SupplierProductApprovalStatus,
} from "@/lib/types";

const STATUS_BADGE: Record<SupplierProductApprovalStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  PENDING_APPROVAL: { label: "Menunggu Review", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  APPROVED: { label: "Tayang", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REJECTED: { label: "Ditolak", cls: "bg-red-50 text-red-700 border-red-200" },
  TAKEDOWN: { label: "Takedown", cls: "bg-slate-100 text-slate-600 border-slate-300" },
};

const BASE_UNITS = ["gram", "ml", "pcs", "lembar", "kg", "liter"];

const DEFAULT_FORM = {
  sku: "",
  name: "",
  category: "",
  description: "",
  image_url: "",
  unit_label: "",
  suggested_base_unit: "gram",
  suggested_base_qty: "1000",
  price: "",
  min_order_qty: "1",
  stock_qty: "10",
  is_active: true,
};

const formatIDR = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

export default function SupplierProductsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierProduct | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [uploading, setUploading] = useState(false);

  const params = new URLSearchParams();
  if (statusFilter !== "ALL") params.set("status", statusFilter);
  if (search.trim()) params.set("search", search.trim());

  const { data, isLoading } = useQuery({
    queryKey: ["supplier-products", statusFilter, search],
    queryFn: () =>
      apiClient<ApiResponse<SupplierProduct[]>>(
        `/api/supplier/products?${params.toString()}`
      ),
  });

  const products = data?.data ?? [];

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        image_url: form.image_url.trim(),
        unit_label: form.unit_label.trim(),
        suggested_base_unit: form.suggested_base_unit.trim(),
        suggested_base_qty: Number(form.suggested_base_qty),
        price: Number(form.price),
        min_order_qty: Number(form.min_order_qty),
        stock_qty: Number(form.stock_qty),
        is_active: form.is_active,
        resubmit: editing?.approval_status === "REJECTED",
      };
      if (editing) {
        return apiClient(`/api/supplier/products/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      return apiClient("/api/supplier/products", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast.success(
        editing
          ? "Produk berhasil diperbarui"
          : "Produk ditambahkan & masuk antrean review Landlord"
      );
      setModalOpen(false);
      setEditing(null);
      setForm(DEFAULT_FORM);
      queryClient.invalidateQueries({ queryKey: ["supplier-products"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/supplier/products/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Produk dihapus");
      queryClient.invalidateQueries({ queryKey: ["supplier-products"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: SupplierProduct) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      description: p.description,
      image_url: p.image_url,
      unit_label: p.unit_label,
      suggested_base_unit: p.suggested_base_unit,
      suggested_base_qty: String(p.suggested_base_qty),
      price: String(p.price),
      min_order_qty: String(p.min_order_qty),
      stock_qty: String(p.stock_qty),
      is_active: p.is_active,
    });
    setModalOpen(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageDirect(file, "products");
      setForm((prev) => ({ ...prev, image_url: url }));
      toast.success("Foto produk berhasil diunggah");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const priceNum = Number(form.price) || 0;
  const baseQtyNum = Number(form.suggested_base_qty) || 0;
  const estPerBaseUnit = priceNum > 0 && baseQtyNum > 0 ? priceNum / baseQtyNum : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-fg">Katalog Produk</h1>
          <p className="text-xs text-fg-muted mt-1">
            Setiap produk baru atau perubahan nama/satuan akan direview Landlord sebelum tayang ke Owner.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-10 px-4 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="size-4" /> Tambah Produk
        </button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { v: "ALL", l: "Semua" },
            { v: "PENDING_APPROVAL", l: "Menunggu Review" },
            { v: "APPROVED", l: "Tayang" },
            { v: "REJECTED", l: "Ditolak" },
          ].map((t) => (
            <button
              key={t.v}
              type="button"
              onClick={() => setStatusFilter(t.v)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                statusFilter === t.v
                  ? "bg-brand-cobalt text-white"
                  : "bg-surface text-fg-muted border border-border hover:bg-bg-muted"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="size-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, SKU, kategori..."
            className="w-full h-9 rounded-xl border border-border bg-surface pl-9 pr-3 text-xs focus:outline-none focus:border-brand-cobalt"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center text-xs text-fg-muted">
          Memuat katalog produk...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-fg">Belum ada produk</p>
          <p className="text-xs text-fg-muted">
            Tambahkan listing barang pertama Anda agar dapat dipesan oleh Owner POS Godinov.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-surface border border-border overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-bg text-[11px] font-semibold text-fg-muted uppercase">
                <th className="py-3 px-4">Produk</th>
                <th className="py-3 px-4">Kemasan & Konversi</th>
                <th className="py-3 px-4">Harga / MOQ</th>
                <th className="py-3 px-4">Stok</th>
                <th className="py-3 px-4">Review Landlord</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {products.map((p) => {
                const badge = STATUS_BADGE[p.approval_status];
                return (
                  <tr key={p.id} className="hover:bg-bg/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="size-10 rounded-lg object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="size-10 rounded-lg bg-bg-muted border border-border flex items-center justify-center shrink-0">
                            <ImageIcon className="size-4 text-fg-muted" />
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-fg">{p.name}</div>
                          <div className="text-[11px] text-fg-muted">
                            {p.category || "Umum"} {p.sku ? `· ${p.sku}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-fg">{p.unit_label}</div>
                      <div className="text-[11px] text-fg-muted font-mono">
                        = {p.suggested_base_qty.toLocaleString("id-ID")} {p.suggested_base_unit}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-fg">{formatIDR(p.price)}</div>
                      <div className="text-[11px] text-fg-muted">Min. {p.min_order_qty} unit</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-semibold text-fg">{p.stock_qty}</span>
                      <div className="text-[11px] text-fg-muted">
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      {p.rejection_reason && (
                        <div className="text-[11px] text-danger mt-1 max-w-[200px] flex items-start gap-1">
                          <AlertCircle className="size-3 shrink-0 mt-0.5" />
                          <span>{p.rejection_reason}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="h-8 px-2.5 rounded-lg border border-border hover:bg-bg-muted text-fg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="size-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Hapus produk "${p.name}"?`)) {
                              deleteMutation.mutate(p.id);
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg border border-red-200 text-danger hover:bg-red-50 inline-flex items-center cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tambah / Edit Produk */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-fg">
                {editing ? "Edit Produk Supplier" : "Tambah Produk Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {editing && editing.approval_status === "APPROVED" && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                Ubah <strong>harga / stok / status aktif</strong> langsung berlaku. Ubah{" "}
                <strong>nama, foto, kategori, kemasan, atau konversi satuan</strong> akan masuk antrean review Landlord lagi.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-fg block mb-1">Nama Produk *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Susu UHT Full Cream 12x1L"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">SKU</label>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="UHT-FC-12L"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Kategori</label>
                <input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="Dairy / Kopi / Tepung / Kemasan"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>

              <div>
                <label className="font-semibold text-fg block mb-1">Satuan Kemasan Jual *</label>
                <input
                  required
                  value={form.unit_label}
                  onChange={(e) => setForm({ ...form, unit_label: e.target.value })}
                  placeholder="Karton (12x1L) / Karung 25kg"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-fg block mb-1">Isi Base Qty *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={form.suggested_base_qty}
                    onChange={(e) => setForm({ ...form, suggested_base_qty: e.target.value })}
                    placeholder="12000"
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                  />
                </div>
                <div>
                  <label className="font-semibold text-fg block mb-1">Base Unit *</label>
                  <select
                    value={form.suggested_base_unit}
                    onChange={(e) => setForm({ ...form, suggested_base_unit: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-2 text-sm focus:outline-none focus:border-brand-cobalt"
                  >
                    {BASE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-fg block mb-1">Harga per Kemasan (IDR) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="210000"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-fg block mb-1">Min. Order</label>
                  <input
                    type="number"
                    min="1"
                    value={form.min_order_qty}
                    onChange={(e) => setForm({ ...form, min_order_qty: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                  />
                </div>
                <div>
                  <label className="font-semibold text-fg block mb-1">Stok Tersedia</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock_qty}
                    onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                    className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                  />
                </div>
              </div>

              {estPerBaseUnit > 0 && (
                <div className="sm:col-span-2 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">
                  Preview konversi HPP Owner: <strong>1 {form.unit_label || "kemasan"}</strong> ={" "}
                  <strong className="font-mono">
                    {baseQtyNum.toLocaleString("id-ID")} {form.suggested_base_unit}
                  </strong>{" "}
                  (estimasi{" "}
                  <strong className="font-mono">
                    Rp {estPerBaseUnit.toLocaleString("id-ID", { maximumFractionDigits: 2 })} /{" "}
                    {form.suggested_base_unit}
                  </strong>
                  )
                </div>
              )}

              <div className="sm:col-span-2 space-y-2">
                <label className="font-semibold text-fg block">Foto Produk (Cloudinary / URL)</label>
                <div className="flex gap-2">
                  <input
                    value={form.image_url}
                    onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                    placeholder="https://..."
                    className="flex-1 h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                  />
                  <label className="h-10 px-3.5 rounded-xl border border-border bg-surface hover:bg-bg-muted text-fg font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="size-3.5" />
                    {uploading ? "Upload..." : "Upload"}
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

              <div className="sm:col-span-2">
                <label className="font-semibold text-fg block mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Keterangan merek, masa simpan, syarat pengiriman..."
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>

              {editing && (
                <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  <span>Produk aktif dijual di katalog</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-border text-xs font-semibold text-fg hover:bg-bg-muted cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending || uploading}
                onClick={() => saveMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Ajukan Produk"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
