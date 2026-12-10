"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ClipboardList,
  PackageCheck,
  Truck,
  XCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { ApiResponse, POStatus, PurchaseOrder } from "@/lib/types";

const STATUS_TABS = [
  { value: "PAID", label: "Perlu Diproses" },
  { value: "PROCESSING", label: "Diproses" },
  { value: "SHIPPED", label: "Dikirim" },
  { value: "RECEIVED", label: "Selesai" },
  { value: "AWAITING_PAYMENT", label: "Menunggu Bayar" },
  { value: "CANCELLED", label: "Dibatalkan" },
  { value: "ALL", label: "Semua" },
];

const STATUS_META: Record<POStatus, { label: string; cls: string }> = {
  AWAITING_PAYMENT: { label: "Menunggu Bayar", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  PAID: { label: "Dibayar · Siap Proses", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  PROCESSING: { label: "Sedang Disiapkan", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  SHIPPED: { label: "Sedang Dikirim", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  RECEIVED: { label: "Diterima Owner", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "Dibatalkan", cls: "bg-red-50 text-red-700 border-red-200" },
};

const formatIDR = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

export default function SupplierOrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("PAID");
  const [shipModal, setShipModal] = useState<PurchaseOrder | null>(null);
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [shipNote, setShipNote] = useState("");

  const [cancelModal, setCancelModal] = useState<PurchaseOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const params = new URLSearchParams();
  if (statusFilter !== "ALL") params.set("status", statusFilter);

  const { data, isLoading } = useQuery({
    queryKey: ["supplier-orders", statusFilter],
    queryFn: () =>
      apiClient<ApiResponse<PurchaseOrder[]>>(
        `/api/supplier/orders?${params.toString()}`
      ),
  });

  const orders = data?.data ?? [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["supplier-orders"] });
  };

  const processMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/supplier/orders/${id}/process`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Pesanan mulai diproses");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const shipMutation = useMutation({
    mutationFn: () =>
      apiClient(`/api/supplier/orders/${shipModal!.id}/ship`, {
        method: "POST",
        body: JSON.stringify({
          courier_name: courier.trim(),
          tracking_number: tracking.trim(),
          shipping_note: shipNote.trim(),
        }),
      }),
    onSuccess: () => {
      toast.success("Pesanan ditandai sedang dikirim");
      setShipModal(null);
      setCourier("");
      setTracking("");
      setShipNote("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiClient(`/api/supplier/orders/${cancelModal!.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason.trim() }),
      }),
    onSuccess: () => {
      toast.success("Pesanan dibatalkan & stok dikembalikan");
      setCancelModal(null);
      setCancelReason("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Pesanan Purchase Order Masuk</h1>
        <p className="text-xs text-fg-muted mt-1">
          Kelola pesanan dari Owner POS Godinov: proses, kirim barang, dan pantau status penerimaan.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setStatusFilter(t.value)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              statusFilter === t.value
                ? "bg-brand-cobalt text-white"
                : "bg-surface text-fg-muted border border-border hover:bg-bg-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-surface border border-border p-8 text-center text-xs text-fg-muted">
          Memuat pesanan masuk...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-10 text-center space-y-2">
          <ClipboardList className="size-8 text-fg-muted mx-auto" />
          <p className="text-sm font-semibold text-fg">Belum ada pesanan</p>
          <p className="text-xs text-fg-muted">Tidak ada PO pada tab status ini.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((po) => {
            const meta = STATUS_META[po.status];
            return (
              <div
                key={po.id}
                className="rounded-2xl bg-surface border border-border p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-fg">{po.po_number}</span>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-xs text-fg-muted mt-1">
                      Pembeli:{" "}
                      <strong className="text-fg">
                        {po.business_name_snapshot || "Outlet POS"}
                      </strong>{" "}
                      {po.outlet_name_snapshot ? `· ${po.outlet_name_snapshot}` : ""} ·{" "}
                      {new Date(po.created_at).toLocaleString("id-ID")}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-fg-muted">Total Tagihan</div>
                    <div className="font-mono text-base font-bold text-fg">
                      {formatIDR(po.total_amount)}
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-border/70 text-xs">
                  {(po.items ?? []).map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-fg">{item.product_name_snapshot}</span>
                        <span className="text-fg-muted ml-2">
                          {item.ordered_qty} × {item.unit_label_snapshot} @{" "}
                          {formatIDR(item.unit_price_snapshot)}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-fg">
                        {formatIDR(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {po.owner_notes && (
                  <div className="rounded-xl bg-bg p-3 text-xs text-fg-muted">
                    <strong className="text-fg">Catatan Owner:</strong> {po.owner_notes}
                  </div>
                )}

                {po.courier_name && (
                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-900">
                    <strong>Pengiriman:</strong> {po.courier_name}
                    {po.tracking_number ? ` · Resi: ${po.tracking_number}` : ""}
                    {po.shipping_note ? ` · ${po.shipping_note}` : ""}
                  </div>
                )}

                {po.cancelled_reason && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                    <strong>Dibatalkan ({po.cancelled_by_role}):</strong> {po.cancelled_reason}
                  </div>
                )}

                {/* Action buttons */}
                {(po.status === "PAID" || po.status === "PROCESSING") && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => {
                        setCancelReason("");
                        setCancelModal(po);
                      }}
                      className="h-9 px-3.5 rounded-xl border border-red-200 text-danger hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="size-3.5" /> Batalkan
                    </button>
                    {po.status === "PAID" && (
                      <button
                        type="button"
                        disabled={processMutation.isPending}
                        onClick={() => processMutation.mutate(po.id)}
                        className="h-9 px-4 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <PackageCheck className="size-3.5" /> Proses Pesanan
                      </button>
                    )}
                    {po.status === "PROCESSING" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCourier("");
                          setTracking("");
                          setShipNote("");
                          setShipModal(po);
                        }}
                        className="h-9 px-4 rounded-xl bg-brand-teal hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="size-3.5" /> Kirim Barang
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Kirim Barang */}
      {shipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">Kirim Pesanan {shipModal.po_number}</h2>
              <button
                type="button"
                onClick={() => setShipModal(null)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="font-semibold text-fg block mb-1">Kurir / Armada *</label>
                <input
                  required
                  value={courier}
                  onChange={(e) => setCourier(e.target.value)}
                  placeholder="Contoh: Kurir Internal / Lalamove / JNE Cargo"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">No. Resi / Plat Armada</label>
                <input
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                  placeholder="Opsional"
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Catatan Pengiriman</label>
                <textarea
                  rows={2}
                  value={shipNote}
                  onChange={(e) => setShipNote(e.target.value)}
                  placeholder="Estimasi tiba, kontak supir, dll."
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShipModal(null)}
                className="h-9 px-4 rounded-xl border border-border font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!courier.trim() || shipMutation.isPending}
                onClick={() => shipMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-brand-teal text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Konfirmasi Kirim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Batalkan Pesanan */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">Batalkan PO {cancelModal.po_number}</h2>
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Tulis alasan pembatalan (stok habis / kendala pengiriman)..."
              className="w-full rounded-xl border border-border bg-bg p-3 text-sm focus:outline-none focus:border-brand-cobalt"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="h-9 px-4 rounded-xl border border-border font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!cancelReason.trim() || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
                className="h-9 px-4 rounded-xl bg-danger text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Konfirmasi Batalkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
