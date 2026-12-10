"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Truck,
  CheckCircle2,
  XCircle,
  Ban,
  Coins,
  Eye,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { formatDate } from "@/lib/utils";
import {
  ApiResponse,
  Supplier,
  SupplierDetailResponse,
  SupplierVerificationStatus,
} from "@/lib/types";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge, BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

const STATUS_TABS: { value: string; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "PENDING_VERIFICATION", label: "Menunggu Verifikasi" },
  { value: "VERIFIED", label: "Terverifikasi" },
  { value: "REJECTED", label: "Ditolak" },
  { value: "SUSPENDED", label: "Ditangguhkan" },
];

const STATUS_BADGE: Record<SupplierVerificationStatus, { label: string; tone: BadgeTone }> = {
  PENDING_VERIFICATION: { label: "Menunggu Verifikasi", tone: "warning" },
  VERIFIED: { label: "Terverifikasi", tone: "success" },
  REJECTED: { label: "Ditolak", tone: "danger" },
  SUSPENDED: { label: "Ditangguhkan", tone: "neutral" },
};

export default function SuppliersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [reasonModal, setReasonModal] = useState<{
    supplier: Supplier;
    action: "reject" | "suspend";
  } | null>(null);
  const [reasonText, setReasonText] = useState("");

  const [creditModal, setCreditModal] = useState<Supplier | null>(null);
  const [creditAmount, setCreditAmount] = useState("500");
  const [creditNote, setCreditNote] = useState("");

  const [detailId, setDetailId] = useState<string | null>(null);

  const queryParams = new URLSearchParams();
  if (statusFilter !== "ALL") queryParams.set("status", statusFilter);
  if (search.trim()) queryParams.set("search", search.trim());

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["landlord-suppliers", statusFilter, search],
    queryFn: () =>
      apiClient<ApiResponse<Supplier[]>>(
        `/api/landlord/suppliers?${queryParams.toString()}`
      ),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ["landlord-supplier-detail", detailId],
    enabled: !!detailId,
    queryFn: () =>
      apiClient<ApiResponse<SupplierDetailResponse>>(
        `/api/landlord/suppliers/${detailId}`
      ),
  });

  const suppliers = data?.data ?? [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["landlord-suppliers"] });
    if (detailId) {
      queryClient.invalidateQueries({ queryKey: ["landlord-supplier-detail", detailId] });
    }
  };

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/landlord/suppliers/${id}/verify`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Supplier berhasil diverifikasi");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reasonMutation = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: "reject" | "suspend"; reason: string }) =>
      apiClient(`/api/landlord/suppliers/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "reject" ? "Supplier ditolak" : "Supplier ditangguhkan");
      setReasonModal(null);
      setReasonText("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const creditMutation = useMutation({
    mutationFn: ({ id, amount, note }: { id: string; amount: number; note: string }) =>
      apiClient(`/api/landlord/suppliers/${id}/credits/grant`, {
        method: "POST",
        body: JSON.stringify({ amount, note }),
      }),
    onSuccess: () => {
      toast.success("Saldo Ad Credits supplier berhasil diperbarui");
      setCreditModal(null);
      setCreditAmount("500");
      setCreditNote("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-fg">Moderasi Supplier</h1>
          <p className="text-xs text-fg-muted mt-1">
            Verifikasi pendaftaran supplier marketplace dan kelola saldo Ad Credits.
          </p>
        </div>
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
            placeholder="Cari perusahaan, email, PIC, kota..."
            className="pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-xs text-danger">
          {(error as Error)?.message || "Gagal memuat data supplier"}
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Belum ada supplier"
          description="Supplier yang mendaftar di posgodinov-supplier akan muncul di sini untuk diverifikasi."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Perusahaan & PIC</TH>
              <TH>Kontak & Kota</TH>
              <TH>Static Mock VA</TH>
              <TH>Ad Credits</TH>
              <TH>Status</TH>
              <TH>Terdaftar</TH>
              <TH className="text-right">Aksi</TH>
            </TR>
          </THead>
          <TBody>
            {suppliers.map((sup) => {
              const badge = STATUS_BADGE[sup.verification_status] ?? {
                label: sup.verification_status,
                tone: "neutral" as BadgeTone,
              };
              return (
                <TR key={sup.id}>
                  <TD>
                    <div className="font-semibold text-fg">{sup.company_name}</div>
                    <div className="text-[11px] text-fg-muted">
                      PIC: {sup.pic_name} · {sup.email}
                    </div>
                  </TD>
                  <TD>
                    <div className="text-xs text-fg">{sup.phone}</div>
                    <div className="text-[11px] text-fg-muted">{sup.city || "-"}</div>
                  </TD>
                  <TD>
                    <div className="text-xs font-mono font-semibold text-fg">
                      {sup.static_va_bank} · {sup.static_va_number}
                    </div>
                    <div className="text-[11px] text-fg-muted truncate max-w-[180px]">
                      {sup.static_va_account_name}
                    </div>
                  </TD>
                  <TD>
                    <span className="font-mono text-xs font-bold text-fg">
                      {sup.ad_credit_balance.toLocaleString("id-ID")}
                    </span>
                  </TD>
                  <TD>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {sup.rejection_reason && (
                      <div className="text-[11px] text-danger mt-1 max-w-[180px] truncate" title={sup.rejection_reason}>
                        {sup.rejection_reason}
                      </div>
                    )}
                  </TD>
                  <TD className="text-xs text-fg-muted">{formatDate(sup.created_at)}</TD>
                  <TD>
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Detail & Riwayat Credits"
                        onClick={() => setDetailId(sup.id)}
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="neutral"
                        title="Grant / Sesuaikan Credits"
                        onClick={() => setCreditModal(sup)}
                      >
                        <Coins className="size-3.5" />
                      </Button>
                      {sup.verification_status !== "VERIFIED" && (
                        <Button
                          size="sm"
                          variant="success"
                          disabled={verifyMutation.isPending}
                          onClick={() => verifyMutation.mutate(sup.id)}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Verifikasi
                        </Button>
                      )}
                      {sup.verification_status === "PENDING_VERIFICATION" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ supplier: sup, action: "reject" });
                          }}
                        >
                          <XCircle className="size-3.5" />
                          Tolak
                        </Button>
                      )}
                      {sup.verification_status === "VERIFIED" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setReasonText("");
                            setReasonModal({ supplier: sup, action: "suspend" });
                          }}
                        >
                          <Ban className="size-3.5" />
                          Suspend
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

      {/* Modal Tolak / Tangguhkan */}
      {reasonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">
                {reasonModal.action === "reject" ? "Tolak Registrasi Supplier" : "Tangguhkan Akun Supplier"}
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
              Target: <strong className="text-fg">{reasonModal.supplier.company_name}</strong>
            </p>
            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Tulis alasan penolakan/penangguhan..."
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
                    id: reasonModal.supplier.id,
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

      {/* Modal Grant / Adjust Credits */}
      {creditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">Kelola Ad Credits</h2>
              <button
                type="button"
                onClick={() => setCreditModal(null)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="rounded-xl bg-bg-muted p-3 text-xs">
              <div className="font-semibold text-fg">{creditModal.company_name}</div>
              <div className="text-fg-muted mt-0.5">
                Saldo saat ini:{" "}
                <strong className="font-mono text-fg">
                  {creditModal.ad_credit_balance.toLocaleString("id-ID")} credits
                </strong>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-fg block mb-1">
                  Jumlah Credits (positif untuk tambah, negatif untuk kurangi)
                </label>
                <Input
                  type="number"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  placeholder="Contoh: 500 atau -100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-fg block mb-1">Catatan</label>
                <Input
                  value={creditNote}
                  onChange={(e) => setCreditNote(e.target.value)}
                  placeholder="Contoh: Bonus onboarding supplier"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="neutral" size="sm" onClick={() => setCreditModal(null)}>
                Batal
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!Number(creditAmount) || creditMutation.isPending}
                onClick={() =>
                  creditMutation.mutate({
                    id: creditModal.id,
                    amount: Number(creditAmount),
                    note: creditNote.trim(),
                  })
                }
              >
                Simpan Credits
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Supplier & Ledger */}
      {detailId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-fg">Detail Supplier & Ledger Credits</h2>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            {detailLoading || !detailData?.data ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-bg-muted p-4 text-xs">
                  <div>
                    <span className="text-fg-muted">Perusahaan:</span>{" "}
                    <strong className="text-fg">{detailData.data.supplier.company_name}</strong>
                  </div>
                  <div>
                    <span className="text-fg-muted">PIC / Telp:</span>{" "}
                    <strong className="text-fg">
                      {detailData.data.supplier.pic_name} ({detailData.data.supplier.phone})
                    </strong>
                  </div>
                  <div>
                    <span className="text-fg-muted">Alamat:</span>{" "}
                    <span className="text-fg">
                      {detailData.data.supplier.address || "-"}, {detailData.data.supplier.city || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-fg-muted">Static Mock VA:</span>{" "}
                    <strong className="font-mono text-fg">
                      {detailData.data.supplier.static_va_bank} {detailData.data.supplier.static_va_number}
                    </strong>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-fg mb-2">
                    Riwayat Ad Credits (Saldo: {detailData.data.supplier.ad_credit_balance.toLocaleString("id-ID")})
                  </h3>
                  {detailData.data.credit_transactions.length === 0 ? (
                    <p className="text-xs text-fg-muted">Belum ada mutasi credits.</p>
                  ) : (
                    <Table>
                      <THead>
                        <TR>
                          <TH>Waktu</TH>
                          <TH>Tipe</TH>
                          <TH>Jumlah</TH>
                          <TH>Saldo Akhir</TH>
                          <TH>Catatan</TH>
                        </TR>
                      </THead>
                      <TBody>
                        {detailData.data.credit_transactions.map((tx) => (
                          <TR key={tx.id}>
                            <TD className="text-xs text-fg-muted">{formatDate(tx.created_at)}</TD>
                            <TD>
                              <Badge tone="info">{tx.tx_type}</Badge>
                            </TD>
                            <TD
                              className={`font-mono text-xs font-bold ${
                                tx.amount >= 0 ? "text-emerald-600" : "text-danger"
                              }`}
                            >
                              {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                            </TD>
                            <TD className="font-mono text-xs">{tx.balance_after}</TD>
                            <TD className="text-xs text-fg-muted">{tx.note || "-"}</TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
