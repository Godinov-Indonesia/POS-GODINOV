'use client'

import {
  AlignCenter,
  AlignLeft,
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  Receipt,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, EmptyState, Skeleton } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { toastApiError } from '@/components/ui/toaster'
import {
  useActiveOutletId,
  useOutletSwitcher,
  useOutlets,
} from '@/features/admin/outlets/hooks/useOutlets'
import { ReceiptPlanGateBanner } from '@/features/admin/receipt/components/ReceiptPlanGateBanner'
import { ReceiptPreviewSimulator } from '@/features/admin/receipt/components/ReceiptPreviewSimulator'
import {
  useCustomReceiptAccess,
  useReceiptSettings,
  useUpdateReceiptSettings,
} from '@/features/admin/receipt/hooks/useReceiptSettings'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import {
  DEFAULT_RECEIPT_TEMPLATE,
  sanitizeReceiptPrefix,
  type ReceiptSettingsResponse,
  type ReceiptTemplateConfig,
  type SeparatorStyle,
} from '@/lib/api/endpoints/receipt-settings'
import { uploadImage } from '@/lib/api/endpoints/uploads'
import { cn } from '@/lib/utils/cn'

const ACCEPTED_LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_LOGO_SIZE_MB = 5

const SEPARATOR_OPTIONS: { value: SeparatorStyle; label: string; sample: string }[] = [
  { value: 'DASHED', label: 'Garis Putus', sample: '----------' },
  { value: 'DOTTED', label: 'Titik-titik', sample: '..........' },
  { value: 'EQUALS', label: 'Sama Dengan', sample: '==========' },
  { value: 'CLEAN', label: 'Spasi Bersih', sample: '   bersih   ' },
]

export function ReceiptDesignerPage({ outletId: propOutletId }: { outletId?: string }) {
  const { data: outlets = [], isPending: isOutletsPending } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const switchOutlet = useOutletSwitcher()
  const access = useCustomReceiptAccess()

  const resolvedOutletId = React.useMemo(() => {
    if (propOutletId) return propOutletId
    if (activeOutletId && outlets.some((o) => o.id === activeOutletId)) return activeOutletId
    return outlets[0]?.id ?? ''
  }, [propOutletId, activeOutletId, outlets])

  const currentOutlet = outlets.find((o) => o.id === resolvedOutletId)
  const settingsQuery = useReceiptSettings(resolvedOutletId || null)

  React.useEffect(() => {
    if (settingsQuery.error) {
      toastApiError(settingsQuery.error, 'Gagal memuat pengaturan struk outlet')
    }
  }, [settingsQuery.error])

  if (isOutletsPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[520px] lg:col-span-7" />
          <Skeleton className="h-[520px] lg:col-span-5" />
        </div>
      </div>
    )
  }

  if (!propOutletId && outlets.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="Belum ada outlet"
        description="Buat outlet pertama Anda terlebih dahulu sebelum mengatur desain dan prefix struk."
        action={
          <Link href="/admin/outlets/new" className={buttonVariants({ variant: 'primary' })}>
            Tambah Outlet
          </Link>
        }
      />
    )
  }

  const headerAction = (
    <div className="flex flex-wrap items-center gap-2">
      {propOutletId ? (
        <Badge tone="info" icon={Store}>
          {settingsQuery.data?.outlet_name || currentOutlet?.name || propOutletId}
        </Badge>
      ) : (
        <label className="flex items-center gap-2">
          <span className="text-pos-xs font-medium text-fg-muted">Outlet:</span>
          <Select
            aria-label="Pilih outlet untuk desain struk"
            value={resolvedOutletId}
            onChange={(e) => switchOutlet(e.target.value)}
            className="h-10 w-56 text-pos-sm"
          >
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </label>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {propOutletId ? (
          <Link
            href="/admin/outlets"
            className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke Daftar Outlet
          </Link>
        ) : null}

        <PageHeader
          title="Desain & Prefix Struk"
          description="Atur kode prefix transaksi dan tampilan struk thermal yang dicetak di kasir."
          action={headerAction}
        />
      </div>

      {settingsQuery.isPending ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[540px] lg:col-span-7" />
          <Skeleton className="h-[540px] lg:col-span-5" />
        </div>
      ) : settingsQuery.error || !settingsQuery.data ? (
        <Banner tone="danger">
          Gagal memuat pengaturan struk untuk outlet{' '}
          <span className="font-mono">{resolvedOutletId}</span>.
        </Banner>
      ) : (
        <ReceiptDesignerForm
          key={settingsQuery.data.outlet_id}
          initialSettings={settingsQuery.data}
          outletCount={outlets.length}
          planName={access.planName}
          fallbackCanCustomize={access.hasAccess}
        />
      )}
    </div>
  )
}

function ReceiptDesignerForm({
  initialSettings,
  outletCount,
  planName,
  fallbackCanCustomize,
}: {
  initialSettings: ReceiptSettingsResponse
  outletCount: number
  planName: string
  fallbackCanCustomize: boolean
}) {
  const outletId = initialSettings.outlet_id
  const updateMut = useUpdateReceiptSettings(outletId)

  const [prefix, setPrefix] = React.useState(initialSettings.receipt_prefix)
  const [template, setTemplate] = React.useState<ReceiptTemplateConfig>(initialSettings.template)
  const [applyToAll, setApplyToAll] = React.useState(false)
  const [isUploadingLogo, setIsUploadingLogo] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  const canCustomize = initialSettings.can_customize_receipt ?? fallbackCanCustomize
  const isPrefixValid = prefix.length >= 2 && prefix.length <= 6
  const sampleCode = `${prefix.length >= 2 ? prefix : 'GNV'}-261202-A7F3`

  const updateField = <K extends keyof ReceiptTemplateConfig>(
    key: K,
    value: ReceiptTemplateConfig[K],
  ) => {
    setTemplate((prev) => ({ ...prev, [key]: value }))
  }

  const handleSavePrefix = async () => {
    if (!isPrefixValid) {
      toast.error('Prefix struk harus 2 sampai 6 karakter huruf kapital/angka.')
      return
    }
    try {
      const updated = await updateMut.mutateAsync({
        receipt_prefix: prefix,
        apply_to_all_outlets: applyToAll,
      })
      setPrefix(updated.receipt_prefix)
      setTemplate(updated.template)
      toast.success(
        applyToAll
          ? 'Prefix kode struk disimpan ke semua outlet.'
          : 'Prefix kode struk berhasil disimpan.',
      )
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan prefix struk')
    }
  }

  const handleSaveTemplate = async () => {
    if (!isPrefixValid) {
      toast.error('Prefix struk harus 2 sampai 6 karakter huruf kapital/angka.')
      return
    }
    try {
      const updated = await updateMut.mutateAsync({
        receipt_prefix: prefix,
        template,
        apply_to_all_outlets: applyToAll,
      })
      setPrefix(updated.receipt_prefix)
      setTemplate(updated.template)
      toast.success(
        applyToAll
          ? 'Desain struk disimpan & disalin ke semua outlet.'
          : 'Pengaturan desain struk berhasil disimpan.',
      )
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan desain struk')
    }
  }

  const handleResetDefault = () => {
    setTemplate({ ...DEFAULT_RECEIPT_TEMPLATE })
    toast.info('Template dikembalikan ke pengaturan default. Tekan Simpan untuk menerapkan.')
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ACCEPTED_LOGO_TYPES.includes(file.type)) {
      toast.error('Format logo harus JPG, PNG, atau WebP.')
      return
    }
    if (file.size > MAX_LOGO_SIZE_MB * 1024 * 1024) {
      toast.error(`Ukuran file logo maksimal ${MAX_LOGO_SIZE_MB}MB.`)
      return
    }

    setIsUploadingLogo(true)
    try {
      const url = await uploadImage(file, {
        purpose: 'profiles',
        outletId,
        compress: true,
      })
      setTemplate((prev) => ({ ...prev, logo_url: url, show_logo: true }))
      toast.success('Logo struk berhasil diunggah.')
    } catch (err) {
      toastApiError(err, 'Gagal mengunggah logo struk')
    } finally {
      setIsUploadingLogo(false)
    }
  }

  const applyAllControl = (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3 py-2 text-pos-sm">
      <input
        type="checkbox"
        checked={applyToAll}
        onChange={(e) => setApplyToAll(e.target.checked)}
        disabled={updateMut.isPending}
        className="size-4 accent-accent"
      />
      <span className="font-medium text-fg">
        Salin ke semua outlet{outletCount > 1 ? ` (${outletCount} cabang)` : ''}
      </span>
    </label>
  )

  return (
    <div className="flex flex-col gap-5">
      {/* Bar Opsi Multi-Outlet */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg-muted/60 px-4 py-3">
        <div className="flex items-center gap-2 text-pos-sm text-fg-muted">
          <Receipt className="size-4 text-accent" aria-hidden="true" />
          <span>
            Outlet aktif: <strong className="text-fg">{initialSettings.outlet_name}</strong>
          </span>
        </div>
        {applyAllControl}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Kontrol Konfigurasi */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Card 1: Prefix Kode Struk (Gratis untuk Semua Paket) */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Prefix Kode Struk</CardTitle>
                <Badge tone="success" icon={Check}>
                  Gratis untuk Semua Paket
                </Badge>
              </div>
              <CardDescription>
                Tentukan 2–6 huruf/angka kapital di awal setiap nomor struk transaksi kasir.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
                <Field
                  label="Kode Prefix"
                  htmlFor="receipt-prefix-input"
                  required
                  hint="Hanya A–Z dan 0–9 (2–6 karakter)."
                  error={
                    !isPrefixValid
                      ? 'Prefix wajib 2–6 karakter huruf kapital atau angka.'
                      : undefined
                  }
                >
                  <Input
                    id="receipt-prefix-input"
                    value={prefix}
                    maxLength={6}
                    invalid={!isPrefixValid}
                    placeholder="GNV"
                    onChange={(e) => setPrefix(sanitizeReceiptPrefix(e.target.value))}
                    className="font-mono uppercase tracking-wider"
                  />
                </Field>

                <div className="flex flex-col gap-1.5">
                  <span className="text-pos-sm font-medium text-fg">Contoh Kode Struk</span>
                  <div className="flex h-touch items-center rounded-md border border-border bg-bg-muted px-3 font-mono text-pos-base font-bold text-accent">
                    {sampleCode}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!isPrefixValid || updateMut.isPending}
                  onClick={handleSavePrefix}
                >
                  {updateMut.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Simpan Prefix
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Banner Plan Gate saat Free */}
          {!canCustomize ? <ReceiptPlanGateBanner planName={planName} /> : null}

          {/* Card 2: Desain Struk Kustom (Paket Pro) */}
          <Card className={cn(!canCustomize && 'opacity-85')}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Desain Struk Kustom</CardTitle>
                <Badge tone={canCustomize ? 'info' : 'warning'} icon={canCustomize ? Sparkles : Lock}>
                  {canCustomize ? 'Paket Pro Aktif' : 'Paket Pro'}
                </Badge>
              </div>
              <CardDescription>
                Sesuaikan logo toko, informasi header, visibilitas rincian, pemisah, dan footer.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              {/* Upload Logo */}
              <div className="space-y-3 rounded-lg border border-border bg-bg-muted/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-pos-sm font-semibold text-fg">Logo Toko pada Struk</p>
                    <p className="text-pos-xs text-fg-muted">
                      Disarankan logo monokrom/kontras tinggi (PNG/JPG/WebP, maks 5MB).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-pos-xs text-fg-muted">Tampilkan Logo</span>
                    <Switch
                      aria-label="Tampilkan logo di struk"
                      checked={template.show_logo}
                      disabled={!canCustomize || updateMut.isPending}
                      onCheckedChange={(v) => updateField('show_logo', v)}
                    />
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_LOGO_TYPES.join(',')}
                  onChange={handleLogoUpload}
                  disabled={!canCustomize || isUploadingLogo || updateMut.isPending}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-3">
                  {template.logo_url ? (
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={template.logo_url}
                        alt="Preview logo struk"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  ) : null}

                  <Button
                    variant="neutral"
                    size="sm"
                    disabled={!canCustomize || isUploadingLogo || updateMut.isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isUploadingLogo ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <UploadCloud className="size-4" aria-hidden="true" />
                    )}
                    {template.logo_url ? 'Ganti Logo' : 'Unggah Logo'}
                  </Button>

                  {template.logo_url ? (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={!canCustomize || isUploadingLogo || updateMut.isPending}
                      onClick={() => updateField('logo_url', '')}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Hapus Logo
                    </Button>
                  ) : null}
                </div>
              </div>

              {/* Informasi Header */}
              <div className="space-y-4">
                <h3 className="text-pos-sm font-semibold text-fg">Header &amp; Identitas Toko</h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Judul Header" htmlFor="header-title">
                    <Input
                      id="header-title"
                      value={template.header_title}
                      disabled={!canCustomize || updateMut.isPending}
                      placeholder={initialSettings.business_name || 'Nama Toko'}
                      onChange={(e) => updateField('header_title', e.target.value)}
                    />
                  </Field>

                  <Field label="Subjudul / Nama Cabang" htmlFor="header-subtitle">
                    <Input
                      id="header-subtitle"
                      value={template.header_subtitle}
                      disabled={!canCustomize || updateMut.isPending}
                      placeholder={initialSettings.outlet_name || 'Cabang Utama'}
                      onChange={(e) => updateField('header_subtitle', e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Nomor Telepon / WhatsApp" htmlFor="phone-override">
                    <Input
                      id="phone-override"
                      value={template.phone_override}
                      disabled={!canCustomize || updateMut.isPending}
                      placeholder="0812-3456-7890"
                      onChange={(e) => updateField('phone_override', e.target.value)}
                    />
                  </Field>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-pos-sm font-medium text-fg">Perataan Header</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { value: 'CENTER', label: 'Rata Tengah', icon: AlignCenter },
                          { value: 'LEFT', label: 'Rata Kiri', icon: AlignLeft },
                        ] as const
                      ).map(({ value, label, icon: Icon }) => (
                        <button
                          key={value}
                          type="button"
                          disabled={!canCustomize || updateMut.isPending}
                          onClick={() => updateField('header_alignment', value)}
                          className={cn(
                            'flex h-touch items-center justify-center gap-1.5 rounded-md border text-pos-sm font-medium transition-colors',
                            template.header_alignment === value
                              ? 'border-accent bg-accent-subtle text-accent'
                              : 'border-border-strong bg-surface text-fg-muted hover:text-fg',
                            (!canCustomize || updateMut.isPending) &&
                              'cursor-not-allowed opacity-50',
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <Field label="Catatan Header (opsional)" htmlFor="header-note">
                  <Input
                    id="header-note"
                    value={template.header_note}
                    disabled={!canCustomize || updateMut.isPending}
                    placeholder="IG: @godinovcoffee • WiFi: KopiEnak"
                    onChange={(e) => updateField('header_note', e.target.value)}
                  />
                </Field>

                <ToggleRow
                  label="Tampilkan Alamat Outlet"
                  description={initialSettings.outlet_address || 'Alamat outlet belum diisi.'}
                  checked={template.show_address}
                  disabled={!canCustomize || updateMut.isPending}
                  onCheckedChange={(v) => updateField('show_address', v)}
                />
              </div>

              {/* Visibilitas Field Transaksi */}
              <div className="space-y-3">
                <h3 className="text-pos-sm font-semibold text-fg">Visibilitas Detail Struk</h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <ToggleRow
                    label="Nama Kasir"
                    checked={template.show_cashier}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_cashier', v)}
                  />
                  <ToggleRow
                    label="Nama Pelanggan"
                    checked={template.show_customer}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_customer', v)}
                  />
                  <ToggleRow
                    label="Catatan Item Pesanan"
                    checked={template.show_item_notes}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_item_notes', v)}
                  />
                  <ToggleRow
                    label="Rincian Diskon & Subtotal"
                    checked={template.show_discount_breakdown}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_discount_breakdown', v)}
                  />
                  <ToggleRow
                    label="Detail Bayar & Kembalian"
                    checked={template.show_payment_detail}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_payment_detail', v)}
                  />
                  <ToggleRow
                    label="Kode QR Verifikasi Struk"
                    checked={template.show_qr_code}
                    disabled={!canCustomize || updateMut.isPending}
                    onCheckedChange={(v) => updateField('show_qr_code', v)}
                  />
                </div>
              </div>

              {/* Gaya Pemisah */}
              <div className="space-y-2">
                <span className="text-pos-sm font-medium text-fg">Gaya Garis Pemisah</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SEPARATOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canCustomize || updateMut.isPending}
                      onClick={() => updateField('separator_style', opt.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-2.5 text-center transition-colors',
                        template.separator_style === opt.value
                          ? 'border-accent bg-accent-subtle text-accent'
                          : 'border-border-strong bg-surface text-fg-muted hover:text-fg',
                        (!canCustomize || updateMut.isPending) &&
                          'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span className="font-mono text-pos-xs">{opt.sample}</span>
                      <span className="text-pos-xs font-medium">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Footer Text */}
              <Field label="Teks Footer Struk" htmlFor="footer-text">
                <Textarea
                  id="footer-text"
                  rows={3}
                  value={template.footer_text}
                  disabled={!canCustomize || updateMut.isPending}
                  placeholder="Terima kasih atas kunjungan Anda!"
                  onChange={(e) => updateField('footer_text', e.target.value)}
                />
              </Field>

              {/* Watermark */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-bg-muted/40 p-3.5">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-pos-sm font-semibold text-fg">
                      Hilangkan Watermark Godinov POS
                    </span>
                    {!canCustomize ? (
                      <Badge tone="warning" icon={Lock}>
                        Wajib tampil pada paket Free
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-pos-xs text-fg-muted">
                    {canCustomize
                      ? 'Aktifkan untuk menyembunyikan logo & tulisan Powered by Godinov POS di bagian bawah struk.'
                      : 'Upgrade ke paket Pro untuk mencetak struk bersih tanpa watermark Godinov POS.'}
                  </p>
                </div>
                <Switch
                  aria-label="Hilangkan Watermark Godinov POS"
                  checked={canCustomize ? !template.show_watermark : false}
                  disabled={!canCustomize || updateMut.isPending}
                  onCheckedChange={(hide) => updateField('show_watermark', !hide)}
                />
              </div>

              {/* Tombol Aksi */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button
                  variant="neutral"
                  disabled={!canCustomize || updateMut.isPending}
                  onClick={handleResetDefault}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset Default
                </Button>

                <Button
                  variant="primary"
                  disabled={!canCustomize || !isPrefixValid || updateMut.isPending}
                  onClick={handleSaveTemplate}
                >
                  {updateMut.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Simpan Pengaturan
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Kolom Kanan: Sticky Live Thermal Simulator */}
        <div className="lg:sticky lg:top-6 lg:col-span-5">
          <ReceiptPreviewSimulator
            prefix={prefix}
            template={template}
            businessName={initialSettings.business_name}
            outletName={initialSettings.outlet_name}
            outletAddress={initialSettings.outlet_address}
            canCustomize={canCustomize}
          />
        </div>
      </div>
    </div>
  )
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-pos-sm font-medium text-fg">{label}</p>
        {description ? <p className="truncate text-pos-xs text-fg-muted">{description}</p> : null}
      </div>
      <Switch
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}
