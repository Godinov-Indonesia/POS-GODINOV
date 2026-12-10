"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  PackageCheck,
  CheckCircle2,
  XCircle,
  Ban,
  Search,
  X,
  Image as ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { formatDate } from "@/lib/utils";
import {
  ApiResponse,
  SupplierProduct,
  SupplierProductApprovalStatus,
} from "@/lib/types";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge, BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

const STATUS_TABS = [
  { value: "PENDING_APPROVAL", label: "Menunggu Review" },
  { value: "APPROVED", label: "Tayang" },
  { value: "REJECTED", label: "Ditolak" },
  { value: "TAKEDOWN", label: "Takedown" },
  { value: "ALL", label: "Semua" },
];

const STATUS_BADGE: Record<SupplierProductApprovalStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PENDING_APPROVAL: { label: "Menunggu Review", tone: "warning" },
  APPROVED: { label: "Tayang", tone: "success" },
  REJECTED: { label: "Ditolak", tone: "danger" },
  TAKEDOWN: { label: "Takedown", tone: "neutral" },
};

const formatIDR = (v: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(v);

export default function SupplierProductsReviewPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("PENDING_APPROVAL");
  const [search, setSearch] = useState("");
  const [reasonModal, setReasonModal] = useState<{
    product: SupplierProduct;
    action: "reject" | "takedown";
  } | null>(null);
  const [reasonText, setReasonText] = useState("");

  const params = new URLSearchParams();
  if (statusFilter !== "ALL") params.set("status", statusFilter);
  if (search.trim()) params.set("search", search.trim());

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["landlord-supplier-products", statusFilter, search],
    queryFn: () =>
      apiClient<ApiResponse<SupplierProduct[]>>(
        `/api/landlord/supplier-products?${params.toString()}`
      ),
  });

  const products = data?.data ?? [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["landlord-supplier-products"] });
  };

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/landlord/supplier-products/${id}/approve`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Listing produk disetujui");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reasonMutation = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: "reject" | "takedown"; reason: string }) =>
      apiClient(`/api/landlord/supplier-products/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "reject" ? "Listing produk ditolak" : "Listing produk ditakedown");
      setReasonModal(null);
      setReasonText("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Review Listing Produk Supplier</h1>
        <p className="text-xs text-fg-muted mt-1">
          Verifikasi detail katalog, satuan kemasan, dan konversi base unit sebelum produk tampil di Purchase Order Owner.
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.value
                  ? "bg-brand-cobalt text-white"
                  : "bg-surface text-fg-muted border border-border hover:bg-bg-muted"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="size-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk, SKU, kategori, supplier..."
            className="pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-xs text-danger">
          {(error as Error)?.message || "Gagal memuat produk supplier"}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="Tidak ada listing produk"
          description="Belum ada produk supplier pada filter status ini."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Produk</TH>
              <TH>Supplier</TH>
              <TH>Harga & Stok</TH>
              <TH>Satuan & Konversi HPP</TH>
              <TH>Status</TH>
              <TH>Dibuat</TH>
              <TH className="text-right">Aksi</TH>
            </TR>
          </THead>
          <TBody>
            {products.map((p) => {
              const badge = STATUS_BADGE[p.approval_status] ?? {
                label: p.approval_status,
                tone: "neutral" as BadgeTone,
              };
              const estUnitCost =
                p.suggested_base_qty > 0 ? p.price / p.suggested_base_qty : p.price;
              return (
                <TR key={p.id}>
                  <TD>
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
                          {p.category || "Tanpa kategori"} {p.sku ? `· SKU: ${p.sku}` : ""}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    <div className="text-xs font-medium text-fg">
                      {p.supplier_company_name || "-"}
                    </div>
                    <div className="text-[11px] text-fg-muted">{p.supplier_city || "-"}</div>
                  </TD>
                  <TD>
                    <div className="font-mono text-xs font-bold text-fg">{formatIDR(p.price)}</div>
                    <div className="text-[11px] text-fg-muted">
                      MOQ {p.min_order_qty} · Stok {p.stock_qty}
                    </div>
                  </TD>
                  <TD>
                    <div className="text-xs font-semibold text-fg">
                      1 {p.unit_label} ={" "}
                      <span className="font-mono text-brand-cobalt">
                        {p.suggested_base_qty.toLocaleString("id-ID")} {p.suggested_base_unit}
                      </span>
                    </div>
                    <div className="text-[11px] text-fg-muted font-mono">
                      Est. Rp {estUnitCost.toLocaleString("id-ID", { maximumFractionDigits: 2 })} /{" "}
                      {p.suggested_base_unit}
                    </div>
                  </TD>
                  <TD>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {p.rejection_reason && (
                      <div
                        className="text-[11px] text-danger mt-1 max-w-[180px] truncate"
                        title={p.rejection_reason}
                      >
                        {p.rejection_reason}
                      </div>
                    )}
                  </TD>
                  <TD className="text-xs text-fg-muted">{formatDate(p.created_at)}</TD>
                  <TD>
                    <div className="flex items-center justify-end gap-1.5">
                      {p.approval_status !== "APPROVED" && (
                        <Button
                          size="sm"
                          variant="success"
                          disabled={approveMutation.isPending}
                          onClick={() => approveMutation.mutate(p.id)}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Approve
                        </Button>
                      )}
                      {p.approval_status === "PENDING_APPROVAL" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ product: p, action: "reject" });
                          }}
                        >
                          <XCircle className="size-3.5" />
                          Tolak
                        </Button>
                      )}
                      {p.approval_status === "APPROVED" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ product: p, action: "takedown" });
                          }}
                        >
                          <Ban className="size-3.5" />
                          Takedown
                        </Button>
                      )}
                    </div>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}

      {reasonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">
                {reasonModal.action === "reject" ? "Tolak Listing Produk" : "Takedown Listing Produk"}
              </h2>
              <button
                type="button"
                onClick={() => setReasonModal(null)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs text-fg-muted">
              Produk: <strong className="text-fg">{reasonModal.product.name}</strong> (
              {reasonModal.product.unit_label} = {reasonModal.product.suggested_base_qty}{" "}
              {reasonModal.product.suggested_base_unit})
            </p>
            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Contoh: Konversi ml tidak sesuai kemasan 12x1L (seharusnya 12000 ml)"
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs text-fg focus:outline-none focus:border-brand-cobalt"
            />
            <div className="flex justify-end gap-2">
              <Button variant="neutral" size="sm" onClick={() => setReasonModal(null)}>
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={!reasonText.trim() || reasonMutation.isPending}
                onClick={() =>
                  reasonMutation.mutate({
                    id: reasonModal.product.id,
                    action: reasonModal.action,
                    reason: reasonText.trim(),
                  })
                }
              >
                Konfirmasi
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
