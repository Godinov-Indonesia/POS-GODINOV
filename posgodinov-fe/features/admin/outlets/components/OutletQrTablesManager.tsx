'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  QrCode,
  Save,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import QRCode from 'qrcode'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, EmptyState, Skeleton } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { toastApiError } from '@/components/ui/toaster'
import { MenuSubdomainBanner } from '@/features/admin/outlets/components/MenuSubdomainBanner'
import {
  useCreateOutletTables,
  useDeleteOutletTable,
  useOutletTables,
  useUpdateOutletMenuSettings,
  useUpdateOutletTable,
} from '@/features/admin/outlets/hooks/useOutletTables'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { getBusinessPaymentStatus } from '@/lib/api/endpoints/subscription'
import { uploadImage } from '@/lib/api/endpoints/uploads'
import { queryKeys } from '@/lib/query/keys'
import type { OutletTable } from '@/lib/types/api'

function QrPreviewImage({ value, label }: { value: string; label: string }) {
  const [dataUrl, setDataUrl] = React.useState<string>('')

  React.useEffect(() => {
    let active = true
    if (!value) return
    QRCode.toDataURL(value, { width: 420, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setDataUrl(url)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [value])

  if (!dataUrl) {
    return (
      <div className="flex size-44 items-center justify-center rounded-lg border border-border bg-surface-muted text-pos-xs text-fg-muted">
        Membuat QR...
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt={`QR ${label}`}
      className="size-44 rounded-lg border border-border bg-white p-1.5 object-contain"
    />
  )
}

async function downloadQrPng(url: string, filename: string) {
  try {
    const dataUrl = await QRCode.toDataURL(url, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: 'H',
    })
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = filename
    a.click()
  } catch {
    toast.error('Gagal mengunduh gambar QR')
  }
}

function copyUrl(url: string) {
  void navigator.clipboard.writeText(url)
  toast.success('Tautan QR disalin')
}

export function OutletQrTablesManager({
  outletId,
  showBackLink = true,
}: {
  outletId: string
  showBackLink?: boolean
}) {
  const { data, isPending, error } = useOutletTables(outletId)
  const { data: paymentStatus, isPending: isPaymentStatusPending } = useQuery({
    queryKey: queryKeys.paymentStatus(),
    queryFn: getBusinessPaymentStatus,
  })
  const settingsMut = useUpdateOutletMenuSettings(outletId)
  const createMut = useCreateOutletTables(outletId)
  const updateMut = useUpdateOutletTable(outletId)
  const deleteMut = useDeleteOutletTable(outletId)

  const [singleCode, setSingleCode] = React.useState('')
  const [singleLabel, setSingleLabel] = React.useState('')

  const [bulkPrefix, setBulkPrefix] = React.useState('M')
  const [bulkStart, setBulkStart] = React.useState('1')
  const [bulkEnd, setBulkEnd] = React.useState('10')

  // Lazy cover image upload state (diunggah ke Cloudinary HANYA saat tombol Simpan diklik)
  const coverInputRef = React.useRef<HTMLInputElement | null>(null)
  const [pendingCoverFile, setPendingCoverFile] = React.useState<File | null>(null)
  const [localCoverPreview, setLocalCoverPreview] = React.useState<string | null>(null)
  const [coverRemoved, setCoverRemoved] = React.useState(false)
  const [isSavingCover, setIsSavingCover] = React.useState(false)

  React.useEffect(() => {
    // Reset local draft saat berganti outlet aktif
    setPendingCoverFile(null)
    setCoverRemoved(false)
  }, [outletId])

  React.useEffect(() => {
    if (!pendingCoverFile) {
      setLocalCoverPreview(null)
      return
    }
    const objectUrl = URL.createObjectURL(pendingCoverFile)
    setLocalCoverPreview(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [pendingCoverFile])

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat data QR meja outlet')
  }, [error])

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!data) {
    return (
      <Banner tone="danger">
        Outlet <span className="font-mono">{outletId}</span> tidak ditemukan.
      </Banner>
    )
  }

  const { outlet, menu_subdomain: menuSubdomain, takeaway_qr_url: takeawayUrl, tables } = data
  const tableList = tables ?? []

  const handleSingleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!singleCode.trim()) return
    createMut.mutate(
      {
        table_code: singleCode.trim().toUpperCase(),
        label: singleLabel.trim() || `Meja ${singleCode.trim().toUpperCase()}`,
      },
      {
        onSuccess: () => {
          setSingleCode('')
          setSingleLabel('')
          toast.success('Meja QR berhasil ditambahkan')
        },
        onError: (err) => toastApiError(err, 'Gagal menambahkan meja'),
      },
    )
  }

  const handleBulkCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const start = Number.parseInt(bulkStart, 10)
    const end = Number.parseInt(bulkEnd, 10)
    if (Number.isNaN(start) || Number.isNaN(end) || end < start || start < 1) {
      toast.error('Rentang nomor meja tidak valid')
      return
    }
    createMut.mutate(
      { prefix: bulkPrefix.trim().toUpperCase() || 'M', start, end },
      {
        onSuccess: () => toast.success(`Meja ${bulkPrefix}${bulkStart}..${end} dibuat`),
        onError: (err) => toastApiError(err, 'Gagal membuat meja massal'),
      },
    )
  }

  const handleToggleTable = (tbl: OutletTable, next: boolean) => {
    updateMut.mutate(
      { tableId: tbl.id, body: { is_active: next } },
      {
        onSuccess: () => toast.success(`${tbl.label} ${next ? 'diaktifkan' : 'dinonaktifkan'}`),
        onError: (err) => toastApiError(err, 'Gagal memperbarui status meja'),
      },
    )
  }

  const handleDeleteTable = (tbl: OutletTable) => {
    deleteMut.mutate(tbl.id, {
      onSuccess: () => toast.success(`${tbl.label} dihapus`),
      onError: (err) => toastApiError(err, 'Gagal menghapus meja'),
    })
  }

  const savedCoverUrl = outlet.cover_image_url || null
  const activeCoverPreview = localCoverPreview ?? (coverRemoved ? null : savedCoverUrl)
  const hasCoverChanges = Boolean(pendingCoverFile) || (coverRemoved && Boolean(savedCoverUrl))

  const handleSelectCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Pilih file gambar (JPG, PNG, atau WebP)')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 10 MB')
      return
    }
    setPendingCoverFile(file)
    setCoverRemoved(false)
  }

  const handleRemoveCover = () => {
    setPendingCoverFile(null)
    setCoverRemoved(true)
  }

  const handleSaveCover = async () => {
    if (!hasCoverChanges || isSavingCover) return
    setIsSavingCover(true)
    try {
      let nextCoverUrl: string = savedCoverUrl ?? ''
      if (pendingCoverFile) {
        nextCoverUrl = await uploadImage(pendingCoverFile, {
          purpose: 'general',
          outletId,
        })
      } else if (coverRemoved) {
        nextCoverUrl = ''
      }
      await settingsMut.mutateAsync({ cover_image_url: nextCoverUrl })
      setPendingCoverFile(null)
      setCoverRemoved(false)
      toast.success(
        nextCoverUrl
          ? 'Foto cover QR Menu berhasil disimpan'
          : 'Foto cover QR Menu berhasil dihapus',
      )
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan foto cover menu')
    } finally {
      setIsSavingCover(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 print:hidden">
        {showBackLink ? (
          <Link
            href="/admin/outlets"
            className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke Daftar Outlet
          </Link>
        ) : null}
        <PageHeader
          title={`QR Meja & Self-Order — ${outlet.name}`}
          description={`Serial outlet ${outlet.serial_outlet || outlet.serial_tenant}. Pelanggan scan QR di meja untuk langsung memesan & membayar.`}
          action={
            <Button variant="neutral" data-tour="tables-print-all-btn" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" />
              Cetak Semua Kartu QR
            </Button>
          }
        />
      </div>

      <div className="print:hidden flex flex-col gap-4">
        <div data-tour="tables-subdomain-banner">
          <MenuSubdomainBanner outletId={outletId} />
        </div>

        {!menuSubdomain && (
          <Banner tone="warning">
            Atur subdomain menu di atas terlebih dahulu agar tautan QR langsung mengarah ke{' '}
            <span className="font-mono font-semibold">{'{bisnisanda}.domainpossaya.id'}</span>.
          </Banner>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pengaturan Pembayaran Customer</CardTitle>
              <CardDescription>
                Status QRIS Dinamis mengikuti pengaturan pembayaran bisnis. Anda dapat mengizinkan
                opsi Bayar di Kasir untuk outlet ini.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-pos-xs font-medium text-fg-muted">QRIS Dinamis:</span>
                  {isPaymentStatusPending ? (
                    <Badge tone="neutral">Memeriksa...</Badge>
                  ) : paymentStatus?.dynamic_qris_enabled ? (
                    <Badge tone="success" icon={CheckCircle2}>
                      Aktif
                    </Badge>
                  ) : paymentStatus?.merchant_payment_mode === 'DISABLED' ? (
                    <Badge tone="neutral" icon={XCircle}>
                      Nonaktif
                    </Badge>
                  ) : paymentStatus && !paymentStatus.xendit_sub_account_id ? (
                    <Badge tone="warning" icon={Clock}>
                      Belum Terhubung
                    </Badge>
                  ) : paymentStatus ? (
                    <Badge tone="warning" icon={Clock}>
                      Menunggu Verifikasi Xendit
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Belum Tersedia</Badge>
                  )}
                </div>
                <Link
                  href="/admin/settings/payment"
                  className="inline-flex items-center gap-1 text-pos-xs font-semibold text-accent hover:underline"
                >
                  <span>
                    {paymentStatus &&
                    !paymentStatus.xendit_sub_account_id &&
                    paymentStatus.merchant_payment_mode !== 'DISABLED'
                      ? 'Hubungkan Xendit'
                      : 'Status Pembayaran'}
                  </span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-fg">Izinkan Bayar di Kasir</p>
                  <p className="text-pos-xs text-fg-muted">
                    Order tetap masuk ke antrean kasir Android dengan badge antrean belum dibayar.
                  </p>
                </div>
                <div data-tour="tables-pay-cashier-switch">
                  <Switch
                    checked={outlet.menu_pay_at_counter_enabled ?? true}
                    disabled={settingsMut.isPending}
                    aria-label="Izinkan Bayar di Kasir"
                    onCheckedChange={(checked) => {
                      settingsMut.mutate(
                        { menu_pay_at_counter_enabled: checked },
                        {
                          onSuccess: () =>
                            toast.success(
                              checked
                                ? 'Bayar di Kasir diaktifkan'
                                : 'Bayar di Kasir dinonaktifkan',
                            ),
                          onError: (err) => toastApiError(err, 'Gagal mengubah pengaturan'),
                        },
                      )
                    }}
                  />
                </div>
              </div>

              {/* Foto Cover Menu (16:9 Landscape — Lazy Upload on Save) */}
              <div className="flex flex-col gap-3 border-t border-border pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-fg">Foto Cover Menu (16:9 / Landscape)</p>
                    <p className="text-pos-xs text-fg-muted">
                      Tampil sebagai banner atas di halaman QR Menu pelanggan. Opsional.
                    </p>
                  </div>
                  {pendingCoverFile ? (
                    <Badge tone="warning">Belum disimpan</Badge>
                  ) : null}
                </div>

                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleSelectCoverFile}
                />

                {activeCoverPreview ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-bg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeCoverPreview}
                      alt={`Cover QR Menu ${outlet.name}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={isSavingCover}
                    className="flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-bg/60 px-4 text-center transition-colors hover:border-[#004AC6]/50 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ImagePlus className="size-7 text-fg-muted" aria-hidden="true" />
                    <span className="text-pos-xs font-medium text-fg">
                      Pilih Foto Cover Banner (16:9)
                    </span>
                    <span className="text-[11px] text-fg-muted">
                      JPG, PNG, atau WebP · Baru diunggah saat Anda menekan Simpan
                    </span>
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      disabled={isSavingCover}
                      onClick={() => coverInputRef.current?.click()}
                    >
                      <ImagePlus className="size-3.5" aria-hidden="true" />
                      {activeCoverPreview ? 'Ganti' : 'Pilih Foto'}
                    </Button>
                    {activeCoverPreview ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSavingCover}
                        onClick={handleRemoveCover}
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Hapus
                      </Button>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasCoverChanges || isSavingCover}
                    onClick={() => void handleSaveCover()}
                    className="bg-[#004AC6] text-white hover:bg-[#003EA8] disabled:opacity-50"
                  >
                    {isSavingCover ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="size-3.5" aria-hidden="true" />
                    )}
                    {isSavingCover ? 'Menyimpan...' : 'Simpan'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Buat Banyak Meja Sekaligus</CardTitle>
              <CardDescription>
                Contoh: prefiks <span className="font-mono">M</span>, 1 sampai 20 menghasilkan M01
                hingga M20 lengkap dengan tanda tangan HMAC anti-ubah nomor meja.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form
                onSubmit={handleBulkCreate}
                data-tour="tables-bulk-generator"
                className="flex flex-wrap items-end gap-2"
              >
                <div className="w-20">
                  <label className="mb-1 block text-pos-xs text-fg-muted">Prefiks</label>
                  <Input
                    value={bulkPrefix}
                    onChange={(e) => setBulkPrefix(e.target.value.toUpperCase())}
                    maxLength={8}
                    className="font-mono"
                  />
                </div>
                <div className="w-20">
                  <label className="mb-1 block text-pos-xs text-fg-muted">Dari</label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={bulkStart}
                    onChange={(e) => setBulkStart(e.target.value)}
                  />
                </div>
                <div className="w-20">
                  <label className="mb-1 block text-pos-xs text-fg-muted">Sampai</label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={bulkEnd}
                    onChange={(e) => setBulkEnd(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="primary" disabled={createMut.isPending}>
                  <Sparkles className="size-4" aria-hidden="true" />
                  Generate Meja
                </Button>
              </form>

              <form
                onSubmit={handleSingleCreate}
                data-tour="tables-single-form"
                className="flex flex-wrap items-end gap-2 border-t border-border pt-3"
              >
                <div className="w-28">
                  <label className="mb-1 block text-pos-xs text-fg-muted">Kode Meja</label>
                  <Input
                    value={singleCode}
                    onChange={(e) => setSingleCode(e.target.value.toUpperCase())}
                    placeholder="VIP-01"
                    className="font-mono"
                  />
                </div>
                <div className="flex-1 min-w-[140px]">
                  <label className="mb-1 block text-pos-xs text-fg-muted">Label Tampil</label>
                  <Input
                    value={singleLabel}
                    onChange={(e) => setSingleLabel(e.target.value)}
                    placeholder="Ruang VIP 1"
                  />
                </div>
                <Button
                  type="submit"
                  variant="neutral"
                  disabled={createMut.isPending || !singleCode.trim()}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Tambah 1 Meja
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Kartu Takeaway + Daftar Meja */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card data-tour="tables-takeaway-qr" className="border-dashed border-accent/60 break-inside-avoid">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <Badge tone="info">TAKEAWAY</Badge>
              <span className="font-mono text-pos-xs text-fg-muted">Bawa Pulang</span>
            </div>
            <CardTitle className="text-base">{outlet.name}</CardTitle>
            <CardDescription>QR khusus pelanggan tanpa meja / Takeaway</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            <QrPreviewImage value={takeawayUrl} label="TAKEAWAY" />
            <p className="w-full truncate rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-fg-muted">
              {takeawayUrl}
            </p>
            <div className="flex w-full gap-2 print:hidden">
              <Button
                variant="neutral"
                size="sm"
                className="flex-1"
                onClick={() => copyUrl(takeawayUrl)}
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Salin
              </Button>
              <Button
                variant="neutral"
                size="sm"
                className="flex-1"
                onClick={() =>
                  void downloadQrPng(takeawayUrl, `qr-${outlet.serial_outlet}-takeaway.png`)
                }
              >
                <Download className="size-3.5" aria-hidden="true" />
                Unduh PNG
              </Button>
            </div>
          </CardContent>
        </Card>

        {tableList.map((tbl, idx) => (
          <Card
            key={tbl.id}
            data-tour={idx === 0 ? 'tables-grid-card' : undefined}
            className="break-inside-avoid"
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={tbl.is_active ? 'success' : 'neutral'}>{tbl.table_code}</Badge>
                <div className="flex items-center gap-2 print:hidden">
                  <Switch
                    checked={tbl.is_active}
                    aria-label={`Aktifkan ${tbl.label}`}
                    onCheckedChange={(next) => handleToggleTable(tbl, next)}
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteTable(tbl)}
                    className="rounded p-1 text-fg-muted hover:bg-surface-muted hover:text-danger-text"
                    title="Hapus meja"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <CardTitle className="text-base">{tbl.label}</CardTitle>
              <CardDescription>{outlet.name} — Scan untuk pesan</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3">
              <QrPreviewImage value={tbl.qr_url ?? ''} label={tbl.label} />
              <p className="w-full truncate rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-fg-muted">
                {tbl.qr_url}
              </p>
              <div className="flex w-full gap-2 print:hidden">
                <Button
                  variant="neutral"
                  size="sm"
                  className="flex-1"
                  onClick={() => copyUrl(tbl.qr_url ?? '')}
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                  Salin
                </Button>
                <Button
                  variant="neutral"
                  size="sm"
                  className="flex-1"
                  onClick={() =>
                    void downloadQrPng(
                      tbl.qr_url ?? '',
                      `qr-${outlet.serial_outlet}-${tbl.table_code}.png`,
                    )
                  }
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Unduh PNG
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!tableList.length && (
        <EmptyState
          icon={QrCode}
          title="Belum ada meja terdaftar"
          description="Gunakan generator di atas untuk membuat QR meja secara dinamis untuk outlet ini."
        />
      )}
    </div>
  )
}
