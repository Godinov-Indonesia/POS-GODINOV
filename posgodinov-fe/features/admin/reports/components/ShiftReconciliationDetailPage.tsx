'use client'

import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  EyeOff,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Banner, EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Money, shortId } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toast, toastApiError } from '@/components/ui/toaster'
import { useActiveOutletId } from '@/features/admin/outlets/hooks/useOutlets'
import {
  useEmergencyCloseShift,
  useReviewShiftEvent,
  useShiftDetail,
} from '@/features/admin/reports/hooks/useReports'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import type { ShiftDetailView } from '@/lib/api/endpoints/reports'
import { createIdempotencyKey } from '@/lib/api/http'
import { formatDateTimeId } from '@/lib/time'
import { cn } from '@/lib/utils/cn'
import { humanizeEnum } from '@/lib/utils/humanize'

type TabKey = 'review' | 'transactions' | 'voids' | 'prints' | 'wastes' | 'returns'

export function ShiftReconciliationDetailPage({
  shiftId,
  outletIdParam,
}: {
  shiftId: string
  outletIdParam?: string
}) {
  const activeOutletId = useActiveOutletId()
  const effectiveOutletId = outletIdParam || activeOutletId

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/admin/reports/shift-reconciliation"
        className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke Rekonsiliasi Shift
      </Link>

      {!effectiveOutletId ? (
        <OutletGuard>
          {(outletId) => <ShiftDetailContent outletId={outletId} shiftId={shiftId} />}
        </OutletGuard>
      ) : (
        <ShiftDetailContent outletId={effectiveOutletId} shiftId={shiftId} />
      )}
    </div>
  )
}

function ShiftDetailContent({ outletId, shiftId }: { outletId: string; shiftId: string }) {
  const [tabOverride, setTabOverride] = React.useState<{ shiftId: string; tab: TabKey } | null>(null)
  const [expandedTxIds, setExpandedTxIds] = React.useState<Set<string>>(new Set())
  const [rejectState, setRejectState] = React.useState<{ key: string; reason: string } | null>(null)
  const [emergencyOpen, setEmergencyOpen] = React.useState(false)
  const [emergencyReason, setEmergencyReason] = React.useState('')
  const actionLockRef = React.useRef(false)
  const emergencyCloseKeyRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    emergencyCloseKeyRef.current = null
  }, [shiftId])

  const { data: detail, isLoading, error } = useShiftDetail(outletId, shiftId)
  const reviewMutation = useReviewShiftEvent(outletId, shiftId)
  const emergencyCloseMutation = useEmergencyCloseShift(outletId, shiftId)

  const activeTab: TabKey =
    tabOverride?.shiftId === shiftId
      ? tabOverride.tab
      : detail && detail.summary.pendingReviewCount > 0
        ? 'review'
        : 'transactions'

  const setActiveTab = (tab: TabKey) => setTabOverride({ shiftId, tab })

  const handleReviewDecision = async (
    entityType: 'VOID_LOG' | 'RETURN' | 'SECURITY_EVENT',
    entityId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes: string,
  ) => {
    try {
      await reviewMutation.mutateAsync({ entityType, entityId, decision, notes })
      setRejectState(null)
      toast.success(
        decision === 'APPROVED'
          ? 'Kejadian kasir disetujui.'
          : 'Kejadian ditolak; selisih kas shift dihitung ulang.',
      )
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan review shift')
    }
  }

  const closeEmergencyDialog = () => {
    if (emergencyCloseMutation.isPending) return
    emergencyCloseKeyRef.current = null
    setEmergencyOpen(false)
  }

  const handleEmergencyClose = async () => {
    if (actionLockRef.current || emergencyCloseMutation.isPending) return
    actionLockRef.current = true
    if (!emergencyCloseKeyRef.current) {
      emergencyCloseKeyRef.current = createIdempotencyKey(`shift-emergency-${shiftId}`)
    }
    try {
      await emergencyCloseMutation.mutateAsync({
        reason: emergencyReason,
        idempotencyKey: emergencyCloseKeyRef.current,
      })
      emergencyCloseKeyRef.current = null
      setEmergencyOpen(false)
      setEmergencyReason('')
      toast.success('Shift berhasil ditutup darurat dan direkonsiliasi.')
    } catch (err) {
      toastApiError(err, 'Gagal menutup shift darurat')
    } finally {
      actionLockRef.current = false
    }
  }

  const toggleTxExpand = (txId: string) => {
    setExpandedTxIds((prev) => {
      const next = new Set(prev)
      if (next.has(txId)) {
        next.delete(txId)
      } else {
        next.add(txId)
      }
      return next
    })
  }

  if (isLoading) {
    return <SkeletonTable rows={6} />
  }

  if (error || !detail) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="size-8 mx-auto mb-2 text-danger" aria-hidden="true" />
          <p className="font-semibold text-fg">Gagal memuat rincian shift</p>
          <p className="text-pos-xs text-fg-muted mt-1">
            {error instanceof Error ? error.message : 'Data shift tidak ditemukan atau gagal dimuat.'}
          </p>
        </CardContent>
      </Card>
    )
  }

  const { summary } = detail
  const isEmergencyClosed =
    summary.status === 'CLOSED' && summary.autoCloseReason === 'EMERGENCY_ADMIN'
  const closedByOther =
    summary.status === 'CLOSED' && Boolean(summary.closedBy) && summary.closedBy !== summary.staffId
  const closedByAdminLabel = closedByOther
    ? summary.closedByName || 'Admin / Supervisor'
    : isEmergencyClosed
      ? summary.closedByName || 'Pemilik / Admin'
      : null

  const reviewItems = [
    ...detail.returns.list
      .filter((r) => r.reviewStatus !== 'NONE' && r.reviewStatus !== 'APPROVED_LOCAL')
      .map((r) => ({
        entityType: 'RETURN' as const,
        id: r.id,
        title: `Retur ${humanizeEnum(r.refundMethod)} - ${r.reason || 'Retur barang'}`,
        subtitle: `Transaksi asal: ${r.transactionId}`,
        amountMinor: r.refundAmountMinor,
        reviewStatus: r.reviewStatus,
        reviewNotes: r.reviewNotes,
        createdAt: r.createdAt,
      })),
    ...detail.voids.list
      .filter((v) => v.reviewStatus !== 'NONE' && v.reviewStatus !== 'APPROVED_LOCAL')
      .map((v) => ({
        entityType: 'VOID_LOG' as const,
        id: v.id,
        title: `Pembatalan (${humanizeEnum(v.scope)}): ${v.productName || 'Pesanan'}`,
        subtitle: `Kasir: ${v.staffName} • ${v.quantityBefore} → ${v.quantityAfter} (${humanizeEnum(v.reasonCode)})`,
        amountMinor: v.valueAmountMinor,
        reviewStatus: v.reviewStatus,
        reviewNotes: v.reviewNotes,
        createdAt: v.createdAt,
      })),
    ...detail.securityEvents
      .filter((se) => se.reviewStatus !== 'NONE' && se.reviewStatus !== 'APPROVED_LOCAL')
      .map((se) => ({
        entityType: 'SECURITY_EVENT' as const,
        id: se.id,
        title: `Audit Keamanan: ${humanizeEnum(se.eventType)}`,
        subtitle: `Tingkat: ${humanizeEnum(se.severity)}`,
        amountMinor: null as number | null,
        reviewStatus: se.reviewStatus,
        reviewNotes: se.reviewNotes,
        createdAt: se.createdAt,
      })),
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`Shift ${summary.staffName || 'Kasir'} (#${shortId(summary.shiftId)})`}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Perangkat: <span className="font-mono">{summary.deviceId}</span></span>
            <span>Buka: {formatDateTimeId(summary.openedAt)}</span>
            <span>
              {summary.closedAt
                ? `Tutup: ${formatDateTimeId(summary.closedAt)}`
                : 'Status: Sedang Berjalan'}
            </span>
            {summary.lastHeartbeatAt && summary.status === 'OPEN' ? (
              <span>Aktif terakhir: {formatDateTimeId(summary.lastHeartbeatAt)}</span>
            ) : null}
          </span>
        }
        action={
          summary.status === 'OPEN' ? (
            <Button
              variant="danger"
              size="sm"
              data-tour="shift-emergency-close-btn"
              onClick={() => setEmergencyOpen(true)}
            >
              <ShieldAlert className="size-4" aria-hidden="true" />
              Tutup Shift Darurat
            </Button>
          ) : null
        }
      />

      {/* ── Status Badges & Alert ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <ShiftDetailStatusBadge summary={summary} />

        {closedByAdminLabel ? (
          <Badge tone="neutral" icon={UserCheck}>
            Ditutup oleh {closedByAdminLabel}
          </Badge>
        ) : null}

        {summary.pendingReviewCount > 0 ? (
          <Badge tone="warning">Perlu Review ({summary.pendingReviewCount})</Badge>
        ) : null}

        {summary.blindClose ? (
          <span className="inline-flex items-center gap-1 text-pos-xs text-fg-subtle px-2 py-0.5 rounded bg-bg-muted">
            <EyeOff className="size-3.5" aria-hidden="true" />
            Blind Close
          </span>
        ) : null}
      </div>

      {isEmergencyClosed ? (
        <Banner tone="danger" icon={ShieldAlert} title="Shift ditutup darurat oleh Admin">
          {formatAutoCloseReason(summary.autoCloseReason)}
        </Banner>
      ) : summary.autoClosed ? (
        <Banner tone="warning" icon={ShieldAlert} title="Shift ditutup otomatis oleh server (>3 hari)">
          {formatAutoCloseReason(summary.autoCloseReason)}
        </Banner>
      ) : null}

      {/* ── Ringkasan Kartu Kas, EDC, QRIS & Saldo Awal ──────────────────── */}
      <div
        data-tour="shift-detail-summary"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
        <TenderSummaryCard
          title="Uang Kas"
          icon={Wallet}
          iconTone="text-brand"
          declaredMinor={summary.cash.declaredMinor}
          expectedMinor={summary.cash.expectedMinor}
          varianceMinor={summary.cash.varianceMinor}
        />
        <TenderSummaryCard
          title="EDC / Kartu"
          icon={CreditCard}
          iconTone="text-info"
          declaredMinor={summary.edc.declaredMinor}
          expectedMinor={summary.edc.expectedMinor}
          varianceMinor={summary.edc.varianceMinor}
        />
        <TenderSummaryCard
          title="QRIS"
          icon={Receipt}
          iconTone="text-success"
          declaredMinor={summary.qris.declaredMinor}
          expectedMinor={summary.qris.expectedMinor}
          varianceMinor={summary.qris.varianceMinor}
        />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-pos-sm text-fg-muted font-medium">
              Ringkasan Operasional
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-pos-xs">
            <div className="flex justify-between">
              <span className="text-fg-muted">Saldo Awal Laci:</span>
              <Money minor={summary.openingBalanceMinor} size="sm" />
            </div>
            <div className="flex justify-between">
              <span className="text-fg-muted">Penjualan Bersih:</span>
              <Money minor={detail.transactions.totalNetMinor} size="sm" tone="success" />
            </div>
            <div className="flex justify-between">
              <span className="text-fg-muted">Total Transaksi:</span>
              <span className="font-mono font-semibold text-fg">
                {detail.transactions.totalCount} ({detail.transactions.voidedCount} void)
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Tab Navigasi & Konten ────────────────────────────────────────── */}
      <Card>
        <div
          data-tour="shift-detail-tabs"
          className="flex border-b border-border px-4 gap-2 overflow-x-auto"
        >
          <TabButton
            active={activeTab === 'review'}
            onClick={() => setActiveTab('review')}
            icon={Clock}
            label="Perlu Review"
            badge={summary.pendingReviewCount}
          />
          <TabButton
            active={activeTab === 'transactions'}
            onClick={() => setActiveTab('transactions')}
            icon={Receipt}
            label="Transaksi"
            badge={detail.transactions.totalCount}
          />
          <TabButton
            active={activeTab === 'voids'}
            onClick={() => setActiveTab('voids')}
            icon={Ban}
            label="Void"
            badge={detail.voids.totalCount}
          />
          <TabButton
            active={activeTab === 'prints'}
            onClick={() => setActiveTab('prints')}
            icon={Printer}
            label="Struk & Audit"
            badge={detail.receiptPrints.totalReprinted + detail.securityEvents.length}
          />
          <TabButton
            active={activeTab === 'wastes'}
            onClick={() => setActiveTab('wastes')}
            icon={Trash2}
            label="Waste"
            badge={detail.wastes.totalCount}
          />
          <TabButton
            active={activeTab === 'returns'}
            onClick={() => setActiveTab('returns')}
            icon={RotateCcw}
            label="Retur"
            badge={detail.returns.totalCount}
          />
        </div>

        <CardContent className="p-4">
          {activeTab === 'review' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-border bg-bg-muted p-3 text-pos-xs text-fg-muted">
                Menolak sebuah <strong>Retur</strong> membatalkan pengurangan kas sah tersebut dan menghitung ulang{' '}
                <strong>Expected Cash</strong> sehingga selisih menjadi minus di laporan setoran kasir.
              </div>
              {reviewItems.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="Antrean review bersih"
                  description="Tidak ada kejadian tanpa supervisor yang menunggu peninjauan pada shift ini."
                />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {reviewItems.map((item) => {
                    const rowKey = `${item.entityType}:${item.id}`
                    const isRejecting = rejectState?.key === rowKey
                    return (
                      <div
                        key={rowKey}
                        className="rounded-xl border border-border bg-surface p-3.5 flex flex-col gap-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-fg text-pos-sm">{item.title}</span>
                              <ReviewStatusBadge status={item.reviewStatus} />
                            </div>
                            <span className="text-pos-xs text-fg-muted">{item.subtitle}</span>
                            <span className="text-pos-xs text-fg-subtle">{formatDateTimeId(item.createdAt)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {item.amountMinor !== null ? (
                              <span className="font-semibold text-danger text-pos-sm">
                                <Money minor={item.amountMinor} />
                              </span>
                            ) : null}
                            {item.reviewStatus === 'NEEDS_REVIEW' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="neutral"
                                  disabled={reviewMutation.isPending}
                                  onClick={() =>
                                    handleReviewDecision(item.entityType, item.id, 'APPROVED', '')
                                  }
                                  className="inline-flex items-center gap-1 text-pos-xs"
                                >
                                  <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
                                  Setujui
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => setRejectState({ key: rowKey, reason: '' })}
                                  className="inline-flex items-center gap-1 text-pos-xs"
                                >
                                  <XCircle className="size-3.5" aria-hidden="true" />
                                  Tolak
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </div>

                        {item.reviewNotes ? (
                          <p className="text-pos-xs text-fg-muted italic border-t border-border pt-2">
                            Catatan Review: &quot;{item.reviewNotes}&quot;
                          </p>
                        ) : null}

                        {isRejecting ? (
                          <div className="flex flex-col sm:flex-row gap-2 border-t border-border pt-2.5">
                            <Input
                              placeholder="Alasan penolakan wajib diisi..."
                              value={rejectState.reason}
                              onChange={(e) =>
                                setRejectState({ key: rowKey, reason: e.target.value })
                              }
                              className="flex-1"
                            />
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={!rejectState.reason.trim() || reviewMutation.isPending}
                              onClick={() =>
                                handleReviewDecision(
                                  item.entityType,
                                  item.id,
                                  'REJECTED',
                                  rejectState.reason.trim(),
                                )
                              }
                            >
                              Konfirmasi Tolak
                            </Button>
                            <Button size="sm" variant="neutral" onClick={() => setRejectState(null)}>
                              Batal
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-lg border border-border p-3 bg-bg-muted/50">
                  <span className="text-pos-xs text-fg-muted block">Total Transaksi</span>
                  <span className="text-pos-sm font-bold text-fg">
                    {detail.transactions.totalCount}{' '}
                    <span className="text-pos-xs font-normal text-fg-muted">
                      ({detail.transactions.completedCount} sukses, {detail.transactions.voidedCount} void)
                    </span>
                  </span>
                </div>
                <div className="rounded-lg border border-border p-3 bg-bg-muted/50">
                  <span className="text-pos-xs text-fg-muted block">Total Penjualan Bersih</span>
                  <Money minor={detail.transactions.totalNetMinor} size="md" tone="success" />
                </div>
                <div className="rounded-lg border border-border p-3 bg-bg-muted/50">
                  <span className="text-pos-xs text-fg-muted block mb-1">Pecahan Pembayaran</span>
                  <div className="flex flex-wrap gap-1.5 text-pos-xs">
                    {Object.entries(detail.transactions.paymentBreakdownMinor).map(
                      ([method, amountMinor]) => (
                        <span
                          key={method}
                          className="inline-flex items-center gap-1 bg-surface px-2 py-0.5 rounded border border-border"
                        >
                          <span className="font-mono text-fg-subtle">{method}:</span>
                          <Money minor={amountMinor} size="sm" />
                        </span>
                      ),
                    )}
                    {Object.keys(detail.transactions.paymentBreakdownMinor).length === 0 ? (
                      <span className="text-fg-subtle italic">Belum ada pembayaran</span>
                    ) : null}
                  </div>
                </div>
              </div>

              {detail.transactions.list.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="Tidak ada transaksi"
                  description="Tidak ada transaksi tercatat pada shift ini."
                />
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH className="w-10"></TH>
                      <TH>Kode / Pelanggan</TH>
                      <TH>Metode</TH>
                      <TH>Waktu</TH>
                      <TH>Status</TH>
                      <TH numeric>Nominal</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {detail.transactions.list.map((tx) => {
                      const isExpanded = expandedTxIds.has(tx.id)
                      return (
                        <React.Fragment key={tx.id}>
                          <TR
                            onClick={() => toggleTxExpand(tx.id)}
                            className={cn(
                              'cursor-pointer transition-colors',
                              isExpanded && 'bg-bg-muted/60 font-medium',
                            )}
                          >
                            <TD className="w-10 text-center">
                              <button
                                type="button"
                                className="p-1 hover:bg-bg-muted rounded"
                                aria-label={isExpanded ? 'Tutup rincian item' : 'Lihat rincian item'}
                              >
                                {isExpanded ? (
                                  <ChevronDown className="size-4 text-fg-muted" />
                                ) : (
                                  <ChevronRight className="size-4 text-fg-muted" />
                                )}
                              </button>
                            </TD>
                            <TD>
                              <div className="flex flex-col">
                                <span className="font-mono text-fg font-medium">{tx.receiptCode}</span>
                                <span className="text-pos-xs text-fg-muted">
                                  {tx.customerName || 'Umum'}
                                </span>
                              </div>
                            </TD>
                            <TD>
                              <span className="font-mono text-pos-xs">{tx.paymentMethod}</span>
                              {tx.reprintCount > 0 ? (
                                <span className="ml-1.5 text-warning-text text-pos-xs inline-flex items-center">
                                  <Printer className="size-3 mr-0.5" aria-hidden="true" />
                                  x{tx.reprintCount}
                                </span>
                              ) : null}
                            </TD>
                            <TD className="text-pos-xs text-fg-muted">
                              {formatDateTimeId(tx.createdAt)}
                            </TD>
                            <TD>
                              {tx.status === 'COMPLETED' ? (
                                <Badge tone="success">Sukses</Badge>
                              ) : (
                                <Badge tone="danger">Batal/Void</Badge>
                              )}
                            </TD>
                            <TD numeric>
                              <Money minor={tx.totalAmountMinor} size="sm" />
                            </TD>
                          </TR>

                          {isExpanded ? (
                            <TR className="bg-bg-muted/40">
                              <TD colSpan={6} className="p-3 pl-12">
                                <div className="rounded-lg border border-border bg-surface p-3">
                                  <span className="text-pos-xs font-semibold text-fg flex items-center gap-1.5 mb-2">
                                    <Package className="size-3.5 text-brand" aria-hidden="true" />
                                    Detail Item Transaksi ({tx.items.length} item)
                                  </span>

                                  {tx.items.length === 0 ? (
                                    <p className="text-pos-xs text-fg-subtle italic py-1">
                                      Tidak ada rincian item produk pada transaksi ini.
                                    </p>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left text-pos-xs">
                                        <thead>
                                          <tr className="border-b border-border text-fg-muted font-medium">
                                            <th className="py-1.5 pr-3">Produk</th>
                                            <th className="py-1.5 pr-3">SKU</th>
                                            <th className="py-1.5 pr-3 text-center">Qty</th>
                                            <th className="py-1.5 pr-3 text-right">Harga Satuan</th>
                                            <th className="py-1.5 text-right">Subtotal</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/50">
                                          {tx.items.map((it) => (
                                            <tr key={it.id}>
                                              <td className="py-1.5 pr-3 font-medium text-fg">
                                                {it.productName || 'Produk'}
                                              </td>
                                              <td className="py-1.5 pr-3 font-mono text-fg-subtle">
                                                {it.sku || '—'}
                                              </td>
                                              <td className="py-1.5 pr-3 text-center font-semibold">
                                                {it.quantity}
                                              </td>
                                              <td className="py-1.5 pr-3 text-right">
                                                <Money minor={it.unitPriceMinor} size="sm" tone="muted" />
                                              </td>
                                              <td className="py-1.5 text-right">
                                                <Money minor={it.subtotalMinor} size="sm" />
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </TD>
                            </TR>
                          ) : null}
                        </React.Fragment>
                      )
                    })}
                  </TBody>
                </Table>
              )}
            </div>
          )}

          {activeTab === 'voids' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                <span>Total {detail.voids.totalCount} void dicatat selama shift.</span>
                <span className="font-semibold text-danger">
                  Total Nominal: <Money minor={detail.voids.totalValueMinor} size="sm" tone="danger" />
                </span>
              </div>

              {detail.voids.list.length === 0 ? (
                <EmptyState
                  icon={Ban}
                  title="Tidak ada void"
                  description="Kasir tidak melakukan pembatalan item atau transaksi pada shift ini."
                />
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Cakupan / Produk</TH>
                      <TH className="text-center">Kuantitas</TH>
                      <TH numeric>Nilai Void</TH>
                      <TH>Alasan</TH>
                      <TH>Staf / Otorisasi</TH>
                      <TH>Review</TH>
                      <TH>Waktu</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {detail.voids.list.map((v) => (
                      <TR key={v.id}>
                        <TD>
                          <div className="flex flex-col">
                            <span className="font-semibold text-fg">
                              {v.productName || 'Transaksi / Keranjang'}
                            </span>
                            <span className="text-pos-xs text-fg-subtle">
                              {humanizeEnum(v.scope)}
                            </span>
                          </div>
                        </TD>
                        <TD className="text-center font-mono text-pos-xs">
                          {v.quantityBefore} → {v.quantityAfter}
                        </TD>
                        <TD numeric>
                          <Money minor={v.valueAmountMinor} size="sm" tone="danger" />
                        </TD>
                        <TD>
                          <div className="flex flex-col">
                            <span className="font-medium text-fg">
                              {humanizeEnum(v.reasonCode)}
                            </span>
                            {v.reasonNotes ? (
                              <span className="text-pos-xs text-fg-muted italic">
                                &quot;{v.reasonNotes}&quot;
                              </span>
                            ) : null}
                          </div>
                        </TD>
                        <TD className="text-pos-xs">
                          <div className="flex flex-col">
                            <span className="text-fg">{v.staffName}</span>
                            {v.authorizedByName ? (
                              <span className="text-fg-subtle">Otorisasi: {v.authorizedByName}</span>
                            ) : null}
                          </div>
                        </TD>
                        <TD>
                          <ReviewStatusBadge status={v.reviewStatus} />
                        </TD>
                        <TD className="text-pos-xs text-fg-muted">{formatDateTimeId(v.createdAt)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </div>
          )}

          {activeTab === 'prints' && (
            <div className="flex flex-col gap-5">
              <div>
                <h4 className="text-pos-sm font-semibold text-fg mb-2 flex items-center gap-1.5">
                  <Printer className="size-4 text-warning" aria-hidden="true" />
                  Transaksi yang Dicetak Ulang ({detail.receiptPrints.totalReprinted})
                </h4>
                {detail.receiptPrints.list.length === 0 ? (
                  <p className="text-pos-xs text-fg-subtle italic bg-bg-muted/50 p-3 rounded-lg border border-border">
                    Tidak ada transaksi yang dicetak ulang pada shift ini.
                  </p>
                ) : (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Kode Struk</TH>
                        <TH className="text-center">Jumlah Cetak Ulang</TH>
                        <TH>Waktu Cetak Terakhir</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {detail.receiptPrints.list.map((rp) => (
                        <TR key={rp.transactionId}>
                          <TD className="font-mono font-medium">{rp.receiptCode}</TD>
                          <TD className="text-center">
                            <Badge tone="warning">x{rp.reprintCount}</Badge>
                          </TD>
                          <TD className="text-pos-xs text-fg-muted">
                            {rp.receiptPrintedAt ? formatDateTimeId(rp.receiptPrintedAt) : '—'}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </div>

              <div>
                <h4 className="text-pos-sm font-semibold text-fg mb-2 flex items-center gap-1.5">
                  <ShieldAlert className="size-4 text-brand" aria-hidden="true" />
                  Log Peristiwa Keamanan POS ({detail.securityEvents.length})
                </h4>
                {detail.securityEvents.length === 0 ? (
                  <p className="text-pos-xs text-fg-subtle italic bg-bg-muted/50 p-3 rounded-lg border border-border">
                    Tidak ada peringatan keamanan khusus tercatat.
                  </p>
                ) : (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Jenis Peristiwa</TH>
                        <TH>Tingkat</TH>
                        <TH>Review</TH>
                        <TH>Waktu</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {detail.securityEvents.map((se) => (
                        <TR key={se.id}>
                          <TD className="text-pos-xs font-semibold text-fg">
                            {humanizeEnum(se.eventType)}
                          </TD>
                          <TD>
                            {se.severity === 'CRITICAL' ? (
                              <Badge tone="danger">Kritis</Badge>
                            ) : se.severity === 'WARN' ? (
                              <Badge tone="warning">Peringatan</Badge>
                            ) : (
                              <Badge tone="neutral">Info</Badge>
                            )}
                          </TD>
                          <TD>
                            <ReviewStatusBadge status={se.reviewStatus} />
                          </TD>
                          <TD className="text-pos-xs text-fg-muted">
                            {formatDateTimeId(se.createdAt)}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </div>
            </div>
          )}

          {activeTab === 'wastes' && (
            <div className="flex flex-col gap-3">
              <span className="text-pos-xs text-fg-muted">
                Total {detail.wastes.totalCount} pencatatan bahan/produk rusak atau dibuang selama shift.
              </span>

              {detail.wastes.list.length === 0 ? (
                <EmptyState
                  icon={Trash2}
                  title="Tidak ada limbah/waste"
                  description="Tidak ada bahan baku atau produk yang dicatat waste pada shift ini."
                />
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Tipe</TH>
                      <TH>Nama Item</TH>
                      <TH className="text-center">Jumlah</TH>
                      <TH>Alasan</TH>
                      <TH>Dicatat Oleh</TH>
                      <TH>Waktu</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {detail.wastes.list.map((w) => (
                      <TR key={w.id}>
                        <TD>
                          <Badge tone={w.wasteType === 'PRODUCT' ? 'neutral' : 'info'}>
                            {w.wasteType === 'PRODUCT' ? 'Produk Jadi' : 'Bahan Baku'}
                          </Badge>
                        </TD>
                        <TD className="font-medium text-fg">{w.itemName || 'Item'}</TD>
                        <TD className="text-center font-mono font-semibold">
                          {w.quantity} {w.unit}
                        </TD>
                        <TD>
                          <span className="text-pos-xs text-fg">{w.reason}</span>
                          {w.reasonCode ? (
                            <span className="text-pos-xs text-fg-subtle block">
                              {humanizeEnum(w.reasonCode)}
                            </span>
                          ) : null}
                        </TD>
                        <TD className="text-pos-xs">{w.recordedByName || '—'}</TD>
                        <TD className="text-pos-xs text-fg-muted">{formatDateTimeId(w.createdAt)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </div>
          )}

          {activeTab === 'returns' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-pos-xs text-fg-muted">
                <span>Total {detail.returns.totalCount} transaksi retur pada shift ini.</span>
                <span className="font-semibold text-danger">
                  Total Pengembalian:{' '}
                  <Money minor={detail.returns.totalRefundMinor} size="sm" tone="danger" />
                </span>
              </div>

              {detail.returns.list.length === 0 ? (
                <EmptyState
                  icon={RotateCcw}
                  title="Tidak ada retur"
                  description="Tidak ada transaksi yang dikembalikan/retur pada shift ini."
                />
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>ID Transaksi Asal</TH>
                      <TH>Metode Pengembalian</TH>
                      <TH numeric>Nominal Refund</TH>
                      <TH>Alasan</TH>
                      <TH>Review</TH>
                      <TH>Waktu Retur</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {detail.returns.list.map((r) => (
                      <TR key={r.id}>
                        <TD className="font-mono text-pos-xs font-medium">{r.transactionId}</TD>
                        <TD className="text-pos-xs font-medium text-fg">
                          {humanizeEnum(r.refundMethod)}
                        </TD>
                        <TD numeric>
                          <Money minor={r.refundAmountMinor} size="sm" tone="danger" />
                        </TD>
                        <TD className="text-pos-xs">{r.reason || '—'}</TD>
                        <TD>
                          <ReviewStatusBadge status={r.reviewStatus} />
                        </TD>
                        <TD className="text-pos-xs text-fg-muted">{formatDateTimeId(r.createdAt)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Dialog Konfirmasi Tutup Shift Darurat ────────────────────────── */}
      <Dialog
        open={emergencyOpen}
        onClose={closeEmergencyDialog}
        tone="danger"
        title="Tutup Shift Darurat?"
        description="Gunakan aksi ini jika tablet kasir rusak, hilang, atau kasir lupa menutup shift. Server akan menutup shift dan menghitung rekonsiliasi berdasarkan transaksi yang sudah tersinkron."
        footer={
          <div className="flex items-center gap-6">
            <Button
              variant="neutral"
              onClick={closeEmergencyDialog}
              disabled={emergencyCloseMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={handleEmergencyClose}
              disabled={emergencyCloseMutation.isPending}
            >
              {emergencyCloseMutation.isPending ? 'Menutup Shift…' : 'Tutup Shift Darurat'}
            </Button>
          </div>
        }
      >
        <div className="pt-2">
          <label className="mb-1 block text-pos-xs font-medium text-fg">
            Catatan Penutupan Darurat (Opsional)
          </label>
          <Input
            placeholder="Mis. Tablet mati total saat pergantian shift"
            value={emergencyReason}
            onChange={(e) => setEmergencyReason(e.target.value)}
          />
        </div>
      </Dialog>
    </div>
  )
}

function formatAutoCloseReason(reason: string | null): string {
  const trimmed = reason?.trim()
  if (!trimmed || trimmed === 'STALE_72H') {
    return 'Perangkat kasir tidak mengirimkan aktivitas selama lebih dari 72 jam sehingga shift ditutup otomatis oleh server.'
  }
  if (trimmed === 'EMERGENCY_ADMIN') {
    return 'Shift ini ditutup secara darurat oleh admin/pemilik dari dasbor karena perangkat kasir tidak dapat menutup shift secara normal.'
  }
  if (/^[A-Z0-9_]+$/.test(trimmed)) {
    return 'Perangkat kasir tidak mengirimkan aktivitas selama lebih dari 72 jam sehingga shift ditutup otomatis oleh server.'
  }
  return trimmed
}

function ShiftDetailStatusBadge({ summary }: { summary: ShiftDetailView['summary'] }) {
  if (summary.status === 'OPEN') {
    return (
      <Badge tone="info" icon={Clock}>
        Sedang Berjalan
      </Badge>
    )
  }
  if (summary.status === 'CLOSED' && summary.autoCloseReason === 'EMERGENCY_ADMIN') {
    return (
      <Badge tone="danger" icon={ShieldAlert}>
        Tutup Darurat (Admin)
      </Badge>
    )
  }
  if (summary.status === 'CLOSED' && summary.autoClosed) {
    return (
      <Badge tone="warning" icon={ShieldAlert}>
        Tutup Otomatis (Server &gt;3 Hari)
      </Badge>
    )
  }
  if (summary.status === 'CLOSED' && summary.reconciledAt === null) {
    return <Badge tone="neutral">Menunggu Rekonsiliasi</Badge>
  }
  if (summary.status === 'CLOSED' && summary.flagged) {
    return (
      <Badge tone="danger" icon={AlertTriangle}>
        Selisih / Perlu Audit
      </Badge>
    )
  }
  return <Badge tone="success">Aman</Badge>
}

function TenderSummaryCard({
  title,
  icon: Icon,
  iconTone,
  declaredMinor,
  expectedMinor,
  varianceMinor,
}: {
  title: string
  icon: React.ComponentType<{ className?: string }>
  iconTone: string
  declaredMinor: number
  expectedMinor: number | null
  varianceMinor: number | null
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-pos-sm font-medium text-fg-muted flex items-center gap-1.5">
            <Icon className={cn('size-4', iconTone)} aria-hidden="true" />
            {title}
          </span>
          <VarianceBadge varianceMinor={varianceMinor} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5 text-pos-xs">
        <div className="flex justify-between">
          <span className="text-fg-muted">Deklarasi Kasir:</span>
          <Money minor={declaredMinor} size="sm" />
        </div>
        <div className="flex justify-between">
          <span className="text-fg-muted">Catatan Sistem:</span>
          {expectedMinor !== null ? (
            <Money minor={expectedMinor} size="sm" tone="muted" />
          ) : (
            <span className="text-fg-subtle">—</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function ReviewStatusBadge({ status }: { status: string }) {
  switch (status?.toUpperCase()) {
    case 'NEEDS_REVIEW':
    case 'PENDING_REVIEW':
      return <Badge tone="warning">Menunggu Tinjauan Manajer</Badge>
    case 'SELF_OVERRIDE_REVIEW_QUEUED':
      return <Badge tone="warning">Menunggu Tinjauan Manajer (Otorisasi Mandiri)</Badge>
    case 'APPROVED':
    case 'MANAGER_APPROVED':
      return <Badge tone="success">Disetujui Manajer</Badge>
    case 'REJECTED':
      return <Badge tone="danger">Ditolak Manajer</Badge>
    case 'APPROVED_LOCAL':
      return <Badge tone="info">PIN Supervisor</Badge>
    case 'NONE':
    case '':
      return null
    default:
      return <Badge tone="neutral">{humanizeEnum(status)}</Badge>
  }
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
  badge,
}: {
  active: boolean
  onClick: () => void
  icon: React.ComponentType<{ className?: string }>
  label: string
  badge?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 py-3 px-3 border-b-2 text-pos-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
        active
          ? 'border-accent text-accent font-semibold'
          : 'border-transparent text-fg-muted hover:text-fg hover:border-border',
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{label}</span>
      {typeof badge === 'number' ? (
        <span
          className={cn(
            'ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono',
            active ? 'bg-accent-subtle text-accent font-bold' : 'bg-bg-muted text-fg-subtle',
          )}
        >
          {badge}
        </span>
      ) : null}
    </button>
  )
}

function VarianceBadge({ varianceMinor }: { varianceMinor: number | null }) {
  if (varianceMinor === null) {
    return <span className="text-fg-subtle text-pos-xs">Belum dihitung</span>
  }
  if (varianceMinor === 0) {
    return <span className="text-success-text font-medium text-pos-xs">Pas (0)</span>
  }
  const isLoss = varianceMinor < 0
  return (
    <span className={cn('font-semibold text-pos-xs', isLoss ? 'text-danger' : 'text-warning-text')}>
      {isLoss ? 'Kurang ' : 'Lebih +'}
      <Money minor={Math.abs(varianceMinor)} size="sm" tone={isLoss ? 'danger' : 'default'} />
    </span>
  )
}
