'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { toast, toastApiError } from '@/components/ui/toaster'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import {
  getBusinessPaymentStatus,
  onboardXenditManagedAccount,
  refreshXenditAccountStatus,
} from '@/lib/api/endpoints/subscription'
import { createIdempotencyKey } from '@/lib/api/http'
import { useSessionStore } from '@/lib/auth/session-store'
import { queryKeys } from '@/lib/query/keys'
import { formatDateTimeId } from '@/lib/time'
import type { BusinessPaymentStatus, OnboardXenditManagedAccountRequest } from '@/lib/types/api'
import { cn } from '@/lib/utils/cn'

const XENDIT_DEFAULT_DASHBOARD_URL = 'https://dashboard.xendit.co'

const ONBOARDING_PROGRESS_STEPS = [
  { key: 'INVITED', label: 'Undangan Terkirim' },
  { key: 'REGISTERED', label: 'Registrasi' },
  { key: 'KYB', label: 'Verifikasi KYB' },
  { key: 'LIVE', label: 'LIVE' },
] as const

const IN_PROGRESS_STATUSES = new Set([
  'INVITED',
  'REGISTERED',
  'AWAITING_DOCS',
  'PENDING_VERIFICATION',
])

function maskSubAccountId(id: string): string {
  const trimmed = id.trim()
  if (trimmed.length <= 12) return trimmed
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`
}

function getProgressStepIndex(accountStatus: string): number {
  switch (accountStatus) {
    case 'INVITED':
      return 0
    case 'REGISTERED':
      return 1
    case 'AWAITING_DOCS':
    case 'PENDING_VERIFICATION':
      return 2
    case 'LIVE':
      return 3
    default:
      return 0
  }
}

function getAccountStatusLabel(accountStatus: string): string {
  switch (accountStatus) {
    case 'INVITED':
      return 'Undangan Terkirim'
    case 'REGISTERED':
      return 'Terdaftar'
    case 'AWAITING_DOCS':
      return 'Menunggu Dokumen KYB'
    case 'PENDING_VERIFICATION':
      return 'Sedang Diverifikasi Xendit'
    case 'LIVE':
      return 'Akun Xendit LIVE'
    case 'SUSPENDED':
      return 'Ditangguhkan'
    default:
      return accountStatus || 'Menunggu Aktivasi'
  }
}

function getStatusBadge(status: BusinessPaymentStatus) {
  const accountStatus = (status.xendit_account_status ?? '').toUpperCase()
  if (accountStatus === 'SUSPENDED') {
    return (
      <Badge tone="danger" icon={XCircle}>
        Akun Ditangguhkan
      </Badge>
    )
  }
  if (status.merchant_payment_mode === 'DISABLED') {
    return (
      <Badge tone="neutral" icon={XCircle}>
        Nonaktif
      </Badge>
    )
  }
  if (accountStatus === 'LIVE' || (status.dynamic_qris_enabled && !IN_PROGRESS_STATUSES.has(accountStatus))) {
    return (
      <Badge tone="success" icon={CheckCircle2}>
        Akun Xendit LIVE
      </Badge>
    )
  }
  if (status.xendit_sub_account_id) {
    return (
      <Badge tone="warning" icon={Clock}>
        {getAccountStatusLabel(accountStatus)}
      </Badge>
    )
  }
  if (status.can_self_onboard) {
    return (
      <Badge tone="info" icon={Sparkles}>
        Siap Dihubungkan
      </Badge>
    )
  }
  return (
    <Badge tone="warning" icon={Clock}>
      Belum Tersedia
    </Badge>
  )
}

export function PaymentSettingsPage() {
  const queryClient = useQueryClient()
  const business = useSessionStore((s) => s.business)

  const [emailOverride, setEmailOverride] = React.useState<string | null>(null)
  const [businessNameOverride, setBusinessNameOverride] = React.useState<string | null>(null)
  const email = emailOverride ?? business?.email ?? ''
  const businessName = businessNameOverride ?? business?.name ?? ''

  const onboardLockRef = React.useRef(false)
  const onboardKeyRef = React.useRef<string | null>(null)

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: queryKeys.paymentStatus(),
    queryFn: getBusinessPaymentStatus,
  })

  const onboardMut = useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: OnboardXenditManagedAccountRequest
      idempotencyKey: string
    }) => onboardXenditManagedAccount(body, idempotencyKey),
    onSuccess: (updated) => {
      onboardKeyRef.current = null
      queryClient.setQueryData(queryKeys.paymentStatus(), updated)
      void queryClient.invalidateQueries({ queryKey: queryKeys.paymentStatus() })
      toast.success('Sub-akun Xendit berhasil dibuat. Cek email undangan untuk melanjutkan verifikasi.')
    },
    onError: (err) => {
      toastApiError(err, 'Gagal mendaftarkan sub-akun Xendit')
    },
    onSettled: () => {
      onboardLockRef.current = false
    },
  })

  const refreshMut = useMutation({
    mutationFn: refreshXenditAccountStatus,
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.paymentStatus(), updated)
      void queryClient.invalidateQueries({ queryKey: queryKeys.paymentStatus() })
      toast.success('Status akun Xendit berhasil disinkronkan')
    },
    onError: (err) => {
      toastApiError(err, 'Gagal menyinkronkan status akun Xendit')
    },
  })

  const handleOnboard = (e: React.FormEvent) => {
    e.preventDefault()
    if (onboardLockRef.current || onboardMut.isPending) return

    const trimmedEmail = email.trim()
    const trimmedName = businessName.trim()
    if (!trimmedEmail) {
      toast.error('Email bisnis wajib diisi untuk menerima undangan Xendit')
      return
    }
    if (!trimmedName) {
      toast.error('Nama bisnis wajib diisi')
      return
    }

    onboardLockRef.current = true
    if (!onboardKeyRef.current) {
      onboardKeyRef.current = createIdempotencyKey('xendit-onboard')
    }
    onboardMut.mutate({
      body: {
        email: trimmedEmail,
        business_name: trimmedName,
      },
      idempotencyKey: onboardKeyRef.current,
    })
  }

  const handleRefresh = () => {
    if (refreshMut.isPending) return
    if (data?.xendit_sub_account_id) {
      refreshMut.mutate()
    } else {
      void refetch()
    }
  }

  const accountStatus = (data?.xendit_account_status ?? '').toUpperCase()
  const environment = (data?.active_merchant_environment ?? '').toUpperCase()
  const isSandbox = environment === 'SANDBOX'
  const hasSubAccount = Boolean(data?.xendit_sub_account_id)
  const dashboardUrl = data?.xendit_dashboard_url || XENDIT_DEFAULT_DASHBOARD_URL

  const isSuspended = accountStatus === 'SUSPENDED'
  const isDisabled = data?.merchant_payment_mode === 'DISABLED'
  const isUnlinkedSelfOnboard =
    Boolean(data) && !hasSubAccount && !isDisabled && Boolean(data?.can_self_onboard)
  const isOnboardingInProgress =
    Boolean(data) && hasSubAccount && !isDisabled && !isSuspended && IN_PROGRESS_STATUSES.has(accountStatus)
  const isLive =
    Boolean(data) &&
    hasSubAccount &&
    !isDisabled &&
    !isSuspended &&
    !isOnboardingInProgress &&
    (accountStatus === 'LIVE' || Boolean(data?.dynamic_qris_enabled))
  const isUnavailable = Boolean(data) && !isUnlinkedSelfOnboard && !isOnboardingInProgress && !isLive

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <PageHeader
        title="Pembayaran Digital & QRIS"
        description="Aktivasi sub-akun Xendit Managed dan kesiapan QRIS Dinamis untuk QR Menu Customer serta Kasir Android."
        action={
          <Button
            type="button"
            variant="neutral"
            size="sm"
            disabled={isFetching || refreshMut.isPending}
            onClick={handleRefresh}
          >
            <RefreshCw
              className={`size-4 ${isFetching || refreshMut.isPending ? 'animate-spin' : ''}`}
            />
            <span>Perbarui Status</span>
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-60 w-full rounded-xl" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        </div>
      ) : isError || !data ? (
        <Banner tone="danger" icon={AlertTriangle} title="Gagal memuat status pembayaran">
          <p>Status integrasi pembayaran tidak dapat diambil saat ini. Silakan coba lagi.</p>
          <div className="mt-2">
            <Button type="button" variant="neutral" size="sm" onClick={() => void refetch()}>
              Coba Lagi
            </Button>
          </div>
        </Banner>
      ) : (
        <>
          <Card>
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-5 text-accent" aria-hidden="true" />
                  <span>Akun Pembayaran Xendit xenPlatform</span>
                </CardTitle>
                <CardDescription>
                  Konfigurasi sub-akun Managed merchant dan kanal QRIS Dinamis bisnis Anda.
                </CardDescription>
              </div>
              {getStatusBadge(data)}
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              {/* Ringkasan Provider & Mode */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-bg p-3.5">
                  <div className="text-pos-xs text-fg-muted">Mode Pembayaran</div>
                  <div className="mt-1 text-pos-sm font-semibold text-fg">
                    {data.merchant_payment_mode === 'PLATFORM_MANAGED'
                      ? 'Dikelola Platform — Xendit xenPlatform'
                      : 'Nonaktif'}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-bg p-3.5">
                  <div className="text-pos-xs text-fg-muted">Provider & Environment</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-pos-sm font-semibold text-fg">
                      {data.active_merchant_provider
                        ? data.active_merchant_provider.toUpperCase()
                        : 'Belum dikonfigurasi'}
                    </span>
                    {environment ? (
                      <Badge tone={environment === 'PRODUCTION' ? 'success' : 'info'}>
                        {environment}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* ── STATE 1: Belum terhubung & bisa self-onboard ── */}
              {isUnlinkedSelfOnboard ? (
                <div className="space-y-5 rounded-xl border border-border bg-bg p-5">
                  <div className="space-y-1">
                    <h3 className="text-pos-base font-bold text-fg">
                      Aktifkan QRIS Dinamis dengan Sub-Akun Managed Xendit
                    </h3>
                    <p className="text-pos-sm text-fg-muted">
                      Hubungkan bisnis Anda ke Xendit secara mandiri dalam tiga langkah singkat.
                    </p>
                  </div>

                  <ol className="grid gap-3 md:grid-cols-3">
                    <li className="rounded-lg border border-border bg-surface p-3.5">
                      <div className="flex items-center gap-2 text-pos-xs font-bold text-accent">
                        <span className="flex size-5 items-center justify-center rounded-full bg-accent-subtle">
                          1
                        </span>
                        <span>Buat akun Managed Xendit</span>
                      </div>
                      <p className="mt-1.5 text-pos-xs text-fg-muted">
                        Konfirmasi email dan nama bisnis di bawah untuk membuat sub-akun secara
                        otomatis.
                      </p>
                    </li>
                    <li className="rounded-lg border border-border bg-surface p-3.5">
                      <div className="flex items-center gap-2 text-pos-xs font-bold text-accent">
                        <span className="flex size-5 items-center justify-center rounded-full bg-accent-subtle">
                          2
                        </span>
                        <span>Cek email & verifikasi KYB</span>
                      </div>
                      <p className="mt-1.5 text-pos-xs text-fg-muted">
                        Buka email undangan dari Xendit lalu lengkapi verifikasi KYB di Dashboard
                        Xendit.
                      </p>
                    </li>
                    <li className="rounded-lg border border-border bg-surface p-3.5">
                      <div className="flex items-center gap-2 text-pos-xs font-bold text-accent">
                        <span className="flex size-5 items-center justify-center rounded-full bg-accent-subtle">
                          3
                        </span>
                        <span>QRIS Dinamis langsung aktif</span>
                      </div>
                      <p className="mt-1.5 text-pos-xs text-fg-muted">
                        Setelah verifikasi selesai, QR Menu Customer dan Kasir Android otomatis siap
                        menerima QRIS.
                      </p>
                    </li>
                  </ol>

                  <form onSubmit={handleOnboard} className="space-y-4 border-t border-border pt-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="xendit-onboard-email"
                          className="flex items-center gap-1.5 text-pos-xs font-semibold text-fg"
                        >
                          <Mail className="size-3.5 text-fg-muted" aria-hidden="true" />
                          <span>Email Undangan Xendit</span>
                        </label>
                        <Input
                          id="xendit-onboard-email"
                          type="email"
                          required
                          placeholder="owner@bisnisanda.id"
                          value={email}
                          disabled={onboardMut.isPending}
                          onChange={(e) => {
                            onboardKeyRef.current = null
                            setEmailOverride(e.target.value)
                          }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="xendit-onboard-business-name"
                          className="flex items-center gap-1.5 text-pos-xs font-semibold text-fg"
                        >
                          <Building2 className="size-3.5 text-fg-muted" aria-hidden="true" />
                          <span>Nama Bisnis</span>
                        </label>
                        <Input
                          id="xendit-onboard-business-name"
                          type="text"
                          required
                          placeholder="Nama usaha Anda"
                          value={businessName}
                          disabled={onboardMut.isPending}
                          onChange={(e) => {
                            onboardKeyRef.current = null
                            setBusinessNameOverride(e.target.value)
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-pos-xs text-fg-muted">
                        Undangan aktivasi akan dikirim ke email di atas oleh Xendit.
                      </p>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={onboardMut.isPending || !email.trim() || !businessName.trim()}
                      >
                        <Sparkles className="size-4" aria-hidden="true" />
                        <span>
                          {onboardMut.isPending
                            ? 'Mendaftarkan ke Xendit…'
                            : 'Daftarkan & Hubungkan ke Xendit'}
                        </span>
                      </Button>
                    </div>
                  </form>
                </div>
              ) : null}

              {/* ── STATE 2: Onboarding sedang berjalan ── */}
              {isOnboardingInProgress ? (
                <div className="space-y-5 rounded-xl border border-border bg-bg p-5">
                  <div className="space-y-1">
                    <h3 className="text-pos-base font-bold text-fg">
                      Proses Verifikasi Akun Xendit Sedang Berjalan
                    </h3>
                    <p className="text-pos-sm text-fg-muted">
                      Selesaikan pendaftaran dan unggah dokumen KYB melalui Dashboard Xendit agar
                      akun mencapai status LIVE.
                    </p>
                  </div>

                  {/* Stepper 4 tahap */}
                  {(() => {
                    const currentIdx = getProgressStepIndex(accountStatus)
                    return (
                      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {ONBOARDING_PROGRESS_STEPS.map((step, idx) => {
                          const completed = idx < currentIdx
                          const current = idx === currentIdx
                          return (
                            <li
                              key={step.key}
                              className={cn(
                                'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-pos-xs font-semibold',
                                completed
                                  ? 'border-success-text/30 bg-success-subtle text-success-text'
                                  : current
                                    ? 'border-accent bg-accent-subtle text-accent'
                                    : 'border-border bg-surface text-fg-muted',
                              )}
                            >
                              <span
                                className={cn(
                                  'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                                  completed
                                    ? 'bg-success-text text-white'
                                    : current
                                      ? 'bg-accent text-white'
                                      : 'bg-bg-muted text-fg-muted',
                                )}
                              >
                                {completed ? <Check className="size-3" /> : idx + 1}
                              </span>
                              <span className="leading-tight">{step.label}</span>
                            </li>
                          )
                        })}
                      </ol>
                    )
                  })()}

                  {/* Detail Sub-Akun */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">ID Sub-Akun Xendit</div>
                      <div className="mt-1 font-mono text-pos-sm font-semibold text-fg">
                        {data.xendit_sub_account_id
                          ? maskSubAccountId(data.xendit_sub_account_id)
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">Email Undangan</div>
                      <div className="mt-1 text-pos-sm font-semibold text-fg">
                        {data.xendit_account_email || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">Undangan Dikirim</div>
                      <div className="mt-1 text-pos-xs font-medium text-fg">
                        {data.xendit_invited_at ? formatDateTimeId(data.xendit_invited_at) : '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">Sinkronisasi Terakhir</div>
                      <div className="mt-1 text-pos-xs font-medium text-fg">
                        {data.xendit_synced_at ? formatDateTimeId(data.xendit_synced_at) : '—'}
                      </div>
                    </div>
                  </div>

                  {isSandbox ? (
                    <Banner tone="info" icon={Info} title="Mode SANDBOX Aktif">
                      Pada environment <strong>SANDBOX</strong>, QRIS Dinamis sudah dapat langsung
                      diuji coba meskipun status akun belum LIVE. Pada environment{' '}
                      <strong>PRODUCTION</strong>, akun wajib mencapai status <strong>LIVE</strong>{' '}
                      terlebih dahulu.
                    </Banner>
                  ) : (
                    <Banner tone="warning" icon={Clock} title="Menunggu Verifikasi LIVE">
                      Pada environment <strong>PRODUCTION</strong>, QRIS Dinamis akan aktif otomatis
                      segera setelah verifikasi KYB di Xendit mencapai status <strong>LIVE</strong>.
                    </Banner>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={dashboardUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ variant: 'primary' })}
                    >
                      <span>Lanjutkan Pendaftaran di Xendit</span>
                      <ExternalLink className="size-4" aria-hidden="true" />
                    </a>
                    <Button
                      type="button"
                      variant="neutral"
                      disabled={refreshMut.isPending}
                      onClick={() => refreshMut.mutate()}
                    >
                      <RefreshCw
                        className={`size-4 ${refreshMut.isPending ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{refreshMut.isPending ? 'Memeriksa…' : 'Cek Status Terbaru'}</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* ── STATE 3: LIVE ── */}
              {isLive ? (
                <div className="space-y-4 rounded-xl border border-success-text/30 bg-success-subtle/30 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="size-5 text-success-text" aria-hidden="true" />
                      <h3 className="text-pos-base font-bold text-fg">
                        Sub-Akun Xendit Terverifikasi & Siap Menerima QRIS Dinamis
                      </h3>
                    </div>
                    <Badge tone="success" icon={CheckCircle2}>
                      Akun Xendit LIVE
                    </Badge>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">ID Sub-Akun</div>
                      <div className="mt-1 font-mono text-pos-sm font-semibold text-fg">
                        {data.xendit_sub_account_id
                          ? maskSubAccountId(data.xendit_sub_account_id)
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">Email Akun Xendit</div>
                      <div className="mt-1 text-pos-sm font-semibold text-fg">
                        {data.xendit_account_email || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-3">
                      <div className="text-pos-xs text-fg-muted">Sinkronisasi Terakhir</div>
                      <div className="mt-1 text-pos-xs font-medium text-fg">
                        {data.xendit_synced_at ? formatDateTimeId(data.xendit_synced_at) : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={dashboardUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ variant: 'primary' })}
                    >
                      <span>Buka Dashboard Xendit</span>
                      <ExternalLink className="size-4" aria-hidden="true" />
                    </a>
                    <Button
                      type="button"
                      variant="neutral"
                      disabled={refreshMut.isPending}
                      onClick={() => refreshMut.mutate()}
                    >
                      <RefreshCw
                        className={`size-4 ${refreshMut.isPending ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{refreshMut.isPending ? 'Menyinkronkan…' : 'Sinkronkan Status'}</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* ── STATE 4: SUSPENDED / DISABLED / Gateway Platform tidak aktif ── */}
              {isUnavailable ? (
                <div className="space-y-4">
                  <Banner
                    tone={isSuspended ? 'danger' : 'warning'}
                    icon={AlertTriangle}
                    title={
                      isSuspended
                        ? 'Akun Xendit Ditangguhkan (SUSPENDED)'
                        : isDisabled
                          ? 'Pembayaran QRIS Dinamis Dinonaktifkan'
                          : 'Onboarding Xendit Belum Tersedia'
                    }
                  >
                    {data.missing_sub_account_reason ? (
                      <p className="font-medium">{data.missing_sub_account_reason}</p>
                    ) : null}
                    <p className="mt-1">
                      {isSuspended
                        ? 'Sub-akun Xendit bisnis Anda sedang ditangguhkan sehingga transaksi QRIS Dinamis dihentikan sementara. Periksa Dashboard Xendit atau hubungi tim dukungan Godinov untuk pemulihan.'
                        : isDisabled
                          ? 'Mode pembayaran digital bisnis ini sedang dinonaktifkan oleh pengelola platform. Hubungi tim Godinov untuk mengaktifkan kembali pembayaran digital.'
                          : 'Gateway pembayaran Xendit pada platform belum aktif atau belum mendukung pendaftaran mandiri saat ini. Hubungi tim Godinov agar gateway platform diaktifkan.'}
                    </p>
                  </Banner>

                  {hasSubAccount ? (
                    <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <div className="text-pos-xs text-fg-muted">ID Sub-Akun</div>
                          <div className="mt-0.5 font-mono text-pos-sm font-semibold text-fg">
                            {maskSubAccountId(data.xendit_sub_account_id!)}
                          </div>
                        </div>
                        <div>
                          <div className="text-pos-xs text-fg-muted">Email Akun Xendit</div>
                          <div className="mt-0.5 text-pos-sm font-semibold text-fg">
                            {data.xendit_account_email || '—'}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <a
                          href={dashboardUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonVariants({ variant: 'neutral', size: 'sm' })}
                        >
                          <span>Buka Dashboard Xendit</span>
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                        <Button
                          type="button"
                          variant="neutral"
                          size="sm"
                          disabled={refreshMut.isPending}
                          onClick={() => refreshMut.mutate()}
                        >
                          <RefreshCw
                            className={`size-3.5 ${refreshMut.isPending ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>Cek Status Terbaru</span>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <QrCode className="size-4.5 text-accent" aria-hidden="true" />
                  <span>Dampak ke QR Menu Customer</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-pos-sm text-fg-muted">
                <p>
                  {data.dynamic_qris_enabled
                    ? 'Pelanggan yang memesan dari QR Meja dapat langsung membayar dengan QRIS Dinamis sesuai nominal order dan status pembayaran terverifikasi otomatis.'
                    : 'QRIS Dinamis otomatis belum aktif pada QR Menu Customer. Pastikan opsi Bayar di Kasir tetap aktif di pengaturan QR Meja agar pelanggan tetap bisa memesan.'}
                </p>
                <div>
                  <Link
                    href="/admin/outlets"
                    className="text-pos-xs font-semibold text-accent hover:underline"
                  >
                    Kelola Pengaturan Outlet & QR Meja →
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Smartphone className="size-4.5 text-accent" aria-hidden="true" />
                  <span>Dampak ke Kasir Android</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-pos-sm text-fg-muted">
                <p>
                  {data.dynamic_qris_enabled
                    ? 'Saat perangkat online, kasir dapat membuat QRIS Dinamis otomatis per transaksi dengan konfirmasi real-time. Saat offline, kasir otomatis beralih ke mode tunai atau QRIS manual agar operasional tetap lancar.'
                    : 'Kasir Android tetap dapat melayani transaksi secara penuh menggunakan pembayaran tunai dan QRIS manual/statis. Begitu sub-akun aktif, QRIS Dinamis otomatis langsung tersedia saat online.'}
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
