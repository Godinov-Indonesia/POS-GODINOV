"use client";

import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CreditCard,
  Plus,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  Clock,
  PlugZap,
  Power,
  PowerOff,
  Pencil,
  Trash2,
  X,
  ShieldCheck,
  Info,
  Building2,
  Receipt,
  Eye,
  EyeOff,
  KeyRound,
  Webhook,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, createIdempotencyKey } from "@/lib/api/client";
import { cn, formatDate } from "@/lib/utils";
import {
  ApiResponse,
  PaymentEnvironment,
  PaymentGatewayConfig,
  PaymentGatewayCredentialsInput,
  PaymentProvider,
  PaymentScope,
} from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Banner, EmptyState, Skeleton } from "@/components/ui/feedback";

type PaymentGatewayListPayload = {
  configs?: PaymentGatewayConfig[];
};

type PaymentGatewayListResponse = ApiResponse<PaymentGatewayListPayload> &
  PaymentGatewayListPayload;

type TestGatewayPayload = {
  status?: "OK" | "FAILED";
  error?: string | null;
  last_test_status?: "OK" | "FAILED" | null;
  last_test_error?: string | null;
  config?: PaymentGatewayConfig;
};

type TestGatewayResponse = ApiResponse<TestGatewayPayload> & TestGatewayPayload;

type GatewayFormState = {
  name: string;
  provider: PaymentProvider;
  environment: PaymentEnvironment;
  scope: PaymentScope;
  secret_key: string;
  webhook_token: string;
  public_key: string;
  server_key: string;
  client_key: string;
  merchant_id: string;
};

const EDIT_SECRET_PLACEHOLDER = "Biarkan kosong untuk mempertahankan kunci tersimpan";

function createDefaultForm(scope: PaymentScope): GatewayFormState {
  return {
    name: "",
    provider: "XENDIT",
    environment: "SANDBOX",
    scope,
    secret_key: "",
    webhook_token: "",
    public_key: "",
    server_key: "",
    client_key: "",
    merchant_id: "",
  };
}

function extractConfigs(res?: PaymentGatewayListResponse): PaymentGatewayConfig[] {
  if (!res) return [];
  if (Array.isArray(res.data?.configs)) return res.data.configs;
  if (Array.isArray(res.data)) return res.data as unknown as PaymentGatewayConfig[];
  if (Array.isArray(res.configs)) return res.configs;
  return [];
}

function providerLabel(provider: PaymentProvider): string {
  return provider === "XENDIT" ? "Xendit" : "Midtrans";
}

function scopeLabel(scope: PaymentScope): string {
  return scope === "SAAS_BILLING" ? "Tagihan SaaS" : "Pembayaran Tenant";
}

export default function PaymentGatewayPage() {
  const queryClient = useQueryClient();
  const [activeScope, setActiveScope] = useState<PaymentScope>("SAAS_BILLING");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<PaymentGatewayConfig | null>(null);
  const [deletingConfig, setDeletingConfig] = useState<PaymentGatewayConfig | null>(null);
  const [form, setForm] = useState<GatewayFormState>(() => createDefaultForm("SAAS_BILLING"));
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<{
    id: string;
    type: "test" | "activate" | "deactivate";
  } | null>(null);
  const createSubmitLockRef = useRef(false);
  const createIdempotencyRef = useRef<{ sig: string; key: string } | null>(null);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ["landlord-payment-gateways", activeScope],
    queryFn: () =>
      apiClient<PaymentGatewayListResponse>(
        `/api/landlord/payment-gateways?scope=${encodeURIComponent(activeScope)}`
      ),
  });

  const configs = [...extractConfigs(data)].sort(
    (a, b) => Number(b.is_active) - Number(a.is_active)
  );

  const invalidateGateways = () => {
    queryClient.invalidateQueries({ queryKey: ["landlord-payment-gateways"] });
  };

  const createMutation = useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: {
        name: string;
        provider: PaymentProvider;
        environment: PaymentEnvironment;
        scope: PaymentScope;
        credentials: PaymentGatewayCredentialsInput;
      };
      idempotencyKey: string;
    }) =>
      apiClient<ApiResponse<PaymentGatewayConfig>>("/api/landlord/payment-gateways", {
        method: "POST",
        body: JSON.stringify(payload),
        idempotencyKey,
      }),
    onSuccess: (res) => {
      createIdempotencyRef.current = null;
      toast.success(res.message || "Konfigurasi payment gateway berhasil dibuat");
      invalidateGateways();
      closeModal();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal membuat konfigurasi payment gateway");
    },
    onSettled: () => {
      createSubmitLockRef.current = false;
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        name?: string;
        environment?: PaymentEnvironment;
        credentials?: PaymentGatewayCredentialsInput;
      };
    }) =>
      apiClient<ApiResponse<PaymentGatewayConfig>>(
        `/api/landlord/payment-gateways/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (res) => {
      toast.success(res.message || "Konfigurasi payment gateway berhasil diperbarui");
      invalidateGateways();
      closeModal();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal memperbarui konfigurasi payment gateway");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient<ApiResponse<unknown>>(
        `/api/landlord/payment-gateways/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      ),
    onSuccess: (res) => {
      toast.success(res.message || "Konfigurasi payment gateway berhasil dihapus");
      invalidateGateways();
      setDeletingConfig(null);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal menghapus konfigurasi payment gateway");
    },
  });

  const testMutation = useMutation({
    mutationFn: (id: string) => {
      setBusyAction({ id, type: "test" });
      return apiClient<TestGatewayResponse>(
        `/api/landlord/payment-gateways/${encodeURIComponent(id)}/test`,
        { method: "POST" }
      );
    },
    onSuccess: (res) => {
      const payload = res.data ?? res;
      const status =
        payload?.last_test_status ??
        payload?.status ??
        payload?.config?.last_test_status;
      const testErr =
        payload?.last_test_error ??
        payload?.error ??
        payload?.config?.last_test_error;

      if (status === "FAILED") {
        toast.error(testErr || res.message || "Uji koneksi payment gateway gagal");
      } else {
        toast.success(res.message || "Koneksi payment gateway terverifikasi");
      }
      invalidateGateways();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Uji koneksi payment gateway gagal");
      invalidateGateways();
    },
    onSettled: () => {
      setBusyAction(null);
    },
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => {
      setBusyAction({ id, type: "activate" });
      return apiClient<ApiResponse<PaymentGatewayConfig>>(
        `/api/landlord/payment-gateways/${encodeURIComponent(id)}/activate`,
        { method: "POST" }
      );
    },
    onSuccess: (res) => {
      toast.success(res.message || "Konfigurasi payment gateway berhasil diaktifkan");
      invalidateGateways();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal mengaktifkan konfigurasi payment gateway");
    },
    onSettled: () => {
      setBusyAction(null);
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => {
      setBusyAction({ id, type: "deactivate" });
      return apiClient<ApiResponse<PaymentGatewayConfig>>(
        `/api/landlord/payment-gateways/${encodeURIComponent(id)}/deactivate`,
        { method: "POST" }
      );
    },
    onSuccess: (res) => {
      toast.success(res.message || "Konfigurasi payment gateway dinonaktifkan");
      invalidateGateways();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal menonaktifkan konfigurasi payment gateway");
    },
    onSettled: () => {
      setBusyAction(null);
    },
  });

  const openCreateModal = () => {
    createIdempotencyRef.current = null;
    setEditingConfig(null);
    setForm(createDefaultForm(activeScope));
    setShowSecrets({});
    setModalOpen(true);
  };

  const openEditModal = (config: PaymentGatewayConfig) => {
    setEditingConfig(config);
    setForm({
      name: config.name,
      provider: config.provider,
      environment: config.environment,
      scope: config.scope,
      secret_key: "",
      webhook_token: "",
      public_key: "",
      server_key: "",
      client_key: "",
      merchant_id: "",
    });
    setShowSecrets({});
    setModalOpen(true);
  };

  const closeModal = () => {
    createIdempotencyRef.current = null;
    setModalOpen(false);
    setEditingConfig(null);
    setShowSecrets({});
  };

  const toggleSecret = (field: string) => {
    setShowSecrets((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const handleCopyWebhook = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      toast.success("Webhook URL disalin ke clipboard");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Gagal menyalin Webhook URL");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error("Nama konfigurasi wajib diisi");
      return;
    }

    const credentials: PaymentGatewayCredentialsInput = {};
    if (form.provider === "XENDIT") {
      if (form.secret_key.trim()) credentials.secret_key = form.secret_key.trim();
      if (form.webhook_token.trim()) credentials.webhook_token = form.webhook_token.trim();
      if (form.public_key.trim()) credentials.public_key = form.public_key.trim();
    } else {
      if (form.server_key.trim()) credentials.server_key = form.server_key.trim();
      if (form.client_key.trim()) credentials.client_key = form.client_key.trim();
      if (form.merchant_id.trim()) credentials.merchant_id = form.merchant_id.trim();
    }

    if (editingConfig) {
      const payload: {
        name: string;
        environment: PaymentEnvironment;
        credentials?: PaymentGatewayCredentialsInput;
      } = {
        name: trimmedName,
        environment: form.environment,
      };
      if (Object.keys(credentials).length > 0) {
        payload.credentials = credentials;
      }
      updateMutation.mutate({ id: editingConfig.id, payload });
      return;
    }

    if (form.provider === "XENDIT" && !credentials.secret_key) {
      toast.error("Secret API Key wajib diisi untuk Xendit");
      return;
    }
    if (form.provider === "MIDTRANS" && !credentials.server_key) {
      toast.error("Server Key wajib diisi untuk Midtrans");
      return;
    }

    if (createSubmitLockRef.current || createMutation.isPending) return;
    const createPayload = {
      name: trimmedName,
      provider: form.provider,
      environment: form.environment,
      scope: form.scope,
      credentials,
    };
    const sig = JSON.stringify(createPayload);
    if (!createIdempotencyRef.current || createIdempotencyRef.current.sig !== sig) {
      createIdempotencyRef.current = {
        sig,
        key: createIdempotencyKey("pg-create"),
      };
    }
    createSubmitLockRef.current = true;
    createMutation.mutate({
      payload: createPayload,
      idempotencyKey: createIdempotencyRef.current.key,
    });
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.035em] text-fg">
            <CreditCard className="size-6 text-accent" />
            Payment Gateway
          </h1>
          <p className="text-xs text-fg-muted mt-1">
            Kelola kredensial Xendit dan Midtrans terenkripsi untuk tagihan langganan SaaS serta pembayaran QRIS tenant.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="neutral"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
            <span>Perbarui</span>
          </Button>

          <Button type="button" variant="primary" size="md" onClick={openCreateModal}>
            <Plus className="size-4" />
            <span>Tambah Konfigurasi</span>
          </Button>
        </div>
      </div>

      {/* Zero-Downtime Provider Switch Banner */}
      <Banner tone="info">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="size-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Saat berpindah provider aktif, transaksi baru langsung memakai konfigurasi aktif baru sementara transaksi PENDING lama tetap diproses webhook &amp; cek statusnya menggunakan konfigurasi lama.
          </p>
        </div>
      </Banner>

      {/* Scope Tabs */}
      <div className="flex border-b border-border gap-6">
        <button
          type="button"
          onClick={() => setActiveScope("SAAS_BILLING")}
          className={cn(
            "pb-3 text-xs font-semibold border-b-2 transition flex items-center gap-2 cursor-pointer",
            activeScope === "SAAS_BILLING"
              ? "border-accent text-accent"
              : "border-transparent text-fg-muted hover:text-fg"
          )}
        >
          <Receipt className="size-4" />
          <span>Tagihan SaaS</span>
          <span className="font-mono text-[10px] opacity-75">SAAS_BILLING</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScope("MERCHANT_PAYMENT")}
          className={cn(
            "pb-3 text-xs font-semibold border-b-2 transition flex items-center gap-2 cursor-pointer",
            activeScope === "MERCHANT_PAYMENT"
              ? "border-accent text-accent"
              : "border-transparent text-fg-muted hover:text-fg"
          )}
        >
          <Building2 className="size-4" />
          <span>Pembayaran Tenant</span>
          <span className="font-mono text-[10px] opacity-75">MERCHANT_PAYMENT</span>
        </button>
      </div>

      {/* Scope Explainer Banner */}
      {activeScope === "SAAS_BILLING" ? (
        <Banner tone="info" className="bg-surface border-border text-fg-muted">
          <div className="flex items-start gap-2.5">
            <Info className="size-4 shrink-0 mt-0.5 text-accent" />
            <p className="leading-relaxed">
              <span className="font-semibold text-fg">Tagihan SaaS (SAAS_BILLING): </span>
              Konfigurasi ini memproses pembayaran langganan paket PRO dan Enterprise dari tenant ke akun platform Godinov. Hanya satu konfigurasi yang dapat berstatus aktif pada scope ini.
            </p>
          </div>
        </Banner>
      ) : (
        <Banner tone="warning">
          <div className="flex items-start gap-2.5">
            <Building2 className="size-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <span className="font-semibold">Pembayaran Tenant (MERCHANT_PAYMENT): </span>
              Digunakan untuk pembayaran QRIS pelanggan di kasir POS dan Menu QR tenant. Pembayaran QRIS tenant memakai routing sub-akun <strong>Xendit xenPlatform</strong> (<code className="font-mono text-[11px]">for-user-id</code>) yang dikonfigurasi per tenant pada halaman <strong>Tenant 360</strong>.
            </p>
          </div>
        </Banner>
      )}

      {/* Config List */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <Card key={idx} className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-64" />
                <Skeleton className="h-5 w-24" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
              <div className="flex justify-end gap-2">
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-8 w-24" />
              </div>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Banner tone="danger">
          Gagal memuat konfigurasi payment gateway:{" "}
          {(error as Error)?.message || "Terjadi kesalahan"}
        </Banner>
      ) : configs.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title={`Belum ada konfigurasi ${scopeLabel(activeScope)}`}
          description={
            activeScope === "SAAS_BILLING"
              ? "Tambahkan kredensial Xendit atau Midtrans untuk memproses tagihan langganan SaaS tenant."
              : "Tambahkan kredensial Xendit (xenPlatform) untuk memproses pembayaran QRIS pelanggan di outlet tenant."
          }
          action={
            <Button type="button" variant="primary" size="sm" onClick={openCreateModal}>
              <Plus className="size-3.5" />
              <span>Tambah Konfigurasi</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {configs.map((config) => {
            const hintEntries = Object.entries(config.credentials_hint || {});
            const isCardBusy = busyAction?.id === config.id;
            const isTesting = isCardBusy && busyAction?.type === "test";
            const isActivating = isCardBusy && busyAction?.type === "activate";
            const isDeactivating = isCardBusy && busyAction?.type === "deactivate";
            const canActivate = config.last_test_status === "OK";

            return (
              <Card
                key={config.id}
                className={cn(
                  "p-5 space-y-4 transition-colors",
                  config.is_active && "border-success/45 ring-1 ring-success/15"
                )}
              >
                {/* Card Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-fg tracking-tight">
                        {config.name}
                      </h2>
                      <Badge tone={config.provider === "XENDIT" ? "info" : "neutral"}>
                        {providerLabel(config.provider)}
                      </Badge>
                      <Badge
                        tone={config.environment === "PRODUCTION" ? "info" : "warning"}
                        className="font-mono text-[10px]"
                      >
                        {config.environment}
                      </Badge>
                      {config.is_active ? (
                        <Badge tone="success" icon={CheckCircle2}>
                          Aktif
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Cadangan</Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-muted">
                      <span>Status Uji:</span>
                      {config.last_test_status === "OK" ? (
                        <Badge tone="success" icon={CheckCircle2}>
                          Terverifikasi
                        </Badge>
                      ) : config.last_test_status === "FAILED" ? (
                        <Badge tone="danger" icon={XCircle}>
                          Gagal
                        </Badge>
                      ) : (
                        <Badge tone="neutral" icon={Clock}>
                          Belum Diuji
                        </Badge>
                      )}
                      {config.last_tested_at && (
                        <span className="text-fg-subtle">
                          • Diuji {formatDate(config.last_tested_at)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-[11px] text-fg-subtle sm:text-right shrink-0">
                    <div>Diperbarui: {formatDate(config.updated_at)}</div>
                  </div>
                </div>

                {/* Last Test Error */}
                {config.last_test_status === "FAILED" && config.last_test_error && (
                  <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-subtle px-3.5 py-2.5 text-xs text-danger">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <div className="min-w-0 break-words">
                      <span className="font-semibold">Error Uji Koneksi: </span>
                      <span>{config.last_test_error}</span>
                    </div>
                  </div>
                )}

                {/* Masked Credentials & Webhook URL */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Credentials Hints */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                      <KeyRound className="size-3.5 text-fg-subtle" />
                      <span>Kredensial Tersimpan</span>
                    </div>
                    {hintEntries.length === 0 ? (
                      <div className="rounded-xl border border-border bg-bg-muted px-3 py-2.5 text-xs text-fg-subtle">
                        Belum ada hint kredensial tersimpan.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {hintEntries.map(([key, masked]) => (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-bg-muted px-3 py-2 text-xs"
                          >
                            <span className="font-mono text-[11px] text-fg-muted shrink-0">
                              {key}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-fg truncate">
                              {masked}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Webhook URL */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                      <Webhook className="size-3.5 text-fg-subtle" />
                      <span>Webhook URL</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-muted px-3 py-2">
                      <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-fg select-all">
                        {config.webhook_url || "-"}
                      </code>
                      {config.webhook_url && (
                        <Button
                          type="button"
                          variant="neutral"
                          size="sm"
                          onClick={() => handleCopyWebhook(config.webhook_url, config.id)}
                          className="h-7 shrink-0 px-2.5 text-[11px]"
                        >
                          {copiedId === config.id ? (
                            <>
                              <Check className="size-3 text-success-text" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-fg-subtle">
                      Tempel URL ini pada pengaturan callback/webhook dashboard {providerLabel(config.provider)}.
                    </p>
                  </div>
                </div>

                {/* Card Footer / Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
                  <div className="text-[11px] text-fg-subtle">
                    {!config.is_active && !canActivate ? (
                      <span className="text-warning-text font-medium">
                        Lakukan Test Koneksi hingga Terverifikasi sebelum mengaktifkan konfigurasi ini.
                      </span>
                    ) : config.is_active ? (
                      <span className="text-success-text font-medium">
                        Sedang aktif menerima transaksi baru untuk {scopeLabel(config.scope)}.
                      </span>
                    ) : (
                      <span>Siap diaktifkan sebagai provider utama {scopeLabel(config.scope)}.</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      onClick={() => testMutation.mutate(config.id)}
                      disabled={isCardBusy}
                    >
                      <PlugZap className={cn("size-3.5", isTesting && "animate-pulse")} />
                      <span>{isTesting ? "Menguji..." : "Test Koneksi"}</span>
                    </Button>

                    {config.is_active ? (
                      <Button
                        type="button"
                        variant="neutral"
                        size="sm"
                        onClick={() => deactivateMutation.mutate(config.id)}
                        disabled={isCardBusy}
                      >
                        <PowerOff className="size-3.5" />
                        <span>{isDeactivating ? "Menonaktifkan..." : "Nonaktifkan"}</span>
                      </Button>
                    ) : (
                      <span
                        title={
                          !canActivate
                            ? "Jalankan Test Koneksi hingga status Terverifikasi sebelum mengaktifkan"
                            : "Aktifkan konfigurasi ini"
                        }
                      >
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => activateMutation.mutate(config.id)}
                          disabled={!canActivate || isCardBusy}
                        >
                          <Power className="size-3.5" />
                          <span>{isActivating ? "Mengaktifkan..." : "Aktifkan"}</span>
                        </Button>
                      </span>
                    )}

                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      onClick={() => openEditModal(config)}
                      disabled={isCardBusy}
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </Button>

                    <span
                      title={
                        config.is_active
                          ? "Nonaktifkan konfigurasi terlebih dahulu sebelum menghapus"
                          : "Hapus konfigurasi"
                      }
                    >
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setDeletingConfig(config)}
                        disabled={config.is_active || isCardBusy}
                      >
                        <Trash2 className="size-3.5" />
                        <span>Hapus</span>
                      </Button>
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface border border-border rounded-2xl p-6 w-full max-w-lg space-y-5 shadow-elevated my-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="text-base font-bold text-fg flex items-center gap-2">
                <CreditCard className="size-5 text-accent" />
                {editingConfig
                  ? "Edit Konfigurasi Payment Gateway"
                  : "Tambah Konfigurasi Payment Gateway"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup modal"
                className="p-1 rounded-md text-fg-muted hover:text-fg hover:bg-bg-muted transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {/* Config Name */}
              <Input
                label="Nama Konfigurasi *"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Contoh: Xendit Production SaaS"
              />

              {/* Scope & Provider */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-fg mb-1.5">
                    Scope {editingConfig && <span className="text-fg-subtle">(Terkunci)</span>}
                  </label>
                  <select
                    value={form.scope}
                    disabled={Boolean(editingConfig)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, scope: e.target.value as PaymentScope }))
                    }
                    className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-fg focus:border-brand-cobalt focus:outline-none focus:ring-2 focus:ring-brand-cobalt/10 disabled:bg-bg-muted disabled:text-fg-muted"
                  >
                    <option value="SAAS_BILLING">Tagihan SaaS (SAAS_BILLING)</option>
                    <option value="MERCHANT_PAYMENT">Pembayaran Tenant (MERCHANT_PAYMENT)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-fg mb-1.5">
                    Provider {editingConfig && <span className="text-fg-subtle">(Terkunci)</span>}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-bg-muted border border-border">
                    {(["XENDIT", "MIDTRANS"] as const).map((prov) => {
                      const selected = form.provider === prov;
                      return (
                        <button
                          key={prov}
                          type="button"
                          disabled={Boolean(editingConfig)}
                          onClick={() => setForm((prev) => ({ ...prev, provider: prov }))}
                          className={cn(
                            "h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed",
                            selected
                              ? "bg-brand-cobalt text-white shadow-card"
                              : "text-fg-muted hover:text-fg disabled:opacity-50"
                          )}
                        >
                          {providerLabel(prov)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Environment */}
              <div>
                <label className="block text-xs font-medium text-fg mb-1.5">Environment</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["SANDBOX", "PRODUCTION"] as const).map((env) => {
                    const selected = form.environment === env;
                    return (
                      <button
                        key={env}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, environment: env }))}
                        className={cn(
                          "py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
                          selected
                            ? env === "PRODUCTION"
                              ? "bg-accent-subtle border-accent text-accent"
                              : "bg-warning-subtle border-warning text-warning-text"
                            : "bg-surface border-border text-fg-muted hover:text-fg hover:bg-bg-muted"
                        )}
                      >
                        {env === "SANDBOX" ? "SANDBOX (Uji Coba)" : "PRODUCTION (Live)"}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Credentials Section */}
              <div className="pt-2 border-t border-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-fg">
                    Kredensial {providerLabel(form.provider)}
                  </span>
                  {editingConfig && (
                    <span className="text-[11px] text-fg-subtle">
                      Kosongkan jika tidak diubah
                    </span>
                  )}
                </div>

                {form.provider === "XENDIT" ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-fg mb-1.5">
                        Secret API Key {!editingConfig && "*"}
                      </label>
                      <div className="relative">
                        <input
                          type={showSecrets.secret_key ? "text" : "password"}
                          required={!editingConfig}
                          autoComplete="new-password"
                          value={form.secret_key}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, secret_key: e.target.value }))
                          }
                          placeholder={
                            editingConfig
                              ? EDIT_SECRET_PLACEHOLDER
                              : form.environment === "PRODUCTION"
                              ? "xnd_production_..."
                              : "xnd_development_..."
                          }
                          className="h-10 w-full rounded-xl border border-border bg-surface pl-3 pr-10 font-mono text-xs text-fg placeholder:font-sans placeholder:text-fg-subtle focus:border-brand-cobalt focus:outline-none focus:ring-2 focus:ring-brand-cobalt/10"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSecret("secret_key")}
                          aria-label="Tampilkan atau sembunyikan Secret API Key"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg cursor-pointer"
                        >
                          {showSecrets.secret_key ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {editingConfig?.credentials_hint?.secret_key && (
                        <p className="mt-1 text-[11px] text-fg-subtle font-mono">
                          Tersimpan: {editingConfig.credentials_hint.secret_key}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-fg mb-1.5">
                        Webhook Verification Token (x-callback-token)
                      </label>
                      <div className="relative">
                        <input
                          type={showSecrets.webhook_token ? "text" : "password"}
                          autoComplete="new-password"
                          value={form.webhook_token}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, webhook_token: e.target.value }))
                          }
                          placeholder={
                            editingConfig
                              ? EDIT_SECRET_PLACEHOLDER
                              : "Token verifikasi webhook Xendit"
                          }
                          className="h-10 w-full rounded-xl border border-border bg-surface pl-3 pr-10 font-mono text-xs text-fg placeholder:font-sans placeholder:text-fg-subtle focus:border-brand-cobalt focus:outline-none focus:ring-2 focus:ring-brand-cobalt/10"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSecret("webhook_token")}
                          aria-label="Tampilkan atau sembunyikan Webhook Token"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg cursor-pointer"
                        >
                          {showSecrets.webhook_token ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {editingConfig?.credentials_hint?.webhook_token && (
                        <p className="mt-1 text-[11px] text-fg-subtle font-mono">
                          Tersimpan: {editingConfig.credentials_hint.webhook_token}
                        </p>
                      )}
                    </div>

                    <Input
                      label="Public Key (Opsional)"
                      type="text"
                      value={form.public_key}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, public_key: e.target.value }))
                      }
                      placeholder={
                        editingConfig ? EDIT_SECRET_PLACEHOLDER : "xnd_public_..."
                      }
                      hint={
                        editingConfig?.credentials_hint?.public_key
                          ? `Tersimpan: ${editingConfig.credentials_hint.public_key}`
                          : undefined
                      }
                      className="font-mono placeholder:font-sans"
                    />
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-fg mb-1.5">
                        Server Key {!editingConfig && "*"}
                      </label>
                      <div className="relative">
                        <input
                          type={showSecrets.server_key ? "text" : "password"}
                          required={!editingConfig}
                          autoComplete="new-password"
                          value={form.server_key}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, server_key: e.target.value }))
                          }
                          placeholder={
                            editingConfig
                              ? EDIT_SECRET_PLACEHOLDER
                              : form.environment === "PRODUCTION"
                              ? "Mid-server-..."
                              : "SB-Mid-server-..."
                          }
                          className="h-10 w-full rounded-xl border border-border bg-surface pl-3 pr-10 font-mono text-xs text-fg placeholder:font-sans placeholder:text-fg-subtle focus:border-brand-cobalt focus:outline-none focus:ring-2 focus:ring-brand-cobalt/10"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSecret("server_key")}
                          aria-label="Tampilkan atau sembunyikan Server Key"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg cursor-pointer"
                        >
                          {showSecrets.server_key ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {editingConfig?.credentials_hint?.server_key && (
                        <p className="mt-1 text-[11px] text-fg-subtle font-mono">
                          Tersimpan: {editingConfig.credentials_hint.server_key}
                        </p>
                      )}
                    </div>

                    <Input
                      label="Client Key (Opsional)"
                      type="text"
                      value={form.client_key}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, client_key: e.target.value }))
                      }
                      placeholder={
                        editingConfig
                          ? EDIT_SECRET_PLACEHOLDER
                          : form.environment === "PRODUCTION"
                          ? "Mid-client-..."
                          : "SB-Mid-client-..."
                      }
                      hint={
                        editingConfig?.credentials_hint?.client_key
                          ? `Tersimpan: ${editingConfig.credentials_hint.client_key}`
                          : undefined
                      }
                      className="font-mono placeholder:font-sans"
                    />

                    <Input
                      label="Merchant ID (Opsional)"
                      type="text"
                      value={form.merchant_id}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, merchant_id: e.target.value }))
                      }
                      placeholder={editingConfig ? EDIT_SECRET_PLACEHOLDER : "Contoh: G123456789"}
                      hint={
                        editingConfig?.credentials_hint?.merchant_id
                          ? `Tersimpan: ${editingConfig.credentials_hint.merchant_id}`
                          : undefined
                      }
                      className="font-mono placeholder:font-sans"
                    />
                  </>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
                <Button type="button" variant="neutral" onClick={closeModal} disabled={isSaving}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={isSaving}>
                  {isSaving
                    ? "Menyimpan..."
                    : editingConfig
                    ? "Simpan Perubahan"
                    : "Simpan Konfigurasi"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingConfig && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl p-6 w-full max-w-sm space-y-4 shadow-elevated">
            <h2 className="text-sm font-bold text-fg">Hapus Konfigurasi Payment Gateway</h2>
            <p className="text-xs text-fg-muted leading-relaxed">
              Apakah Anda yakin ingin menghapus konfigurasi{" "}
              <span className="font-semibold text-fg">{deletingConfig.name}</span> (
              {providerLabel(deletingConfig.provider)} • {deletingConfig.environment})? Kredensial terenkripsi akan dihapus permanen.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="neutral"
                size="sm"
                onClick={() => setDeletingConfig(null)}
                disabled={deleteMutation.isPending}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => deleteMutation.mutate(deletingConfig.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? "Menghapus..." : "Hapus Konfigurasi"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
