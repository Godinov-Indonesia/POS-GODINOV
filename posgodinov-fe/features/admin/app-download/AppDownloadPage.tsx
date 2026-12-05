'use client'

import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  MonitorSmartphone,
  ShieldAlert,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { BASE_URL } from '@/lib/api/http'
import { cn } from '@/lib/utils/cn'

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
  // BE wraps in { data: ... }
  return (json.data ?? json) as PublicLandingData
}

type AppAccent = 'cobalt' | 'teal'

const ACCENT: Record<
  AppAccent,
  {
    bar: string
    header: string
    icon: string
    iconText: string
    bullet: string
    button: string
  }
> = {
  cobalt: {
    bar: 'bg-[#004AC6]',
    header: 'border-brand-cobalt/15 bg-brand-cobalt/[0.055]',
    icon: 'bg-[#004AC6] text-white',
    iconText: 'text-brand-cobalt',
    bullet: 'text-brand-cobalt',
    button: 'bg-[#004AC6] text-white hover:bg-[#003EA8]',
  },
  teal: {
    bar: 'bg-[#007B71]',
    header: 'border-brand-teal/15 bg-brand-teal/[0.055]',
    icon: 'bg-[#007B71] text-white',
    iconText: 'text-brand-teal',
    bullet: 'text-brand-teal',
    button: 'bg-[#007B71] text-white hover:bg-[#00665E]',
  },
}

const INSTALL_STEPS = [
  {
    title: 'Unduh APK',
    description: 'Pilih aplikasi sesuai perangkat: POS untuk kasir, SO untuk stock opname.',
  },
  {
    title: 'Izinkan sumber tidak dikenal',
    description:
      'Buka Pengaturan → Keamanan, lalu aktifkan "Instal aplikasi dari sumber tidak dikenal".',
  },
  {
    title: 'Buka file APK',
    description: 'Cari file unduhan di folder Downloads, lalu ketuk untuk memulai instalasi.',
  },
  {
    title: 'Selesaikan instalasi',
    description: 'Ikuti instruksi Android sampai aplikasi muncul di layar utama.',
  },
  {
    title: 'Login & tautkan perangkat',
    description:
      'Masuk dengan PIN staf. Untuk godinov [POS], siapkan Key App, Serial Business, dan Serial Outlet.',
  },
]

export function AppDownloadPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['public-landing-apk'],
    queryFn: fetchPublicLanding,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  const posUrl = data?.settings?.apk_pos_url ?? ''
  const soUrl = data?.settings?.apk_so_url ?? ''

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <PageHeader
        title="Unduh Aplikasi"
        description="Pasang aplikasi Android untuk kasir dan stock opname langsung dari perangkat outlet."
        action={
          <Badge tone="neutral" icon={Smartphone}>
            Android
          </Badge>
        }
      />

      <Banner tone="warning" icon={ShieldAlert} title="Aplikasi masih berupa APK">
        Kedua aplikasi belum tersedia di Google Play Store. Aktifkan izin{' '}
        <em>&quot;Instal aplikasi dari sumber tidak dikenal&quot;</em> sebelum memasang APK di
        perangkat Android.
      </Banner>

      <div className="grid gap-4 md:grid-cols-2">
        <DownloadAppCard
          accent="cobalt"
          icon={MonitorSmartphone}
          name="godinov [POS]"
          subtitle={'Kasir Tablet 10" & Handheld'}
          description="Aplikasi kasir untuk memproses transaksi, promo, cetak struk, dan sinkronisasi stok outlet."
          features={[
            'Transaksi penjualan, promo & paket bundling',
            'Cetak struk thermal & mode offline',
            'Sinkronisasi shift, stok, dan laporan',
          ]}
          url={posUrl}
          loading={isLoading}
          buttonLabel="Unduh APK godinov [POS]"
          footnote="Untuk tablet kasir 10 inci dan perangkat handheld."
        />

        <DownloadAppCard
          accent="teal"
          icon={ClipboardCheck}
          name="godinov [SO]"
          subtitle="Stock Opname Smartphone"
          description="Aplikasi penghitungan stok fisik untuk tim gudang dan kontrol inventaris per outlet."
          features={[
            'Penghitungan stok fisik (blind counting)',
            'Kontrol bahan baku per outlet',
            'Kirim hasil hitung langsung ke admin',
          ]}
          url={soUrl}
          loading={isLoading}
          buttonLabel="Unduh APK godinov [SO]"
          footnote="Untuk smartphone staf gudang dan tim inventaris."
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Panduan Instalasi APK</CardTitle>
          <CardDescription>
            Lakukan sekali di setiap perangkat Android yang akan dipakai outlet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-3 sm:grid-cols-2">
            {INSTALL_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex gap-3 rounded-lg border border-border bg-bg-muted/50 p-3"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface text-pos-xs font-bold text-fg shadow-card">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-pos-sm font-semibold text-fg">{step.title}</span>
                  <span className="mt-0.5 block text-pos-xs leading-relaxed text-fg-muted">
                    {step.description}
                  </span>
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-surface-subtle px-3 py-2.5 text-pos-xs text-fg-muted">
            <span>Butuh Serial Business &amp; Serial Outlet?</span>
            <Link href="/admin/outlets" className="font-semibold text-accent hover:underline">
              Buka Info Pemasangan →
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function DownloadAppCard({
  accent,
  icon: Icon,
  name,
  subtitle,
  description,
  features,
  url,
  loading,
  buttonLabel,
  footnote,
}: {
  accent: AppAccent
  icon: LucideIcon
  name: string
  subtitle: string
  description: string
  features: string[]
  url: string
  loading: boolean
  buttonLabel: string
  footnote: string
}) {
  const tone = ACCENT[accent]

  return (
    <Card className="flex flex-col overflow-hidden">
      <span className={cn('h-1 w-full shrink-0', tone.bar)} aria-hidden="true" />

      <CardHeader className={cn('border-b', tone.header)}>
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-2xl shadow-card',
              tone.icon,
            )}
          >
            <Icon className="size-5.5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{name}</CardTitle>
              <Badge tone="neutral" icon={Smartphone}>
                Android
              </Badge>
            </div>
            <CardDescription className={cn('font-medium', tone.iconText)}>{subtitle}</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4 pt-4">
        <p className="text-pos-sm leading-relaxed text-fg-muted">{description}</p>

        <ul className="flex flex-col gap-2">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-pos-sm text-fg">
              <CheckCircle2
                className={cn('mt-0.5 size-4 shrink-0', tone.bullet)}
                aria-hidden="true"
              />
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-col gap-2 pt-1">
          {loading ? (
            <Skeleton className="h-12 w-full rounded-lg" />
          ) : url ? (
            <a
              href={url}
              download
              className={cn(
                buttonVariants({ variant: 'primary', size: 'md', block: true }),
                tone.button,
              )}
            >
              <Download className="size-4" aria-hidden="true" />
              {buttonLabel}
            </a>
          ) : (
            <Banner tone="warning" icon={ShieldAlert}>
              Link unduhan belum dikonfigurasi. Hubungi admin untuk memperbarui URL APK.
            </Banner>
          )}

          <p className="text-center text-pos-xs text-fg-subtle">{footnote}</p>
        </div>
      </CardContent>
    </Card>
  )
}
