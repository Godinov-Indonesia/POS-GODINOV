"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, CheckCircle2, XCircle, Ban, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { formatDate } from "@/lib/utils";
import { ApiResponse, SupplierAd, SupplierAdApprovalStatus } from "@/lib/types";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge, BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

const STATUS_TABS = [
  { value: "PENDING_APPROVAL", label: "Antrean Approval" },
  { value: "APPROVED", label: "Disetujui" },
  { value: "REJECTED", label: "Ditolak" },
  { value: "TAKEDOWN", label: "Takedown" },
  { value: "ALL", label: "Semua" },
];

const STATUS_BADGE: Record<SupplierAdApprovalStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PENDING_APPROVAL: { label: "Menunggu Review", tone: "warning" },
  APPROVED: { label: "Disetujui", tone: "success" },
  REJECTED: { label: "Ditolak", tone: "danger" },
  PAUSED: { label: "Dijeda", tone: "neutral" },
  TAKEDOWN: { label: "Takedown", tone: "danger" },
};

export default function LandlordSupplierAdsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("PENDING_APPROVAL");
  const [reasonModal, setReasonModal] = useState<{
    ad: SupplierAd;
    action: "reject" | "takedown";
  } | null>(null);
  const [reasonText, setReasonText] = useState("");

  const params = new URLSearchParams();
  if (statusFilter !== "ALL") params.set("status", statusFilter);

  const { data, isLoading } = useQuery({
    queryKey: ["landlord-supplier-ads", statusFilter],
    queryFn: () =>
      apiClient<ApiResponse<SupplierAd[]>>(
        `/api/landlord/supplier-ads?${params.toString()}`
      ),
  });

  const ads = data?.data ?? [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["landlord-supplier-ads"] });
  };

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/landlord/supplier-ads/${id}/approve`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Iklan supplier disetujui");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reasonMutation = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: "reject" | "takedown"; reason: string }) =>
      apiClient(`/api/landlord/supplier-ads/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "reject" ? "Iklan ditolak" : "Iklan ditakedown");
      setReasonModal(null);
      setReasonText("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Approval Iklan Supplier</h1>
        <p className="text-xs text-fg-muted mt-1">
          Review banner iklan supplier sebelum tayang di PO Hero Carousel atau Dashboard FREE tier.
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
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : ads.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="Tidak ada iklan supplier"
          description="Belum ada pengajuan iklan pada filter status ini."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Banner & Judul</TH>
              <TH>Supplier & Produk</TH>
              <TH>Placement</TH>
              <TH>Performa & Credits</TH>
              <TH>Status</TH>
              <TH className="text-right">Aksi</TH>
            </TR>
          </THead>
          <TBody>
            {ads.map((ad) => {
              const badge = STATUS_BADGE[ad.approval_status] ?? {
                label: ad.approval_status,
                tone: "neutral" as BadgeTone,
              };
              return (
                <TR key={ad.id}>
                  <TD>
                    <div className="flex items-center gap-3">
                      {ad.image_url && (
                        <img
                          src={ad.image_url}
                          alt={ad.title}
                          className="w-20 h-12 rounded-lg object-cover border border-border shrink-0"
                        />
                      )}
                      <div>
                        <div className="font-semibold text-fg">{ad.title}</div>
                        <div className="text-[11px] text-fg-muted">
                          {formatDate(ad.starts_at)} – {formatDate(ad.ends_at)}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    <div className="text-xs font-semibold text-fg">
                      {ad.supplier_company_name || "-"}
                    </div>
                    <div className="text-[11px] text-fg-muted">{ad.product_name || "-"}</div>
                    <div className="text-[11px] font-mono text-fg-muted">
                      Saldo: {(ad.supplier_credit_balance ?? 0).toLocaleString("id-ID")} cr
                    </div>
                  </TD>
                  <TD>
                    <Badge tone="info">{ad.placement}</Badge>
                  </TD>
                  <TD className="font-mono text-xs">
                    <div>
                      {ad.impression_count} imp · {ad.click_count} klik
                    </div>
                    <div className="text-[11px] text-fg-muted">
                      Spent: {ad.spent_credits}
                      {ad.total_budget_credits ? ` / ${ad.total_budget_credits}` : ""} cr
                    </div>
                  </TD>
                  <TD>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {ad.rejection_reason && (
                      <div className="text-[11px] text-danger mt-1 max-w-[180px] truncate">
                        {ad.rejection_reason}
                      </div>
                    )}
                  </TD>
                  <TD>
                    <div className="flex items-center justify-end gap-1.5">
                      {ad.approval_status !== "APPROVED" && (
                        <Button
                          size="sm"
                          variant="success"
                          disabled={approveMutation.isPending}
                          onClick={() => approveMutation.mutate(ad.id)}
                        >
                          <CheckCircle2 className="size-3.5" /> Approve
                        </Button>
                      )}
                      {ad.approval_status === "PENDING_APPROVAL" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ ad, action: "reject" });
                          }}
                        >
                          <XCircle className="size-3.5" /> Tolak
                        </Button>
                      )}
                      {ad.approval_status === "APPROVED" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ ad, action: "takedown" });
                          }}
                        >
                          <Ban className="size-3.5" /> Takedown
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
                {reasonModal.action === "reject" ? "Tolak Iklan Supplier" : "Takedown Iklan Supplier"}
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
              Campaign: <strong className="text-fg">{reasonModal.ad.title}</strong>
            </p>
            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Tulis alasan penolakan/takedown..."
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
                    id: reasonModal.ad.id,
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
