'use client'

import {
  BookOpen,
  Calendar,
  CreditCard,
  Crown,
  Download,
  Info,
  Lock,
  TrendingUp,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { Banner, EmptyState, Skeleton, SkeletonTable } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Money, Num, formatPercent } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toast, toastApiError } from '@/components/ui/toaster'
import {
  useBookkeeping,
  useDateRange,
  useExportBookkeepingExcel,
  useReportPlanPolicy,
} from '@/features/admin/reports/hooks/useReports'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/constants/payment'
import {
  formatDateId,
  formatDateRangeId,
  isRangeWithinLimit,
  lastNDays,
  monthToDate,
  rangeLengthDays,
} from '@/lib/time'
import { cn } from '@/lib/utils/cn'

type BookkeepingPreset = {
  key: '30d' | 'mtd' | '3m' | '6m' | '1y'
  label: string
  days: number | null
  proOnly: boolean
}

const BOOKKEEPING_PRESETS: BookkeepingPreset[] = [
  { key: '30d', label: '30 Hari', days: 30, proOnly: false },
  { key: 'mtd', label: 'Bulan Ini', days: null, proOnly: false },
  { key: '3m', label: '3 Bulan', days: 90, proOnly: true },
  { key: '6m', label: '6 Bulan', days: 180, proOnly: true },
  { key: '1y', label: '1 Tahun', days: 365, proOnly: true },
]

export function BookkeepingPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Pembukuan & Laba Rugi"
        description="Rekap penjualan kotor, diskon, retur, estimasi HPP, belanja restock, waste, dan selisih kas untuk pencatatan akuntansi."
      />
      <OutletGuard>{(outletId) => <BookkeepingContent outletId={outletId} />}</OutletGuard>
    </div>
  )
}

function BookkeepingContent({ outletId }: { outletId: string }) {
  const [range, setRange] = useDateRange(30)
  const [customOpen, setCustomOpen] = React.useState(false)
  const [draftStart, setDraftStart] = React.useState(range.start)
  const [draftEnd, setDraftEnd] = React.useState(range.end)
  const [lockedNotice, setLockedNotice] = React.useState<string | null>(null)

  const { maxHistoryDays, isUnlimitedHistory, canExportReports, planName } = useReportPlanPolicy()
  const { data, isPending, error } = useBookkeeping(outletId, range, maxHistoryDays)
  const exportMutation = useExportBookkeepingExcel(outletId)
  const effectiveCanExport = data?.canExportExcel ?? canExportReports
  const minAllowedDate =
    !isUnlimitedHistory && maxHistoryDays !== null ? lastNDays(maxHistoryDays).start : undefined

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat data pembukuan')
  }, [error])

  const rangeValid = isRangeWithinLimit(range, maxHistoryDays)
  const currentDays = rangeLengthDays(range)
  const draftDays = rangeLengthDays({ start: draftStart, end: draftEnd })
  const isDraftInvalid = draftDays < 1
  const isDraftOverLimit = maxHistoryDays !== null && draftDays > maxHistoryDays

  const activePresetKey = React.useMemo(() => {
    if (customOpen) return 'custom'
    for (const p of BOOKKEEPING_PRESETS) {
      const candidate = p.days === null ? monthToDate() : lastNDays(p.days)
      if (candidate.start === range.start && candidate.end === range.end) {
        return p.key
      }
    }
    return 'custom'
  }, [range.start, range.end, customOpen])

  const handleSelectPreset = (preset: BookkeepingPreset) => {
    if (preset.proOnly && !isUnlimitedHistory) {
      setLockedNotice(
        `Rentang "${preset.label}" membutuhkan paket Pro atau Enterprise. Paket ${planName} mendukung riwayat maksimal ${maxHistoryDays ?? 30} hari.`,
      )
      return
    }
    setLockedNotice(null)
    setCustomOpen(false)
    let next = preset.days === null ? monthToDate() : lastNDays(preset.days)
    if (
      preset.days === null &&
      !isUnlimitedHistory &&
      maxHistoryDays !== null &&
      rangeLengthDays(next) > maxHistoryDays
    ) {
      next = { start: lastNDays(maxHistoryDays).start, end: next.end }
    }
    setDraftStart(next.start)
    setDraftEnd(next.end)
    setRange(next)
  }

  const toggleCustom = () => {
    setCustomOpen((prev) => {
      const next = !prev
      if (next) {
        setDraftStart(range.start)
        setDraftEnd(range.end)
      }
      return next
    })
  }

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault()
    if (isDraftInvalid) return
    if (isDraftOverLimit) {
      setLockedNotice(
        `Rentang ${draftDays} hari melebihi batas ${maxHistoryDays} hari pada paket ${planName}.`,
      )
      return
    }
    setLockedNotice(null)
    setRange({ start: draftStart, end: draftEnd })
    setCustomOpen(false)
  }

  const handleExportExcel = async () => {
    if (!effectiveCanExport) {
      toast.error('Ekspor Excel (.xlsx) hanya tersedia untuk paket Pro & Enterprise.')
      return
    }
    try {
      const filename = await exportMutation.mutateAsync(range)
      toast.success(`File ${filename} berhasil diunduh.`)
    } catch (err) {
      toastApiError(err, 'Gagal mengekspor Excel pembukuan')
    }
  }

  const paymentEntries = React.useMemo(() => {
    const entries = Object.entries(data?.paymentBreakdownMinor ?? {})
    const total = entries.reduce((sum, [, minor]) => sum + minor, 0)
    return entries
      .sort((a, b) => b[1] - a[1])
      .map(([method, amountMinor]) => ({
        method,
        label: PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method,
        amountMinor,
        pct: total > 0 ? (amountMinor / total) * 100 : 0,
      }))
  }, [data?.paymentBreakdownMinor])

  return (
    <div className="flex flex-col gap-5">
      {/* ── Toolbar Filter Rentang Panjang & Ekspor Excel ─────────────────── */}
      <Card data-tour="bookkeeping-toolbar">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {BOOKKEEPING_PRESETS.map((preset) => {
                const locked = preset.proOnly && !isUnlimitedHistory
                const active = activePresetKey === preset.key
                return (
                  <Button
                    key={preset.key}
                    variant={active ? 'primary' : 'neutral'}
                    size="sm"
                    onClick={() => handleSelectPreset(preset)}
                    className={cn('gap-1.5', locked && 'opacity-75')}
                  >
                    {locked ? <Lock className="size-3.5 text-warning-text" aria-hidden="true" /> : null}
                    <span>{preset.label}</span>
                    {locked ? (
                      <Badge tone="warning" className="ml-0.5 px-1.5 py-0 text-[10px]">
                        Pro
                      </Badge>
                    ) : null}
                  </Button>
                )
              })}

              <Button
                variant={activePresetKey === 'custom' ? 'primary' : 'neutral'}
                size="sm"
                onClick={toggleCustom}
                className="gap-1.5"
              >
                <Calendar className="size-3.5" aria-hidden="true" />
                <span>Custom</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-pos-xs text-fg-muted font-medium px-2 py-1 rounded bg-bg-muted">
                {formatDateRangeId(range)} ({currentDays} hari)
              </span>

              {effectiveCanExport ? (
                <Button
                  variant="primary"
                  size="sm"
                  data-tour="bookkeeping-export-btn"
                  disabled={!rangeValid || exportMutation.isPending}
                  onClick={handleExportExcel}
                >
                  <Download className="size-4" aria-hidden="true" />
                  {exportMutation.isPending ? 'Menyiapkan Excel…' : 'Download Excel (.xlsx)'}
                </Button>
              ) : (
                <Link
                  href="/admin/subscription"
                  data-tour="bookkeeping-export-btn"
                  className={cn(
                    buttonVariants({ variant: 'neutral', size: 'sm' }),
                    'border-warning/50 bg-warning-subtle/40 text-warning-text hover:bg-warning-subtle',
                  )}
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span>Download Excel (.xlsx)</span>
                  <Badge tone="warning" icon={Crown} className="ml-1">
                    Pro
                  </Badge>
                </Link>
              )}
            </div>
          </div>

          {customOpen ? (
            <form
              onSubmit={handleApplyCustom}
              className="flex flex-wrap items-end gap-3 border-t border-border pt-3"
            >
              <div>
                <label className="mb-1 block text-pos-xs text-fg-muted">Dari Tanggal</label>
                <Input
                  type="date"
                  value={draftStart}
                  min={minAllowedDate}
                  max={draftEnd}
                  onChange={(e) => setDraftStart(e.target.value)}
                  className="h-10 text-pos-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-pos-xs text-fg-muted">Sampai Tanggal</label>
                <Input
                  type="date"
                  value={draftEnd}
                  min={
                    minAllowedDate && draftStart && draftStart < minAllowedDate
                      ? minAllowedDate
                      : draftStart
                  }
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="h-10 text-pos-sm"
                />
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={isDraftInvalid}>
                Terapkan ({draftDays > 0 ? `${draftDays} hari` : '—'})
              </Button>
              {maxHistoryDays !== null ? (
                <span className="text-pos-xs text-fg-muted pb-2">
                  Batas paket {planName}: maks. {maxHistoryDays} hari
                </span>
              ) : null}
            </form>
          ) : null}
        </CardContent>
      </Card>

      {/* ── Notifikasi Upgrade Pro (Rentang / Ekspor Excel) ───────────────── */}
      {lockedNotice || !rangeValid ? (
        <Banner tone="warning" icon={Crown} title="Batas Riwayat Paket Gratis">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {lockedNotice ||
                `Rentang terpilih (${currentDays} hari) melebihi batas ${maxHistoryDays ?? 30} hari paket Anda.`}
            </span>
            <Link
              href="/admin/subscription"
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              Upgrade ke Pro
            </Link>
          </div>
        </Banner>
      ) : null}

      {!effectiveCanExport ? (
        <Banner tone="info" icon={Info} title="Ekspor Excel (.xlsx) & Riwayat 3 Bulan – 1 Tahun">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Anda sedang memakai paket <strong>{planName}</strong>. Upgrade ke Pro untuk membuka riwayat pembukuan tak terbatas dan unduhan file Excel (.xlsx).
            </span>
            <Link
              href="/admin/subscription"
              className={buttonVariants({ variant: 'neutral', size: 'sm' })}
            >
              Lihat Paket Pro
            </Link>
          </div>
        </Banner>
      ) : null}

      {data?.wasClamped ? (
        <Banner tone="warning" icon={Info} title="Rentang tanggal disesuaikan server">
          Periode laporan disesuaikan mengikuti batas riwayat paket Anda menjadi{' '}
          <strong>
            {formatDateId(data.startDate)} – {formatDateId(data.endDate)}
          </strong>
          {data.historyDaysLimit && data.historyDaysLimit > 0
            ? ` (maks. ${data.historyDaysLimit} hari terakhir).`
            : '.'}
        </Banner>
      ) : null}

      {/* ── Ringkasan Keuangan & Pergerakan Inventori ────────────────────── */}
      {!rangeValid ? null : isPending ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
          <SkeletonTable rows={6} />
        </div>
      ) : !data ? (
        <EmptyState
          icon={BookOpen}
          title="Belum ada data pembukuan"
          description="Belum ada transaksi atau mutasi inventori tercatat pada rentang tanggal yang dipilih."
        />
      ) : (
        <>
          <div data-tour="bookkeeping-summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Penjualan Kotor (Gross Sales)"
              value={<Money minor={data.grossSalesMinor} size="xl" />}
              hint={`${data.transactionCount} transaksi selesai`}
            />
            <StatCard
              label="Total Diskon & Promo"
              value={<Money minor={data.totalDiscountMinor} size="xl" tone="muted" />}
              hint="Potongan harga voucher, promo otomatis & diskon manual"
            />
            <StatCard
              label="Total Retur / Refund"
              value={<Money minor={data.totalRefundsMinor} size="xl" tone="danger" />}
              hint="Pengembalian dana transaksi pada periode terpilih"
            />
            <StatCard
              label="Penjualan Bersih (Net Sales)"
              value={<Money minor={data.netSalesMinor} size="xl" tone="success" />}
              hint="Penjualan kotor dikurangi diskon dan retur"
            />
            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-pos-sm text-fg-muted">Estimasi HPP (COGS)</p>
                <Badge tone="warning">Estimasi</Badge>
              </div>
              <div className="mt-1">
                <Money minor={data.estimatedCogsMinor} size="xl" />
              </div>
              <p className="mt-1 text-pos-xs text-fg-subtle">
                {data.cogsDisclaimer ||
                  'Berdasarkan HPP rata-rata bergerak saat ini per resep bahan baku (bukan histori snapshot per tanggal).'}
              </p>
            </Card>
            <StatCard
              label="Estimasi Laba Kotor"
              value={
                <Money
                  minor={data.estimatedGrossProfitMinor}
                  size="xl"
                  tone={data.estimatedGrossProfitMinor >= 0 ? 'success' : 'danger'}
                />
              }
              hint="Penjualan bersih dikurangi estimasi HPP"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Pembelian Restock"
              value={<Money minor={data.restockPurchasesMinor} size="lg" />}
              hint="Total nilai belanja bahan baku masuk"
            />
            <StatCard
              label="Estimasi Kerugian Waste"
              value={<Money minor={data.estimatedWasteLossMinor} size="lg" tone="danger" />}
              hint="Akumulasi nilai bahan/produk terbuang"
            />
            <StatCard
              label="Selisih Stock Opname"
              value={
                <Money
                  minor={data.opnameVarianceValueMinor}
                  size="lg"
                  signed
                  tone={data.opnameVarianceValueMinor < 0 ? 'danger' : 'default'}
                />
              }
              hint="Nilai selisih penyesuaian opname disetujui"
            />
            <StatCard
              label="Selisih Kas Shift"
              value={
                <Money
                  minor={data.shiftCashVarianceMinor}
                  size="lg"
                  signed
                  tone={data.shiftCashVarianceMinor < 0 ? 'danger' : 'default'}
                />
              }
              hint="Akumulasi selisih laci kas pada shift tertutup"
            />
          </div>

          {/* ── Rincian Metode Pembayaran ──────────────────────────────────── */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-pos-md flex items-center gap-2">
                <CreditCard className="size-4 text-accent" aria-hidden="true" />
                Rincian Metode Pembayaran
              </CardTitle>
            </CardHeader>
            <CardContent>
              {paymentEntries.length === 0 ? (
                <p className="text-pos-sm text-fg-muted">
                  Belum ada transaksi pembayaran pada periode ini.
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {paymentEntries.map((item) => (
                    <div
                      key={item.method}
                      className="rounded-lg border border-border bg-bg-muted/40 p-3 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                        <span className="font-semibold text-fg">{item.label}</span>
                        <Num>{formatPercent(item.pct)}</Num>
                      </div>
                      <Money minor={item.amountMinor} size="md" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Jurnal Harian (Daily Ledger Table) ─────────────────────────── */}
          <Card data-tour="bookkeeping-ledger">
            <CardHeader className="pb-3 flex-row items-center justify-between">
              <CardTitle className="text-pos-md flex items-center gap-2">
                <TrendingUp className="size-4 text-accent" aria-hidden="true" />
                Jurnal Harian Pembukuan ({data.dailyLedger.length} hari)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {data.dailyLedger.length === 0 ? (
                <div className="p-6 text-center text-pos-sm text-fg-muted">
                  Tidak ada aktivitas harian pada rentang ini.
                </div>
              ) : (
                <Table className="rounded-t-none border-0 border-t">
                  <THead>
                    <TR>
                      <TH>Tanggal</TH>
                      <TH numeric>Trx</TH>
                      <TH numeric>Penjualan Kotor</TH>
                      <TH numeric>Diskon</TH>
                      <TH numeric>Retur</TH>
                      <TH numeric>Penjualan Bersih</TH>
                      <TH numeric>Tunai</TH>
                      <TH numeric>Non-Tunai</TH>
                      <TH numeric>Est. HPP</TH>
                      <TH numeric>Est. Laba Kotor</TH>
                      <TH numeric>Restock</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {data.dailyLedger.map((row) => (
                      <TR key={row.date}>
                        <TD className="font-medium whitespace-nowrap">{formatDateId(row.date)}</TD>
                        <TD numeric>
                          <Num>{row.transactionCount}</Num>
                        </TD>
                        <TD numeric>
                          <Money minor={row.grossSalesMinor} size="sm" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.totalDiscountMinor} size="sm" tone="muted" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.totalRefundsMinor} size="sm" tone="danger" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.netSalesMinor} size="sm" tone="success" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.cashSalesMinor} size="sm" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.nonCashSalesMinor} size="sm" />
                        </TD>
                        <TD numeric>
                          <Money minor={row.estimatedCogsMinor} size="sm" tone="muted" />
                        </TD>
                        <TD numeric>
                          <Money
                            minor={row.estimatedGrossProfitMinor}
                            size="sm"
                            tone={row.estimatedGrossProfitMinor >= 0 ? 'success' : 'danger'}
                          />
                        </TD>
                        <TD numeric>
                          <Money minor={row.restockPurchasesMinor} size="sm" />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
