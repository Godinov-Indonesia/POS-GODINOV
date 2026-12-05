'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  Info,
  KeyRound,
  Link2,
  Lock,
  MonitorSmartphone,
  RefreshCw,
  ShieldAlert,
  Wifi,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Select } from '@/components/ui/input'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import {
  getBusinessPosCredentials,
  type PosCredentialItem,
} from '@/lib/api/endpoints/pos-credentials'
import { BASE_URL } from '@/lib/api/http'
import { useSessionStore } from '@/lib/auth/session-store'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils/cn'

export function useBusinessPosCredentials() {
  return useQuery({
    queryKey: queryKeys.posCredentials(),
    queryFn: getBusinessPosCredentials,
    staleTime: 60_000,
    retry: 1,
  })
}

type PublicLandingData = {
  settings?: {
    apk_pos_url?: string
    apk_so_url?: string
  }
}

async function fetchPublicLanding(): Promise<PublicLandingData> {
  const res = await fetch(`${BASE_URL}/v1/public/landing-page`, { cache: 'no-store' })
  if (!res.ok) throw new Error('Gagal memuat data')
  const json = await res.json()
  return (json.data ?? json) as PublicLandingData
}

/**
 * D-06 Info Pemasangan Perangkat — selaras alur Android POS native (`posgodinov-android`)
 * dan Stock Opname (`posgodinov-so`):
 * 1. Unduh & Instal APK (Android 7.0+ / minSdk 24)
 * 2. Aktivasi Lisensi (`Key App`: Serial Key 8–24 karakter + Uji Koneksi)
 * 3. Tautkan Perangkat (`Serial Business` + `Serial Outlet` + `Password Business`)
 * 4. Welcome Sync & Login Kasir (PIN 4–6 digit + Kas Awal)
 */
export function ProvisioningCard({ outletId }: { outletId: string }) {
  const { data: outlets, isPending } = useOutlets()
  const business = useSessionStore((s) => s.business)
  const outlet = outlets?.find((o) => o.id === outletId)

  const { data: landingData, isLoading: isApkLoading } = useQuery({
    queryKey: ['public-landing-apk'],
    queryFn: fetchPublicLanding,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  const {
    data: credentialsData,
    isPending: isCredsPending,
    error: credsError,
  } = useBusinessPosCredentials()

  const credentials = credentialsData?.credentials ?? []
  const primaryCode = credentialsData?.primary_code ?? ''
  const [selectedCredId, setSelectedCredId] = React.useState<string>('')

  const activeCredential =
    (selectedCredId ? credentials.find((c) => c.id === selectedCredId) : undefined) ??
    (primaryCode ? credentials.find((c) => c.code === primaryCode) : undefined) ??
    credentials[0] ??
    null

  const activeKeyCode = activeCredential?.code || primaryCode || ''

  const posUrl = landingData?.settings?.apk_pos_url ?? ''
  const soUrl = landingData?.settings?.apk_so_url ?? ''
  const serialBusiness = business?.serial_business ?? '—'
  const serialOutlet = outlet?.serial_tenant || outlet?.serial_outlet || '—'

  if (isPending) return <Skeleton className="h-72 w-full max-w-4xl" />

  if (!outlet) {
    return (
      <Banner tone="danger">
        Outlet <span className="font-mono">{outletId}</span> tidak ditemukan pada bisnis ini.
      </Banner>
    )
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/outlets"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Outlet
        </Link>

        <PageHeader
          title="Info Pemasangan Perangkat"
          description={`Panduan instalasi dan kredensial penautan untuk outlet ${outlet.name}.`}
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge tone="neutral" className="font-mono">
                ID Outlet: {outlet.id}
              </Badge>
              <Link
                href="/admin/unduh-app"
                className={cn(buttonVariants({ variant: 'neutral', size: 'sm' }), 'gap-1.5')}
              >
                Unduh Aplikasi Kasir &amp; SO
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          }
        />
      </div>

      {/* Ringkasan Kredensial Cepat — Key App (Langkah 2) & Serial Penautan (Langkah 3) */}
      <Card data-tour="provisioning-credentials" className="border-accent/30 bg-accent-subtle/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Link2 className="size-5 text-accent" aria-hidden="true" />
              Kredensial Penautan Perangkat
            </CardTitle>
            <Badge tone="info">Dipakai di Langkah 2 &amp; 3</Badge>
          </div>
          <CardDescription>
            Salin <strong>Key App</strong> (Langkah 2), lalu masukkan{' '}
            <strong>Serial Business</strong>, <strong>Serial Outlet</strong>, dan kata sandi akun
            pemilik bisnis pada layar <strong>Tautkan Perangkat</strong> (Langkah 3).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <CopyRow label="Serial Business" value={serialBusiness} />
            <CopyRow label="Serial Outlet" value={serialOutlet} />
            <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-pos-xs text-fg-muted">Password Business</span>
                <span className="text-pos-sm font-medium text-fg">Kata sandi login akun ini</span>
              </div>
              <Lock className="ml-auto size-4 shrink-0 text-fg-subtle" aria-hidden="true" />
            </div>
          </div>

          <KeyAppCredentialBox
            loading={isCredsPending}
            error={credsError}
            credentials={credentials}
            activeCredential={activeCredential}
            activeKeyCode={activeKeyCode}
            onSelectCredential={setSelectedCredId}
          />
        </CardContent>
      </Card>

      {/* Stepper 4 Langkah Pemasangan sesuai UI Android */}
      <div className="flex flex-col gap-4">
        {/* Langkah 1: Unduh & Instal APK */}
        <StepCard
          step={1}
          title="Unduh & Instal Aplikasi Android"
          description="Pilih aplikasi sesuai peran terminal (Android 7.0 / API 24 ke atas)."
        >
          <div data-tour="provisioning-apk-downloads" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ApkAppCard
              icon={MonitorSmartphone}
              iconWrapClass="bg-accent-subtle text-accent"
              title="App Kasir (POS)"
              subtitle="Tablet & HP meja kasir"
              bullets={[
                'Transaksi kasir, promo & paket bundling',
                'Cetak struk thermal & mode offline',
                'Sinkronisasi shift & stok otomatis',
              ]}
              url={posUrl}
              loading={isApkLoading}
              buttonLabel="Unduh APK Kasir"
              buttonVariant="primary"
            />

            <ApkAppCard
              icon={ClipboardCheck}
              iconWrapClass="bg-success-subtle text-success-text"
              title="App Stock Opname (SO)"
              subtitle="Staff gudang & inventaris"
              bullets={[
                'Hitung stok fisik (blind opname)',
                'Kontrol bahan baku per outlet',
                'Kirim hitungan langsung ke admin',
              ]}
              url={soUrl}
              loading={isApkLoading}
              buttonLabel="Unduh APK Stock Opname"
              buttonVariant="neutral"
            />
          </div>

          <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-border bg-bg-muted p-3 text-pos-xs text-fg-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <p>
              <strong>Izin Instalasi APK:</strong> Karena aplikasi berformat APK di luar Play Store,
              aktifkan izin <em>&quot;Instal aplikasi dari sumber tidak dikenal&quot;</em> di{' '}
              <strong>Pengaturan → Keamanan</strong> perangkat Android Anda.
            </p>
          </div>
        </StepCard>

        {/* Langkah 2: Aktivasi Lisensi Key App (Khusus POS Kasir Android) */}
        <StepCard
          step={2}
          title="Aktivasi Lisensi Terminal (Key App)"
          badge={<Badge tone="info">Khusus App Kasir</Badge>}
          description="Muncul satu kali saat App Kasir pertama kali dibuka sebelum penautan outlet."
        >
          <div className="mb-3">
            <KeyAppCredentialBox
              loading={isCredsPending}
              error={credsError}
              credentials={credentials}
              activeCredential={activeCredential}
              activeKeyCode={activeKeyCode}
              onSelectCredential={setSelectedCredId}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-muted p-3 text-pos-xs">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-fg">Masukkan Serial Key (8–24 karakter)</span>
                <span className="text-fg-muted">
                  Salin <strong>Key App</strong> di atas, lalu tekan tombol <strong>Tempel</strong>{' '}
                  pada layar aktivasi di aplikasi kasir dan tekan <strong>Verifikasi</strong>.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-muted p-3 text-pos-xs">
              <Wifi className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-fg">Uji Koneksi Server</span>
                <span className="text-fg-muted">
                  Gunakan tombol <strong>Uji Koneksi</strong> di pojok kanan atas layar Android untuk
                  memastikan jaringan menjangkau server sebelum verifikasi.
                </span>
              </div>
            </div>
          </div>
          <p className="mt-2 text-pos-xs text-fg-subtle">
            Catatan: App Stock Opname (SO) tidak memerlukan Serial Key dan langsung masuk ke Langkah 3.
          </p>
        </StepCard>

        {/* Langkah 3: Tautkan Perangkat */}
        <StepCard
          step={3}
          title="Tautkan Perangkat ke Outlet"
          description={`Isi kartu Tautkan Perangkat di Android untuk mengikat terminal secara permanen ke ${outlet.name}.`}
        >
          <ol className="list-decimal space-y-1.5 pl-4 text-pos-sm text-fg-muted">
            <li>
              Isi <strong className="text-fg">Serial Business</strong> (<span className="font-mono text-fg">{serialBusiness}</span>).
            </li>
            <li>
              Isi <strong className="text-fg">Serial Outlet</strong> (<span className="font-mono text-fg">{serialOutlet}</span>).
            </li>
            <li>
              Masukkan <strong className="text-fg">Password Business</strong> (kata sandi pemilik bisnis) lalu tekan{' '}
              <strong className="text-fg">Tautkan</strong>.
            </li>
          </ol>
        </StepCard>

        {/* Langkah 4: Welcome Sync & Login Kasir */}
        <StepCard
          step={4}
          title="Sinkronisasi Awal, Login Kasir & Buka Shift"
          description="Persiapan terakhir sebelum terminal siap menerima transaksi."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-muted p-3 text-pos-xs">
              <RefreshCw className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-fg">1. Welcome Sync Otomatis</span>
                <span className="text-fg-muted">
                  Setelah tertaut, aplikasi menarik data staf, kategori, produk, promo/paket, dan
                  konfigurasi outlet. Usap ke atas (<em>swipe up</em>) saat siap.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-muted p-3 text-pos-xs">
              <MonitorSmartphone className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-fg">2. Login PIN &amp; Kas Awal</span>
                <span className="text-fg-muted">
                  Pilih nama staf, masukkan <strong>PIN 4–6 digit</strong> (menu{' '}
                  <Link href="/admin/staff" className="text-accent underline">
                    Staff
                  </Link>
                  ), lalu isi nominal <strong>Kas Awal (Petty Cash)</strong> untuk membuka shift.
                </span>
              </div>
            </div>
          </div>
        </StepCard>
      </div>

      <Banner tone="warning" icon={ShieldAlert} title="Keamanan Perangkat Outlet">
        Pengikatan perangkat tersimpan permanen di instalasi APK dan memerlukan password pemilik
        bisnis. Pastikan hanya menautkan perangkat resmi yang berada di bawah pengawasan Anda.
      </Banner>
    </div>
  )
}

function StepCard({
  step,
  title,
  description,
  badge,
  children,
}: {
  step: number
  title: string
  description: string
  badge?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-pos-xs font-bold text-fg-inverse">
              {step}
            </span>
            <CardTitle>{title}</CardTitle>
          </div>
          {badge}
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function ApkAppCard({
  icon: Icon,
  iconWrapClass,
  title,
  subtitle,
  bullets,
  url,
  loading,
  buttonLabel,
  buttonVariant,
}: {
  icon: React.ComponentType<{ className?: string }>
  iconWrapClass: string
  title: string
  subtitle: string
  bullets: string[]
  url: string
  loading: boolean
  buttonLabel: string
  buttonVariant: 'primary' | 'neutral'
}) {
  return (
    <div className="flex flex-col justify-between rounded-lg border border-border bg-bg-muted p-4">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', iconWrapClass)}>
            <Icon className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-pos-sm font-semibold text-fg">{title}</h3>
            <p className="text-pos-xs text-fg-muted">{subtitle}</p>
          </div>
        </div>
        <ul className="space-y-1 pl-1 text-pos-xs text-fg-muted">
          {bullets.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <span className="size-1 shrink-0 rounded-full bg-fg-subtle" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        {loading ? (
          <Skeleton className="h-10 w-full" />
        ) : url ? (
          <a
            href={url}
            download
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: buttonVariant, size: 'sm', block: true }), 'gap-2')}
          >
            <Download className="size-4" aria-hidden="true" />
            {buttonLabel}
          </a>
        ) : (
          <span className="inline-block text-pos-xs italic text-fg-subtle">
            Link download belum dikonfigurasi.
          </span>
        )}
      </div>
    </div>
  )
}

function KeyAppCredentialBox({
  loading,
  error,
  credentials,
  activeCredential,
  activeKeyCode,
  onSelectCredential,
}: {
  loading: boolean
  error: unknown
  credentials: PosCredentialItem[]
  activeCredential: PosCredentialItem | null
  activeKeyCode: string
  onSelectCredential: (id: string) => void
}) {
  const [copied, setCopied] = React.useState(false)

  if (loading) {
    return <Skeleton className="h-20 w-full" />
  }

  if (error) {
    return (
      <Banner tone="warning">
        Gagal memuat Key App dari server. Silakan muat ulang halaman atau hubungi administrator
        platform.
      </Banner>
    )
  }

  if (!activeKeyCode) {
    return (
      <Banner tone="warning" icon={KeyRound} title="Belum ada Key App aktif">
        Bisnis ini belum memiliki lisensi Key App aktif untuk App Kasir. Hubungi administrator
        platform untuk menerbitkan Key App terlebih dahulu.
      </Banner>
    )
  }

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(activeKeyCode)
      setCopied(true)
      toast.success('Key App disalin')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Gagal menyalin Key App')
    }
  }

  const isGlobal = activeCredential?.scope === 'GLOBAL'
  const quotaText =
    activeCredential && typeof activeCredential.max_usage === 'number' && activeCredential.max_usage > 0
      ? `Kuota: ${activeCredential.usage_count}/${activeCredential.max_usage} perangkat`
      : activeCredential
        ? `Terpakai: ${activeCredential.usage_count}x (Tanpa batas)`
        : null
  const expiryText = activeCredential?.expires_at
    ? `Berlaku s/d ${new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(activeCredential.expires_at))}`
    : 'Tanpa kedaluwarsa'

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <KeyRound className="size-4 text-accent" aria-hidden="true" />
          <span className="text-pos-xs font-semibold text-fg-muted">
            Key App {activeCredential?.label ? `(${activeCredential.label})` : '(Lisensi Kasir)'}
          </span>
          <Badge tone={isGlobal ? 'neutral' : 'info'}>
            {isGlobal ? 'Global' : 'Khusus Bisnis'}
          </Badge>
        </div>

        {credentials.length > 1 ? (
          <Select
            aria-label="Pilih Key App"
            value={activeCredential?.id ?? ''}
            onChange={(e) => onSelectCredential(e.target.value)}
            className="h-9 w-auto min-w-44 text-pos-xs"
          >
            {credentials.map((cred) => (
              <option key={cred.id} value={cred.id}>
                {cred.label ? `${cred.label} — ` : ''}
                {cred.code} ({cred.scope === 'GLOBAL' ? 'Global' : 'Khusus Bisnis'})
              </option>
            ))}
          </Select>
        ) : null}
      </div>

      <div className="flex items-center gap-3 rounded-md border border-border bg-bg-muted px-3 py-2">
        <span className="truncate font-mono text-pos-md font-bold tracking-wide text-fg">
          {activeKeyCode}
        </span>
        <Button
          variant="neutral"
          size="sm"
          className="ml-auto shrink-0"
          onClick={copyKey}
          aria-label="Salin Key App"
        >
          {copied ? (
            <>
              <Check className="size-4 text-success-text" aria-hidden="true" />
              <span>Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="size-4" aria-hidden="true" />
              <span>Salin Key</span>
            </>
          )}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-pos-xs text-fg-muted">
        {quotaText ? <span>{quotaText}</span> : null}
        <span>{expiryText}</span>
        {activeCredential?.notes ? <span className="text-fg-subtle">{activeCredential.notes}</span> : null}
      </div>
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = React.useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success(`${label} disalin`)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard API butuh secure context; kegagalan di sini tidak fatal.
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-pos-xs text-fg-muted">{label}</span>
        <span className="truncate font-mono text-pos-md font-semibold text-fg">{value}</span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="ml-auto shrink-0"
        onClick={copy}
        aria-label={`Salin ${label}`}
      >
        {copied ? (
          <Check className="size-5 text-success-text" aria-hidden="true" />
        ) : (
          <Copy className="size-5" aria-hidden="true" />
        )}
      </Button>
    </div>
  )
}
