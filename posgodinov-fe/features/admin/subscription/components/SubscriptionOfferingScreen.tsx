'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react'
import QRCode from 'qrcode'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { toastApiError } from '@/components/ui/toaster'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import {
  checkoutSubscription,
  getSubscription,
  getSubscriptionInvoice,
} from '@/lib/api/endpoints/subscription'
import { PosApiError } from '@/lib/api/errors'
import { createIdempotencyKey } from '@/lib/api/http'
import { formatIdr } from '@/lib/money'
import { queryKeys } from '@/lib/query/keys'
import type {
  CheckoutSubscriptionRequest,
  CheckoutSubscriptionResponse,
  SaaSPlan,
  SaaSPlanFeature,
} from '@/lib/types/api'

const FALLBACK_PLANS: SaaSPlan[] = [
  {
    id: 'plan_free',
    code: 'FREE',
    name: 'Starter',
    description: 'Paket gratis permanen untuk UMKM rintisan 1 outlet dengan kebutuhan kasir & stok dasar.',
    price_minor: 0,
    billing_cycle: 'LIFETIME',
    is_public: true,
    is_active: true,
    sort_order: 1,
    features: [
      { id: 'f1', plan_id: 'plan_free', feature_key: 'max_outlets', is_enabled: true, limit_value: 1 },
      { id: 'f2', plan_id: 'plan_free', feature_key: 'max_products', is_enabled: true, limit_value: 50 },
      { id: 'f3', plan_id: 'plan_free', feature_key: 'max_raw_materials', is_enabled: true, limit_value: 50 },
      { id: 'f4', plan_id: 'plan_free', feature_key: 'max_staff_per_outlet', is_enabled: true, limit_value: 2 },
      { id: 'f5', plan_id: 'plan_free', feature_key: 'history_days_limit', is_enabled: true, limit_value: 30 },
      { id: 'f6', plan_id: 'plan_free', feature_key: 'dual_stock_auto_unpack', is_enabled: true, limit_value: 0 },
      { id: 'f7', plan_id: 'plan_free', feature_key: 'no_ads', is_enabled: false, limit_value: 0 },
      { id: 'f8', plan_id: 'plan_free', feature_key: 'stock_opname_collaborative', is_enabled: false, limit_value: 0 },
      { id: 'f9', plan_id: 'plan_free', feature_key: 'promo_engine', is_enabled: false, limit_value: 0 },
      { id: 'f10', plan_id: 'plan_free', feature_key: 'custom_receipt', is_enabled: false, limit_value: 0 },
      { id: 'f11', plan_id: 'plan_free', feature_key: 'export_reports', is_enabled: false, limit_value: 0 },
      { id: 'f12', plan_id: 'plan_free', feature_key: 'staff_transfer', is_enabled: false, limit_value: 0 },
      { id: 'f13', plan_id: 'plan_free', feature_key: 'api_webhook_access', is_enabled: false, limit_value: 0 },
    ],
  },
  {
    id: 'plan_pro_monthly',
    code: 'PRO',
    name: 'Pro Growth Monthly',
    description: 'Solusi lengkap bisnis berkembang multi-outlet, multi-staf, kontrol stok, dan promo otomatis.',
    price_minor: 7900000,
    billing_cycle: 'MONTHLY',
    is_public: true,
    is_active: true,
    sort_order: 2,
    features: [
      { id: 'p1', plan_id: 'plan_pro_monthly', feature_key: 'max_outlets', is_enabled: true, limit_value: 5 },
      { id: 'p2', plan_id: 'plan_pro_monthly', feature_key: 'max_products', is_enabled: true, limit_value: -1 },
      { id: 'p3', plan_id: 'plan_pro_monthly', feature_key: 'max_raw_materials', is_enabled: true, limit_value: -1 },
      { id: 'p4', plan_id: 'plan_pro_monthly', feature_key: 'max_staff_per_outlet', is_enabled: true, limit_value: 10 },
      { id: 'p5', plan_id: 'plan_pro_monthly', feature_key: 'history_days_limit', is_enabled: true, limit_value: -1 },
      { id: 'p6', plan_id: 'plan_pro_monthly', feature_key: 'dual_stock_auto_unpack', is_enabled: true, limit_value: 0 },
      { id: 'p7', plan_id: 'plan_pro_monthly', feature_key: 'no_ads', is_enabled: true, limit_value: 0 },
      { id: 'p8', plan_id: 'plan_pro_monthly', feature_key: 'stock_opname_collaborative', is_enabled: true, limit_value: 0 },
      { id: 'p9', plan_id: 'plan_pro_monthly', feature_key: 'promo_engine', is_enabled: true, limit_value: 0 },
      { id: 'p10', plan_id: 'plan_pro_monthly', feature_key: 'custom_receipt', is_enabled: true, limit_value: 0 },
      { id: 'p11', plan_id: 'plan_pro_monthly', feature_key: 'export_reports', is_enabled: true, limit_value: 0 },
      { id: 'p12', plan_id: 'plan_pro_monthly', feature_key: 'staff_transfer', is_enabled: true, limit_value: 0 },
      { id: 'p13', plan_id: 'plan_pro_monthly', feature_key: 'api_webhook_access', is_enabled: false, limit_value: 0 },
    ],
  },
  {
    id: 'plan_pro_yearly',
    code: 'PRO',
    name: 'Pro Growth Yearly',
    description: 'Solusi lengkap bisnis berkembang multi-outlet, multi-staf, kontrol stok, dan promo otomatis.',
    price_minor: 88000000,
    billing_cycle: 'YEARLY',
    is_public: true,
    is_active: true,
    sort_order: 3,
    features: [
      { id: 'py1', plan_id: 'plan_pro_yearly', feature_key: 'max_outlets', is_enabled: true, limit_value: 5 },
      { id: 'py2', plan_id: 'plan_pro_yearly', feature_key: 'max_products', is_enabled: true, limit_value: -1 },
      { id: 'py3', plan_id: 'plan_pro_yearly', feature_key: 'max_raw_materials', is_enabled: true, limit_value: -1 },
      { id: 'py4', plan_id: 'plan_pro_yearly', feature_key: 'max_staff_per_outlet', is_enabled: true, limit_value: 10 },
      { id: 'py5', plan_id: 'plan_pro_yearly', feature_key: 'history_days_limit', is_enabled: true, limit_value: -1 },
      { id: 'py6', plan_id: 'plan_pro_yearly', feature_key: 'dual_stock_auto_unpack', is_enabled: true, limit_value: 0 },
      { id: 'py7', plan_id: 'plan_pro_yearly', feature_key: 'no_ads', is_enabled: true, limit_value: 0 },
      { id: 'py8', plan_id: 'plan_pro_yearly', feature_key: 'stock_opname_collaborative', is_enabled: true, limit_value: 0 },
      { id: 'py9', plan_id: 'plan_pro_yearly', feature_key: 'promo_engine', is_enabled: true, limit_value: 0 },
      { id: 'py10', plan_id: 'plan_pro_yearly', feature_key: 'custom_receipt', is_enabled: true, limit_value: 0 },
      { id: 'py11', plan_id: 'plan_pro_yearly', feature_key: 'export_reports', is_enabled: true, limit_value: 0 },
      { id: 'py12', plan_id: 'plan_pro_yearly', feature_key: 'staff_transfer', is_enabled: true, limit_value: 0 },
      { id: 'py13', plan_id: 'plan_pro_yearly', feature_key: 'api_webhook_access', is_enabled: false, limit_value: 0 },
    ],
  },
  {
    id: 'plan_enterprise',
    code: 'ENTERPRISE',
    name: 'Enterprise Monthly',
    description: 'Solusi tanpa batas kuota untuk jaringan franchise dan chain store yang butuh integrasi penuh.',
    price_minor: 0,
    billing_cycle: 'MONTHLY',
    is_public: true,
    is_active: true,
    sort_order: 4,
    features: [
      { id: 'e1', plan_id: 'plan_enterprise', feature_key: 'max_outlets', is_enabled: true, limit_value: -1 },
      { id: 'e2', plan_id: 'plan_enterprise', feature_key: 'max_products', is_enabled: true, limit_value: -1 },
      { id: 'e3', plan_id: 'plan_enterprise', feature_key: 'max_raw_materials', is_enabled: true, limit_value: -1 },
      { id: 'e4', plan_id: 'plan_enterprise', feature_key: 'max_staff_per_outlet', is_enabled: true, limit_value: -1 },
      { id: 'e5', plan_id: 'plan_enterprise', feature_key: 'history_days_limit', is_enabled: true, limit_value: -1 },
      { id: 'e6', plan_id: 'plan_enterprise', feature_key: 'dual_stock_auto_unpack', is_enabled: true, limit_value: 0 },
      { id: 'e7', plan_id: 'plan_enterprise', feature_key: 'no_ads', is_enabled: true, limit_value: 0 },
      { id: 'e8', plan_id: 'plan_enterprise', feature_key: 'stock_opname_collaborative', is_enabled: true, limit_value: 0 },
      { id: 'e9', plan_id: 'plan_enterprise', feature_key: 'promo_engine', is_enabled: true, limit_value: 0 },
      { id: 'e10', plan_id: 'plan_enterprise', feature_key: 'custom_receipt', is_enabled: true, limit_value: 0 },
      { id: 'e11', plan_id: 'plan_enterprise', feature_key: 'export_reports', is_enabled: true, limit_value: 0 },
      { id: 'e12', plan_id: 'plan_enterprise', feature_key: 'staff_transfer', is_enabled: true, limit_value: 0 },
      { id: 'e13', plan_id: 'plan_enterprise', feature_key: 'api_webhook_access', is_enabled: true, limit_value: 0 },
    ],
  },
  {
    id: 'plan_enterprise_yearly',
    code: 'ENTERPRISE',
    name: 'Enterprise Yearly',
    description: 'Solusi tanpa batas kuota untuk jaringan franchise dan chain store yang butuh integrasi penuh.',
    price_minor: 0,
    billing_cycle: 'YEARLY',
    is_public: true,
    is_active: true,
    sort_order: 5,
    features: [
      { id: 'ey1', plan_id: 'plan_enterprise_yearly', feature_key: 'max_outlets', is_enabled: true, limit_value: -1 },
      { id: 'ey2', plan_id: 'plan_enterprise_yearly', feature_key: 'max_products', is_enabled: true, limit_value: -1 },
      { id: 'ey3', plan_id: 'plan_enterprise_yearly', feature_key: 'max_raw_materials', is_enabled: true, limit_value: -1 },
      { id: 'ey4', plan_id: 'plan_enterprise_yearly', feature_key: 'max_staff_per_outlet', is_enabled: true, limit_value: -1 },
      { id: 'ey5', plan_id: 'plan_enterprise_yearly', feature_key: 'history_days_limit', is_enabled: true, limit_value: -1 },
      { id: 'ey6', plan_id: 'plan_enterprise_yearly', feature_key: 'dual_stock_auto_unpack', is_enabled: true, limit_value: 0 },
      { id: 'ey7', plan_id: 'plan_enterprise_yearly', feature_key: 'no_ads', is_enabled: true, limit_value: 0 },
      { id: 'ey8', plan_id: 'plan_enterprise_yearly', feature_key: 'stock_opname_collaborative', is_enabled: true, limit_value: 0 },
      { id: 'ey9', plan_id: 'plan_enterprise_yearly', feature_key: 'promo_engine', is_enabled: true, limit_value: 0 },
      { id: 'ey10', plan_id: 'plan_enterprise_yearly', feature_key: 'custom_receipt', is_enabled: true, limit_value: 0 },
      { id: 'ey11', plan_id: 'plan_enterprise_yearly', feature_key: 'export_reports', is_enabled: true, limit_value: 0 },
      { id: 'ey12', plan_id: 'plan_enterprise_yearly', feature_key: 'staff_transfer', is_enabled: true, limit_value: 0 },
      { id: 'ey13', plan_id: 'plan_enterprise_yearly', feature_key: 'api_webhook_access', is_enabled: true, limit_value: 0 },
    ],
  },
]

const COMPARISON_FEATURES: {
  key: string
  label: string
  isNumeric?: boolean
  unit?: string
}[] = [
  { key: 'max_outlets', label: 'Maksimal Cabang Outlet', isNumeric: true, unit: 'Outlet' },
  { key: 'max_products', label: 'Maksimal Katalog Produk', isNumeric: true, unit: 'Produk' },
  { key: 'max_raw_materials', label: 'Maksimal Bahan Baku', isNumeric: true, unit: 'Bahan' },
  { key: 'max_staff_per_outlet', label: 'Maksimal Staf Kasir / Outlet', isNumeric: true, unit: 'Staf' },
  { key: 'history_days_limit', label: 'Batas Riwayat Laporan', isNumeric: true, unit: 'Hari' },
  { key: 'dual_stock_auto_unpack', label: 'Dual-Stock & Auto-Unpack' },
  { key: 'no_ads', label: 'Bebas Iklan (Ad-Free)' },
  { key: 'stock_opname_collaborative', label: 'Stock Opname Kolaboratif (Mobile SO)' },
  { key: 'promo_engine', label: 'Promo Engine, Kupon & Bundling' },
  { key: 'custom_receipt', label: 'Desain Struk Kustom & Tanpa Watermark' },
  { key: 'export_reports', label: 'Ekspor Laporan Excel / CSV / PDF' },
  { key: 'staff_transfer', label: 'Transfer Staf Antar Outlet' },
  { key: 'api_webhook_access', label: 'Akses REST API & Webhooks' },
]

const SALES_WHATSAPP_URL = 'https://wa.me/6289673935314'

function normalizePlanTitle(name: string): string {
  const cleaned = name.replace(/\s+(monthly|yearly|bulanan|tahunan)$/i, '').trim()
  return cleaned || name
}

function getPlanHighlights(plan: SaaSPlan): {
  header?: string
  bullets: string[]
} {
  const code = plan.code.toUpperCase()
  const byKey = new Map<string, SaaSPlanFeature>()
  for (const pf of plan.features ?? []) {
    byKey.set(pf.feature_key, pf)
  }

  const getLimit = (key: string): number | null => {
    const pf = byKey.get(key)
    return pf ? pf.limit_value : null
  }
  const isOn = (key: string): boolean => Boolean(byKey.get(key)?.is_enabled)

  if (code === 'FREE') {
    const outlets = getLimit('max_outlets') ?? 1
    const products = getLimit('max_products') ?? 50
    const materials = getLimit('max_raw_materials') ?? 50
    const staff = getLimit('max_staff_per_outlet') ?? 2
    const history = getLimit('history_days_limit') ?? 30

    const bullets = [
      outlets === -1
        ? 'Cabang Outlet Tanpa Batas'
        : outlets === 1
          ? '1 Cabang Outlet'
          : `Hingga ${outlets} Cabang Outlet`,
      products === -1 && materials === -1
        ? 'Produk & Bahan Baku Tanpa Batas'
        : `Hingga ${products === -1 ? '∞' : products} Produk & ${materials === -1 ? '∞' : materials} Bahan Baku`,
      staff === -1 ? 'Staf Kasir Tanpa Batas' : `Maks. ${staff} Staf Kasir / Outlet`,
      history === -1 ? 'Riwayat Laporan Tanpa Batas' : `Riwayat Laporan ${history} Hari`,
    ]
    if (isOn('dual_stock_auto_unpack')) {
      bullets.push('Dual-Stock & Auto-Unpack')
    }
    return { bullets }
  }

  if (code === 'PRO') {
    const outlets = getLimit('max_outlets') ?? 5
    const products = getLimit('max_products') ?? -1
    const materials = getLimit('max_raw_materials') ?? -1
    const staff = getLimit('max_staff_per_outlet') ?? 10
    const history = getLimit('history_days_limit') ?? -1

    return {
      header: 'Semua di Starter, ditambah:',
      bullets: [
        outlets === -1 ? 'Cabang Outlet Tanpa Batas' : `Hingga ${outlets} Cabang Outlet`,
        products === -1 && materials === -1 && history === -1
          ? 'Produk, Bahan & Riwayat Tanpa Batas'
          : `Produk ${products === -1 ? '∞' : products}, Bahan ${materials === -1 ? '∞' : materials} & Riwayat ${history === -1 ? '∞' : `${history} Hari`}`,
        staff === -1 ? 'Staf Kasir Tanpa Batas' : `Maks. ${staff} Staf Kasir / Outlet`,
        'Stock Opname Mobile (godinov SO)',
        'Promo Engine, Bundling & Struk Kustom',
        'Ekspor Excel & Bebas Iklan (Ad-Free)',
      ],
    }
  }

  return {
    header: 'Semua di Pro Growth, ditambah:',
    bullets: [
      'Cabang & Staf Tanpa Batas',
      'Akses REST API & Webhooks',
      'Modul Kustom Sesuai SOP Bisnis',
      'Server Dedicated & Pendampingan Khusus',
    ],
  }
}

function getComparisonCell(
  plan: SaaSPlan,
  spec: { key: string; isNumeric?: boolean; unit?: string },
): { text?: string; included: boolean } {
  const pf =
    plan.features?.find((f) => f.feature_key === spec.key) ??
    (spec.key === 'custom_receipt'
      ? plan.features?.find((f) => f.feature_key === 'custom_branding')
      : undefined)

  if (!pf) {
    return { included: false }
  }

  if (spec.isNumeric) {
    if (pf.limit_value === -1) {
      return { text: 'Tanpa Batas', included: true }
    }
    if (pf.limit_value > 0) {
      return {
        text: spec.unit ? `${pf.limit_value} ${spec.unit}` : `${pf.limit_value}`,
        included: true,
      }
    }
    return { included: false }
  }

  return { included: Boolean(pf.is_enabled) }
}

function computeYearlySavingsBadge(allPlans: SaaSPlan[]): string {
  const proMonthly = allPlans.find(
    (p) => p.code.toUpperCase() === 'PRO' && p.billing_cycle.toUpperCase() === 'MONTHLY',
  )
  const proYearly = allPlans.find(
    (p) => p.code.toUpperCase() === 'PRO' && p.billing_cycle.toUpperCase() === 'YEARLY',
  )
  if (!proMonthly || !proYearly || proMonthly.price_minor <= 0 || proYearly.price_minor <= 0) {
    return 'Hemat 7%'
  }
  const annualized = proMonthly.price_minor * 12
  if (proYearly.price_minor >= annualized) return ''
  const savings = annualized - proYearly.price_minor
  const savedMonths = savings / proMonthly.price_minor
  const roundedMonths = Math.round(savedMonths)
  if (roundedMonths >= 1 && Math.abs(savedMonths - roundedMonths) < 0.05) {
    return `Hemat ${roundedMonths} Bulan`
  }
  const pct = Math.round((savings / annualized) * 100)
  return pct > 0 ? `Hemat ${pct}%` : ''
}

function formatCycle(cycle: string): string {
  switch (cycle?.toUpperCase()) {
    case 'MONTHLY':
      return '/ bulan'
    case 'YEARLY':
      return '/ tahun'
    case 'LIFETIME':
      return 'Selamanya'
    default:
      return ''
  }
}

function formatRemainingMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

function CheckoutCountdown({ expiredAt }: { expiredAt: string }) {
  const [nowMs, setNowMs] = React.useState(() => Date.now())

  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const targetMs = Date.parse(expiredAt)
  if (Number.isNaN(targetMs)) return null
  const remainingMs = Math.max(0, targetMs - nowMs)

  return (
    <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-warning-text">
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{formatRemainingMs(remainingMs)}</span>
    </span>
  )
}

function CheckoutQrisBox({
  qrPayload,
  qrImageUrl,
}: {
  qrPayload?: string
  qrImageUrl?: string
}) {
  const [qrDataUrl, setQrDataUrl] = React.useState('')
  const [showRawPayload, setShowRawPayload] = React.useState(false)

  React.useEffect(() => {
    let active = true
    if (!qrPayload) return
    QRCode.toDataURL(qrPayload, { width: 280, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) setQrDataUrl('')
      })
    return () => {
      active = false
    }
  }, [qrPayload])

  const imageSrc = (qrPayload ? qrDataUrl : '') || qrImageUrl || ''

  return (
    <div className="rounded-xl border border-border bg-bg-muted/50 p-4 text-center space-y-3">
      <div className="space-y-0.5">
        <div className="text-pos-sm font-semibold text-fg">Scan QRIS Pembayaran</div>
        <p className="text-pos-xs text-fg-muted">
          Buka GoPay, OVO, DANA, ShopeePay, atau Mobile Banking lalu pindai kode di bawah ini.
        </p>
      </div>

      {imageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageSrc}
          alt="Kode QRIS Pembayaran Langganan"
          className="mx-auto size-56 rounded-xl border border-border bg-white p-2 object-contain shadow-xs"
        />
      ) : (
        <div className="mx-auto flex size-56 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface text-pos-xs text-fg-muted">
          <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
          <span>Membuat gambar QRIS...</span>
        </div>
      )}

      {qrPayload ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-center gap-2">
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(qrPayload)
                toast.success('String QRIS disalin')
              }}
            >
              <Copy className="size-3.5" />
              <span>Salin String QRIS</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowRawPayload((v) => !v)}
            >
              <span>{showRawPayload ? 'Sembunyikan Kode' : 'Lihat Kode'}</span>
            </Button>
          </div>
          {showRawPayload ? (
            <div className="break-all rounded-lg border border-border bg-surface p-2 text-left font-mono text-[11px] text-fg-muted">
              {qrPayload}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function SubscriptionOfferingScreen() {
  const queryClient = useQueryClient()
  const [billingCycle, setBillingCycle] = React.useState<'MONTHLY' | 'YEARLY'>('MONTHLY')
  const [showComparison, setShowComparison] = React.useState(false)
  const [selectedPlan, setSelectedPlan] = React.useState<SaaSPlan | null>(null)
  const [paymentMethod, setPaymentMethod] = React.useState<'QRIS' | 'VA' | 'WALLET'>('QRIS')
  const [checkoutResult, setCheckoutResult] = React.useState<CheckoutSubscriptionResponse | null>(
    null,
  )
  const [checkoutErrorBanner, setCheckoutErrorBanner] = React.useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['subscription-info'],
    queryFn: getSubscription,
  })

  const activePolicy = data?.effective_policy || data?.policy
  const currentPlanCode = (
    activePolicy?.plan_code ||
    data?.subscription?.plan?.code ||
    data?.subscription?.plan_code ||
    'FREE'
  ).toUpperCase()
  const currentPlanId = data?.subscription?.plan_id || 'plan_free'
  const walletBalanceMinor = data?.wallet?.balance_minor ?? 0

  const allPlans = React.useMemo(() => {
    const map = new Map<string, SaaSPlan>()
    FALLBACK_PLANS.forEach((p) => map.set(p.id, p))
    ;(data?.plans ?? []).forEach((p) => map.set(p.id, p))
    return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order)
  }, [data?.plans])

  const yearlySavingsBadge = React.useMemo(
    () => computeYearlySavingsBadge(allPlans),
    [allPlans],
  )

  const plans = React.useMemo(() => {
    return allPlans.filter((p) => {
      const cycle = p.billing_cycle?.toUpperCase()
      return cycle === 'LIFETIME' || p.code.toUpperCase() === 'FREE' || cycle === billingCycle
    })
  }, [allPlans, billingCycle])

  const invalidateSubscriptionCaches = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['subscription-info'] })
    void queryClient.invalidateQueries({ queryKey: queryKeys.subscription() })
    void queryClient.invalidateQueries({ queryKey: ['outlet'] })
  }, [queryClient])

  const invoiceNumber = checkoutResult?.invoice_number ?? ''
  const invoiceQuery = useQuery({
    queryKey: queryKeys.subscriptionInvoice(invoiceNumber),
    queryFn: () => getSubscriptionInvoice(invoiceNumber),
    enabled: Boolean(invoiceNumber && checkoutResult?.status === 'PENDING'),
    refetchInterval: (query) => {
      const status = query.state.data?.status ?? checkoutResult?.status
      return status === 'PENDING' ? 3000 : false
    },
  })

  const liveStatus: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED' =
    invoiceQuery.data?.status ?? checkoutResult?.status ?? 'PENDING'

  const paidHandledRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!invoiceNumber || liveStatus !== 'PAID') return
    if (paidHandledRef.current === invoiceNumber) return
    paidHandledRef.current = invoiceNumber
    toast.success('Pembayaran berhasil! Paket langganan Anda telah aktif.')
    invalidateSubscriptionCaches()
  }, [invoiceNumber, liveStatus, invalidateSubscriptionCaches])

  const checkoutKeyRef = React.useRef<string | null>(null)
  const submittingRef = React.useRef(false)

  const checkoutMut = useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: CheckoutSubscriptionRequest
      idempotencyKey: string
    }) => checkoutSubscription(body, idempotencyKey),
    onMutate: () => {
      setCheckoutErrorBanner(null)
    },
    onSuccess: (res) => {
      checkoutKeyRef.current = null
      if (res.status === 'PAID') {
        toast.success('Pembayaran berhasil! Paket langganan Anda telah aktif.')
        invalidateSubscriptionCaches()
        setSelectedPlan(null)
        setCheckoutResult(null)
      } else {
        toast.success('Tagihan upgrade berhasil dibuat. Silakan selesaikan pembayaran.')
        setCheckoutResult(res)
      }
    },
    onError: (err) => {
      if (
        err instanceof PosApiError &&
        (err.statusCode === 503 ||
          err.statusCode === 422 ||
          /payment gateway|belum dikonfigurasi/i.test(err.message))
      ) {
        const reason = err.message || 'Payment gateway aktif belum dikonfigurasi.'
        const guidance =
          'Silakan hubungi admin atau tim dukungan Godinov untuk mengaktifkan payment gateway langganan.'
        setCheckoutErrorBanner(`${reason} ${guidance}`)
        toast.error('Payment gateway belum siap', {
          description: `${reason} ${guidance}`,
        })
        return
      }
      toastApiError(err, 'Gagal memproses checkout langganan')
    },
    onSettled: () => {
      submittingRef.current = false
    },
  })

  const openCheckout = (plan: SaaSPlan) => {
    checkoutKeyRef.current = null
    setSelectedPlan(plan)
    setCheckoutResult(null)
    setCheckoutErrorBanner(null)
    setPaymentMethod('QRIS')
  }

  const closeModal = () => {
    if (checkoutMut.isPending) return
    checkoutKeyRef.current = null
    if (checkoutResult) {
      invalidateSubscriptionCaches()
    }
    setSelectedPlan(null)
    setCheckoutResult(null)
    setCheckoutErrorBanner(null)
  }

  const selectPaymentMethod = (method: 'QRIS' | 'VA' | 'WALLET') => {
    checkoutKeyRef.current = null
    setPaymentMethod(method)
    setCheckoutErrorBanner(null)
  }

  const handleCheckoutSubmit = () => {
    if (!selectedPlan || submittingRef.current || checkoutMut.isPending) return
    submittingRef.current = true
    if (!checkoutKeyRef.current) {
      checkoutKeyRef.current = createIdempotencyKey('sub-checkout')
    }
    checkoutMut.mutate({
      body: {
        plan_id: selectedPlan.id,
        payment_method: paymentMethod,
      },
      idempotencyKey: checkoutKeyRef.current,
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    )
  }

  const numericLimits = activePolicy?.numeric_limits ?? {}
  const booleanFlags = activePolicy?.boolean_flags ?? {}

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-12">
      <PageHeader
        title="Paket & Upgrade Langganan"
        description="Tingkatkan kapasitas outlet, produk, laporan bisnis, dan pengalaman kasir tanpa batas."
      />

      {/* Ringkasan Paket & Kuota Saat Ini */}
      <section
        data-tour="sub-current-summary"
        className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-subtle text-accent">
              <Crown className="size-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-pos-xs font-semibold tracking-wider text-fg-muted uppercase">
                  Paket Aktif Saat Ini
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-cobalt px-2.5 py-0.5 text-pos-xs font-bold text-white">
                  {activePolicy?.plan_name || data?.subscription?.plan?.name || currentPlanCode}
                </span>
              </div>
              <p className="mt-1 text-pos-sm text-fg-muted">
                {data?.subscription?.expires_at
                  ? `Aktif hingga ${new Date(data.subscription.expires_at).toLocaleDateString('id-ID', { dateStyle: 'long' })}`
                  : 'Paket aktif tanpa batas waktu kadaluarsa'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-border bg-bg-muted/60 px-4 py-3">
            <Wallet className="size-5 text-accent shrink-0" aria-hidden="true" />
            <div>
              <div className="text-pos-xs text-fg-muted">Saldo Dompet Merchant</div>
              <div className="font-mono text-pos-base font-bold text-fg">
                {formatIdr(walletBalanceMinor)}
              </div>
            </div>
          </div>
        </div>

        {/* Indikator Kuota Aktif */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg p-3">
            <div className="text-pos-xs text-fg-muted">Batas Cabang Outlet</div>
            <div className="mt-0.5 font-mono text-pos-base font-bold text-fg">
              {numericLimits.max_outlets === -1
                ? 'Unlimited (∞)'
                : `${numericLimits.max_outlets ?? 1} Outlet`}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <div className="text-pos-xs text-fg-muted">Batas Katalog Produk</div>
            <div className="mt-0.5 font-mono text-pos-base font-bold text-fg">
              {numericLimits.max_products === -1
                ? 'Unlimited (∞)'
                : `${numericLimits.max_products ?? 50} Produk`}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <div className="text-pos-xs text-fg-muted">Export Laporan Excel/CSV</div>
            <div className="mt-0.5 text-pos-sm font-semibold text-fg">
              {booleanFlags.export_reports ? 'Tersedia (Aktif)' : 'Terkunci (Khusus Pro)'}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <div className="text-pos-xs text-fg-muted">Status Iklan Dashboard</div>
            <div className="mt-0.5 text-pos-sm font-semibold text-fg">
              {booleanFlags.no_ads ? 'Bebas Iklan' : 'Tampil Banner Promo'}
            </div>
          </div>
        </div>
      </section>

      {/* Toggle Siklus Tagihan Bulanan vs Tahunan */}
      <div className="flex flex-col items-center justify-center gap-2">
        <div
          data-tour="sub-billing-cycle-toggle"
          className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-border bg-surface p-1 shadow-xs"
        >
          <button
            type="button"
            onClick={() => setBillingCycle('MONTHLY')}
            className={
              billingCycle === 'MONTHLY'
                ? 'rounded-full bg-[#004AC6] px-4 py-2 text-pos-xs font-bold text-white shadow-xs transition-colors sm:px-5'
                : 'rounded-full px-4 py-2 text-pos-xs font-semibold text-fg-muted transition-colors hover:text-fg sm:px-5'
            }
          >
            Bulanan
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('YEARLY')}
            className={
              billingCycle === 'YEARLY'
                ? 'inline-flex items-center gap-1.5 rounded-full bg-[#004AC6] px-4 py-2 text-pos-xs font-bold text-white shadow-xs transition-colors sm:px-5'
                : 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-pos-xs font-semibold text-fg-muted transition-colors hover:text-fg sm:px-5'
            }
          >
            <span>Tahunan</span>
            {yearlySavingsBadge ? (
              <span
                className={
                  billingCycle === 'YEARLY'
                    ? 'whitespace-nowrap rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white'
                    : 'whitespace-nowrap rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300'
                }
              >
                {yearlySavingsBadge}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {/* Grid Offering Paket Langganan — 3 Kolom Proporsional */}
      <section data-tour="sub-plan-cards" className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {plans.map((plan) => {
          const code = plan.code.toUpperCase()
          const isPro = code === 'PRO'
          const isEnterprise = code === 'ENTERPRISE'
          const isCurrent =
            plan.id === currentPlanId ||
            (code === 'FREE' && currentPlanCode === 'FREE')
          const isFree = code === 'FREE' || plan.billing_cycle === 'LIFETIME'
          const isCustomEnterprise = isEnterprise && plan.price_minor <= 0
          const displayTitle = normalizePlanTitle(plan.name)
          const { header: featureHeader, bullets } = getPlanHighlights(plan)
          const perMonthInYearly =
            plan.billing_cycle?.toUpperCase() === 'YEARLY' && plan.price_minor > 0
              ? Math.round(plan.price_minor / 12)
              : null

          return (
            <div
              key={plan.id}
              className={
                isPro
                  ? 'relative flex flex-col justify-between rounded-2xl border-2 border-[#004AC6] bg-surface p-6 shadow-xl'
                  : 'relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs'
              }
            >
              {isPro ? (
                <div className="absolute -top-3.5 left-6 inline-flex items-center gap-1 rounded-full bg-[#004AC6] px-3 py-1 text-pos-xs font-bold text-white shadow-xs">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>Paling Populer</span>
                </div>
              ) : null}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-pos-lg font-bold text-fg">{displayTitle}</h2>
                  <span className="shrink-0 rounded-md bg-bg-muted px-2 py-0.5 font-mono text-pos-xs font-semibold text-fg-muted uppercase">
                    {plan.code}
                  </span>
                </div>

                <p className="mt-2 min-h-[2.75rem] text-pos-sm leading-relaxed text-fg-muted">
                  {plan.description}
                </p>

                <div className="mt-5 border-y border-border py-4">
                  {isFree ? (
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-pos-2xl font-extrabold text-fg tabular-nums">
                          Rp 0
                        </span>
                        <span className="text-pos-xs text-fg-muted">/bln</span>
                      </div>
                      <p className="mt-0.5 text-pos-xs text-fg-subtle">Gratis selamanya</p>
                    </div>
                  ) : isCustomEnterprise ? (
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-pos-2xl font-extrabold text-fg">
                          Custom
                        </span>
                      </div>
                      <p className="mt-0.5 text-pos-xs text-fg-subtle">
                        Sesuai kebutuhan jaringan outlet
                      </p>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-pos-2xl font-extrabold text-fg tabular-nums">
                          {formatIdr(perMonthInYearly ?? plan.price_minor)}
                        </span>
                        <span className="text-pos-xs text-fg-muted">/bln</span>
                      </div>
                      <p className="mt-0.5 text-pos-xs text-fg-subtle tabular-nums">
                        {perMonthInYearly
                          ? `Ditagih ${formatIdr(plan.price_minor)} / tahun • Belum PPN 11%`
                          : `Ditagih per bulan (${formatCycle(plan.billing_cycle)}) • Belum PPN 11%`}
                      </p>
                    </div>
                  )}
                </div>

                {/* Pola Ringkas Cumulative Inheritance (4–6 Poin Positif) */}
                <div className="mt-5">
                  {featureHeader ? (
                    <p className="mb-2.5 text-pos-xs font-semibold text-fg-muted">
                      {featureHeader}
                    </p>
                  ) : null}
                  <ul className="space-y-2.5 text-pos-sm">
                    {bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5 text-fg">
                        <Check
                          className={
                            isPro
                              ? 'mt-0.5 size-4 shrink-0 text-[#004AC6]'
                              : 'mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400'
                          }
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-7 pt-2">
                {isCurrent ? (
                  <Button variant="neutral" className="h-11 w-full" disabled>
                    Paket Aktif Saat Ini
                  </Button>
                ) : isFree ? (
                  <Button variant="neutral" className="h-11 w-full" disabled>
                    Paket Dasar
                  </Button>
                ) : isCustomEnterprise ? (
                  <a
                    href={SALES_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-pos-sm font-semibold text-fg transition-colors hover:bg-bg-muted"
                  >
                    <span>Hubungi Sales</span>
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                ) : (
                  <Button
                    variant={isPro ? 'primary' : 'neutral'}
                    className={
                      isPro
                        ? 'h-11 w-full bg-[#004AC6] text-white hover:bg-[#003EA8]'
                        : 'h-11 w-full'
                    }
                    onClick={() => openCheckout(plan)}
                  >
                    <Sparkles className="size-4" aria-hidden="true" />
                    <span>Upgrade ke {displayTitle}</span>
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </section>

      {/* Accordion Perbandingan Lengkap Semua Fitur (13 saas_features) */}
      <section className="space-y-4">
        <div className="flex justify-center">
          <button
            type="button"
            aria-expanded={showComparison}
            aria-controls="fe-pricing-comparison"
            onClick={() => setShowComparison((prev) => !prev)}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-surface px-5 text-pos-sm font-semibold text-fg shadow-xs transition-colors hover:bg-bg-muted"
          >
            <span>
              {showComparison
                ? 'Tutup perbandingan fitur'
                : 'Lihat perbandingan lengkap semua fitur'}
            </span>
            <ChevronDown
              className={
                showComparison
                  ? 'size-4 rotate-180 transition-transform duration-200'
                  : 'size-4 transition-transform duration-200'
              }
            />
          </button>
        </div>

        {showComparison ? (
          <div
            id="fe-pricing-comparison"
            className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-bg-muted/60">
                    <th className="px-4 py-3.5 text-pos-xs font-semibold uppercase tracking-wider text-fg-muted sm:px-6">
                      Fitur Platform
                    </th>
                    {plans.map((plan) => (
                      <th
                        key={plan.id}
                        className={
                          plan.code.toUpperCase() === 'PRO'
                            ? 'px-4 py-3.5 text-center text-pos-sm font-bold text-[#004AC6] sm:px-6'
                            : 'px-4 py-3.5 text-center text-pos-sm font-bold text-fg sm:px-6'
                        }
                      >
                        {normalizePlanTitle(plan.name)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {COMPARISON_FEATURES.map((spec) => (
                    <tr key={spec.key} className="transition-colors hover:bg-bg-muted/30">
                      <td className="px-4 py-3 text-pos-sm font-medium text-fg sm:px-6">
                        {spec.label}
                      </td>
                      {plans.map((plan) => {
                        const cell = getComparisonCell(plan, spec)
                        const isProPlan = plan.code.toUpperCase() === 'PRO'
                        return (
                          <td
                            key={`${plan.id}-${spec.key}`}
                            className="px-4 py-3 text-center text-pos-sm sm:px-6"
                          >
                            {cell.text ? (
                              <span className="inline-block rounded-full bg-bg-muted px-2.5 py-0.5 font-mono text-pos-xs font-semibold text-fg tabular-nums">
                                {cell.text}
                              </span>
                            ) : cell.included ? (
                              <Check
                                aria-label="Tersedia"
                                className={
                                  isProPlan
                                    ? 'mx-auto size-4 text-[#004AC6]'
                                    : 'mx-auto size-4 text-emerald-600 dark:text-emerald-400'
                                }
                              />
                            ) : (
                              <X
                                aria-label="Tidak tersedia"
                                className="mx-auto size-4 text-fg-subtle opacity-40"
                              />
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      {/* Jaminan Keamanan & Aktivasi */}
      <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-bg-muted/40 p-5 sm:flex-row">
        <div className="flex items-center gap-3">
          <ShieldCheck className="size-6 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-pos-sm font-semibold text-fg">
              Aktivasi Otomatis & Tanpa Downtime Operasional
            </p>
            <p className="text-pos-xs text-fg-muted">
              Seluruh data transaksi, produk, dan stok di outlet Anda tetap aman saat upgrade paket.
            </p>
          </div>
        </div>
      </section>

      {/* Modal Checkout Upgrade Plan */}
      {selectedPlan ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <h3 id="checkout-modal-title" className="text-pos-lg font-bold text-fg">
                  {checkoutResult
                    ? liveStatus === 'PAID'
                      ? 'Pembayaran Berhasil'
                      : liveStatus === 'EXPIRED' || liveStatus === 'FAILED'
                        ? 'Tagihan Tidak Berlaku'
                        : 'Instruksi Pembayaran'
                    : `Upgrade ke ${selectedPlan.name}`}
                </h3>
                <p className="text-pos-xs text-fg-muted">
                  {checkoutResult
                    ? `Nomor Tagihan: ${checkoutResult.invoice_number ?? '-'}`
                    : 'Pilih metode pembayaran untuk mengaktifkan paket.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={checkoutMut.isPending}
                aria-label="Tutup modal"
                className="rounded-lg p-1 text-fg-muted hover:bg-bg-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X className="size-5" />
              </button>
            </div>

            {checkoutResult ? (
              (() => {
                const effectiveQrPayload =
                  checkoutResult.qr_payload || invoiceQuery.data?.qr_payload
                const effectiveVaNumber = checkoutResult.va_number || invoiceQuery.data?.va_number
                const effectivePaymentUrl =
                  checkoutResult.payment_url || invoiceQuery.data?.payment_url
                const effectiveExpiredAt =
                  invoiceQuery.data?.expired_at ?? checkoutResult.expired_at ?? null

                if (liveStatus === 'PAID') {
                  return (
                    <div className="mt-5 space-y-4">
                      <div className="rounded-xl border border-success-text/30 bg-success-subtle p-5 text-center space-y-2">
                        <CheckCircle2
                          className="mx-auto size-11 text-success-text"
                          aria-hidden="true"
                        />
                        <p className="text-pos-base font-bold text-success-text">
                          Pembayaran Diterima!
                        </p>
                        <p className="text-pos-sm text-fg">
                          Paket <span className="font-semibold">{selectedPlan.name}</span> kini
                          sudah aktif. Seluruh fitur dan kuota baru dapat langsung digunakan.
                        </p>
                      </div>

                      <Button
                        variant="primary"
                        className="w-full bg-[#004AC6] text-white hover:bg-[#003EA8]"
                        onClick={closeModal}
                      >
                        Selesai
                      </Button>
                    </div>
                  )
                }

                if (liveStatus === 'EXPIRED' || liveStatus === 'FAILED') {
                  return (
                    <div className="mt-5 space-y-4">
                      <Banner
                        tone="danger"
                        icon={AlertTriangle}
                        title={
                          liveStatus === 'EXPIRED' ? 'Tagihan Kedaluwarsa' : 'Pembayaran Gagal'
                        }
                      >
                        {liveStatus === 'EXPIRED'
                          ? 'Batas waktu pembayaran untuk tagihan ini telah habis. Silakan buat tagihan baru untuk melanjutkan upgrade.'
                          : 'Pembayaran tidak dapat diproses oleh gateway. Silakan buat tagihan baru atau pilih metode pembayaran lain.'}
                      </Banner>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Button
                          variant="primary"
                          className="w-full bg-[#004AC6] text-white hover:bg-[#003EA8]"
                          onClick={() => {
                            checkoutKeyRef.current = null
                            setCheckoutResult(null)
                            setCheckoutErrorBanner(null)
                          }}
                        >
                          <RefreshCw className="size-4" />
                          <span>Buat Tagihan Baru</span>
                        </Button>
                        <Button variant="neutral" className="w-full sm:w-auto" onClick={closeModal}>
                          Tutup
                        </Button>
                      </div>
                    </div>
                  )
                }

                return (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-xl border border-border bg-bg p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                        <span>Metode Pembayaran</span>
                        <span className="font-mono font-semibold text-fg">
                          {checkoutResult.payment_method}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                        <span>Status Tagihan</span>
                        <Badge tone="warning" icon={Clock}>
                          Menunggu Pembayaran
                        </Badge>
                      </div>
                      {effectiveExpiredAt ? (
                        <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                          <span>Batas Waktu</span>
                          <CheckoutCountdown expiredAt={effectiveExpiredAt} />
                        </div>
                      ) : null}
                      {invoiceNumber ? (
                        <div className="flex items-center gap-1.5 border-t border-border pt-2 text-pos-xs text-fg-muted">
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-accent" />
                          <span>Status pembayaran diperbarui otomatis setiap 3 detik.</span>
                        </div>
                      ) : null}
                    </div>

                    {effectiveVaNumber ? (
                      <div className="rounded-xl border border-border bg-bg-muted/50 p-4">
                        <div className="text-pos-xs text-fg-muted">Nomor Virtual Account</div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="font-mono text-pos-base font-bold text-fg">
                            {effectiveVaNumber}
                          </span>
                          <Button
                            variant="neutral"
                            size="sm"
                            onClick={() => {
                              void navigator.clipboard.writeText(effectiveVaNumber)
                              toast.success('Nomor VA disalin')
                            }}
                          >
                            <Copy className="size-3.5" />
                            <span>Salin</span>
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {effectiveQrPayload || checkoutResult.qr_image_url ? (
                      <CheckoutQrisBox
                        key={effectiveQrPayload || checkoutResult.qr_image_url || 'qris'}
                        qrPayload={effectiveQrPayload}
                        qrImageUrl={checkoutResult.qr_image_url}
                      />
                    ) : null}

                    {effectivePaymentUrl ? (
                      <a
                        href={effectivePaymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-touch w-full items-center justify-center gap-2 rounded-full bg-brand-cobalt px-4 text-pos-sm font-semibold text-white hover:bg-brand-cobalt-hover"
                      >
                        <span>Buka Halaman Pembayaran</span>
                        <ExternalLink className="size-4" />
                      </a>
                    ) : null}

                    <Button variant="neutral" className="w-full" onClick={closeModal}>
                      Selesai
                    </Button>
                  </div>
                )
              })()
            ) : (
              <div className="mt-5 space-y-5">
                {checkoutErrorBanner ? (
                  <Banner
                    tone="danger"
                    icon={AlertTriangle}
                    title="Payment Gateway Belum Siap"
                  >
                    {checkoutErrorBanner}
                  </Banner>
                ) : null}

                {/* Ringkasan Harga + PPN 11% */}
                {(() => {
                  const amount = selectedPlan.price_minor
                  const tax = Math.floor(amount * 0.11)
                  const total = amount + tax
                  const walletEnough = walletBalanceMinor >= total

                  return (
                    <>
                      <div className="rounded-xl border border-border bg-bg p-4 space-y-2 text-pos-sm">
                        <div className="flex items-center justify-between text-fg-muted">
                          <span>Harga {selectedPlan.name}</span>
                          <span className="font-mono">{formatIdr(amount)}</span>
                        </div>
                        <div className="flex items-center justify-between text-fg-muted">
                          <span>PPN (11%)</span>
                          <span className="font-mono">{formatIdr(tax)}</span>
                        </div>
                        <div className="flex items-center justify-between border-t border-border pt-2 font-bold text-fg">
                          <span>Total Pembayaran</span>
                          <span className="font-mono text-pos-base text-accent">
                            {formatIdr(total)}
                          </span>
                        </div>
                      </div>

                      {/* Pilihan Metode Pembayaran */}
                      <div className="space-y-2">
                        <div className="text-pos-xs font-semibold text-fg-muted uppercase">
                          Metode Pembayaran
                        </div>

                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border p-3 hover:bg-bg-muted/50">
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="payment_method"
                              checked={paymentMethod === 'QRIS'}
                              onChange={() => selectPaymentMethod('QRIS')}
                            />
                            <QrCode className="size-4 text-accent" />
                            <div>
                              <div className="text-pos-sm font-medium text-fg">QRIS Instan</div>
                              <div className="text-pos-xs text-fg-muted">
                                GoPay, OVO, Dana, ShopeePay, M-Banking
                              </div>
                            </div>
                          </div>
                        </label>

                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border p-3 hover:bg-bg-muted/50">
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="payment_method"
                              checked={paymentMethod === 'VA'}
                              onChange={() => selectPaymentMethod('VA')}
                            />
                            <Building2 className="size-4 text-accent" />
                            <div>
                              <div className="text-pos-sm font-medium text-fg">
                                Virtual Account Bank
                              </div>
                              <div className="text-pos-xs text-fg-muted">
                                Transfer Bank Otomatis
                              </div>
                            </div>
                          </div>
                        </label>

                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border p-3 hover:bg-bg-muted/50">
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="payment_method"
                              checked={paymentMethod === 'WALLET'}
                              onChange={() => selectPaymentMethod('WALLET')}
                            />
                            <CreditCard className="size-4 text-accent" />
                            <div>
                              <div className="text-pos-sm font-medium text-fg">
                                Saldo Dompet Merchant
                              </div>
                              <div className="text-pos-xs text-fg-muted">
                                Saldo: {formatIdr(walletBalanceMinor)}{' '}
                                {!walletEnough ? '(Saldo belum cukup)' : '(Aktivasi instan)'}
                              </div>
                            </div>
                          </div>
                        </label>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <Button variant="ghost" disabled={checkoutMut.isPending} onClick={closeModal}>
                          Batal
                        </Button>
                        <Button
                          variant="primary"
                          className="bg-[#004AC6] text-white hover:bg-[#003EA8]"
                          disabled={
                            checkoutMut.isPending || (paymentMethod === 'WALLET' && !walletEnough)
                          }
                          onClick={handleCheckoutSubmit}
                        >
                          {checkoutMut.isPending ? 'Memproses…' : 'Bayar & Upgrade Sekarang'}
                        </Button>
                      </div>
                    </>
                  )
                })()}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
