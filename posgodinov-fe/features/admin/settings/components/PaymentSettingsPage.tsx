'use client'

import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { getBusinessPaymentStatus } from '@/lib/api/endpoints/subscription'
import { queryKeys } from '@/lib/query/keys'
import type { BusinessPaymentStatus } from '@/lib/types/api'

function maskSubAccountId(id: string): string {
  const trimmed = id.trim()
  if (trimmed.length <= 12) return trimmed
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`
}

function getStatusBadge(status: BusinessPaymentStatus) {
  if (status.dynamic_qris_enabled) {
    return (
      <Badge tone="success" icon={CheckCircle2}>
        QRIS Dinamis Aktif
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
  return (
    <Badge tone="warning" icon={Clock}>
      Menunggu Aktivasi Sub-Akun
    </Badge>
  )
}

export function PaymentSettingsPage() {
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: queryKeys.paymentStatus(),
    queryFn: getBusinessPaymentStatus,
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <PageHeader
        title="Pembayaran Digital & QRIS"
        description="Status kesiapan QRIS Dinamis merchant yang dikelola platform untuk QR Menu Customer dan Kasir Android."
        action={
          <Button
            type="button"
            variant="neutral"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Perbarui Status</span>
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full rounded-xl" />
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
                  <span>Status Pembayaran Merchant</span>
                </CardTitle>
                <CardDescription>
                  Konfigurasi kanal pembayaran digital bisnis Anda di jaringan Godinov.
                </CardDescription>
              </div>
              {getStatusBadge(data)}
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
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
                    {data.active_merchant_environment ? (
                      <Badge
                        tone={
                          data.active_merchant_environment.toUpperCase() === 'PRODUCTION'
                            ? 'success'
                            : 'info'
                        }
                      >
                        {data.active_merchant_environment.toUpperCase()}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-bg p-3.5 sm:col-span-2">
                  <div className="text-pos-xs text-fg-muted">Xendit Sub-Account ID</div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-pos-sm font-semibold text-fg">
                      {data.xendit_sub_account_id
                        ? maskSubAccountId(data.xendit_sub_account_id)
                        : 'Belum terhubung'}
                    </span>
                    {data.xendit_sub_account_id ? (
                      <Badge tone="success" icon={CheckCircle2}>
                        Terhubung
                      </Badge>
                    ) : (
                      <Badge tone="warning" icon={Clock}>
                        Belum Aktif
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {!data.dynamic_qris_enabled ? (
                <Banner
                  tone="warning"
                  icon={AlertTriangle}
                  title={
                    data.merchant_payment_mode === 'DISABLED'
                      ? 'Pembayaran QRIS Dinamis Dinonaktifkan'
                      : 'Langkah Aktivasi Sub-Akun Diperlukan'
                  }
                >
                  {data.missing_sub_account_reason ? (
                    <p className="font-medium">{data.missing_sub_account_reason}</p>
                  ) : null}
                  <p className="mt-0.5">
                    Untuk mengaktifkan QRIS Dinamis otomatis, hubungi tim Godinov atau pengelola
                    platform (Landlord) agar Xendit sub-account bisnis Anda diprovisikan dan
                    diaktifkan.
                  </p>
                </Banner>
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
