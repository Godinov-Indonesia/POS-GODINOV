'use client'

import { AlertTriangle, Clock, EyeOff, FileText, ShieldAlert, UserCheck, Wallet } from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Banner, EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { FilterButton } from '@/components/ui/filter-button'
import { Money } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { DateRangePicker } from '@/features/admin/reports/components/DateRangePicker'
import {
  useDateRange,
  useReportPlanPolicy,
  useShiftReconciliation,
} from '@/features/admin/reports/hooks/useReports'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import type { ShiftReconciliationView } from '@/lib/api/endpoints/reports'
import { formatDateTimeId, isRangeWithinLimit } from '@/lib/time'

/**
 * Rekonsiliasi Shift — layar **PEMILIK**, butir 9 ([11 §M15.3]).
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * SATU-SATUNYA TEMPAT ANGKA EKSPEKTASI BOLEH TERLIHAT
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Blind Closing menyembunyikan `expected_*` dan selisih dari kasir — bukan dari
 * pemilik. Justru sebaliknya: menyembunyikannya dari kasir hanya berguna bila
 * ada yang membacanya di tempat lain.
 */
export function ShiftReconciliation() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Rekonsiliasi Shift"
        description="Perbandingan angka yang dideklarasikan kasir dengan catatan sistem."
      />
      <OutletGuard>{(outletId) => <ReconciliationContent outletId={outletId} />}</OutletGuard>
    </div>
  )
}

function ReconciliationContent({ outletId }: { outletId: string }) {
  const router = useRouter()
  const [range, setRange] = useDateRange(7)
  const [onlyFlagged, setOnlyFlagged] = React.useState(false)
  const { maxHistoryDays } = useReportPlanPolicy()
  const { data, isPending, error } = useShiftReconciliation(outletId, range, maxHistoryDays)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat rekonsiliasi shift')
  }, [error])

  const allRows = data ?? []
  const flaggedCount = allRows.filter((r) => r.flagged).length
  const totalPendingReview = allRows.reduce((acc, r) => acc + r.pendingReviewCount, 0)
  const displayRows = onlyFlagged ? allRows.filter((r) => r.flagged) : allRows
  const rangeValid = isRangeWithinLimit(range, maxHistoryDays)

  const openShiftDetail = (shiftId: string) => {
    router.push(`/admin/reports/shift-reconciliation/${shiftId}?outlet=${encodeURIComponent(outletId)}`)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── Toolbar Filter Reusable ───────────────────────────────────────── */}
      <div
        data-tour="report-shift-toolbar"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 shadow-card"
      >
        <div className="flex flex-wrap items-center gap-2">
          {flaggedCount > 0 ? (
            <FilterButton
              active={onlyFlagged}
              icon={ShieldAlert}
              label={onlyFlagged ? 'Hanya Selisih Ditandai' : 'Tampilkan Semua Shift'}
              badge={flaggedCount}
              onClick={() => setOnlyFlagged((prev) => !prev)}
              size="sm"
            />
          ) : (
            <span className="text-pos-xs text-fg-muted font-medium">
              Total {allRows.length} shift tercatat
            </span>
          )}
        </div>
        <DateRangePicker value={range} onChange={setRange} maxDays={maxHistoryDays} inlinePresets />
      </div>

      {!rangeValid ? (
        <Banner tone="warning" title="Rentang terlalu panjang">
          Persempit rentang menjadi maksimal {maxHistoryDays ?? 30} hari (atau upgrade ke Pro untuk riwayat tanpa batas).
        </Banner>
      ) : null}

      {totalPendingReview > 0 ? (
        <Banner tone="warning" title={`${totalPendingReview} kejadian kasir menunggu review asinkron`}>
          Terdapat Void, Retur, atau Override kasir tanpa supervisor di toko. Klik Rincian shift untuk menyetujui atau menolak (penolakan retur otomatis menghitung ulang selisih kas menjadi minus).
        </Banner>
      ) : null}

      {flaggedCount > 0 ? (
        <Banner tone="warning" title={`${flaggedCount} shift melewati ambang selisih`}>
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Selisih ke <strong>dua arah</strong> ditandai. Laci yang berlebih sama pentingnya
            dengan yang kurang: kelebihan menandakan transaksi yang tidak tercatat, dan itu bentuk
            kebocoran yang tidak pernah dilaporkan siapa pun.
          </span>
        </Banner>
      ) : null}

      {!rangeValid ? null : isPending ? (
        <SkeletonTable rows={6} />
      ) : displayRows.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={onlyFlagged ? 'Tidak ada shift yang berselisih' : 'Belum ada shift pada rentang ini'}
          description={
            onlyFlagged
              ? 'Seluruh shift pada periode ini berada dalam ambang toleransi yang aman.'
              : 'Shift muncul di sini setelah kasir membuka atau menutupnya dan perangkatnya tersinkron.'
          }
        />
      ) : (
        <div data-tour="report-shift-table">
          <Table>
            <THead>
              <TR>
                <TH>Kasir / Shift</TH>
                <TH>Uang Laci</TH>
                <TH>EDC</TH>
                <TH>QRIS</TH>
                <TH>Status</TH>
                <TH className="text-right">Aksi</TH>
              </TR>
            </THead>
            <TBody>
              {displayRows.map((row) => (
                <ReconciliationRow
                  key={row.shiftId}
                  row={row}
                  onSelect={() => openShiftDetail(row.shiftId)}
                />
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  )
}

function renderShiftStatusBadge(row: ShiftReconciliationView) {
  if (row.status === 'OPEN') {
    return (
      <Badge tone="info" icon={Clock}>
        Sedang Berjalan
      </Badge>
    )
  }
  if (row.status === 'CLOSED' && row.autoCloseReason === 'EMERGENCY_ADMIN') {
    return (
      <Badge tone="danger" icon={ShieldAlert}>
        Tutup Darurat (Admin)
      </Badge>
    )
  }
  if (row.status === 'CLOSED' && row.autoClosed) {
    return (
      <Badge tone="warning" icon={ShieldAlert}>
        Tutup Otomatis (Server &gt;3 Hari)
      </Badge>
    )
  }
  if (row.status === 'CLOSED' && row.reconciledAt === null) {
    return <Badge tone="neutral">Menunggu Rekonsiliasi</Badge>
  }
  if (row.status === 'CLOSED' && row.flagged) {
    return (
      <Badge tone="danger" icon={AlertTriangle}>
        Selisih / Perlu Audit
      </Badge>
    )
  }
  return <Badge tone="success">Aman</Badge>
}

function ReconciliationRow({
  row,
  onSelect,
}: {
  row: ShiftReconciliationView
  onSelect: () => void
}) {
  const isEmergencyClosed =
    row.status === 'CLOSED' && row.autoCloseReason === 'EMERGENCY_ADMIN'
  const closedByOther =
    row.status === 'CLOSED' && Boolean(row.closedBy) && row.closedBy !== row.staffId
  const closedByAdminLabel = closedByOther
    ? row.closedByName || 'Admin / Supervisor'
    : isEmergencyClosed
      ? row.closedByName || 'Pemilik / Admin'
      : null

  return (
    <TR
      onClick={onSelect}
      className={
        row.flagged
          ? 'bg-danger-subtle cursor-pointer hover:opacity-90'
          : 'cursor-pointer hover:bg-bg-muted/60'
      }
    >
      <TD>
        <div className="flex flex-col">
          <span className="font-medium text-fg">{row.staffName || '—'}</span>
          <span className="text-xs text-fg-muted">
            {formatDateTimeId(row.openedAt)}
            {row.closedAt ? ` → ${formatDateTimeId(row.closedAt)}` : ' → sedang berjalan'}
          </span>
          <span className="font-mono text-xs text-fg-subtle">{row.deviceId}</span>
        </div>
      </TD>

      <VarianceCell
        declaredMinor={row.declaredCashMinor}
        expectedMinor={row.expectedCashMinor}
        varianceMinor={row.cashVarianceMinor}
        thresholdMinor={row.varianceThresholdMinor}
      />
      <VarianceCell
        declaredMinor={row.declaredEdcMinor}
        expectedMinor={row.expectedEdcMinor}
        varianceMinor={row.edcVarianceMinor}
        thresholdMinor={row.varianceThresholdMinor}
      />
      <VarianceCell
        declaredMinor={row.declaredQrisMinor}
        expectedMinor={row.expectedQrisMinor}
        varianceMinor={row.qrisVarianceMinor}
        thresholdMinor={row.varianceThresholdMinor}
      />

      <TD>
        <div className="flex flex-col items-start gap-1">
          {renderShiftStatusBadge(row)}

          {closedByAdminLabel ? (
            <Badge tone="neutral" icon={UserCheck}>
              Ditutup oleh {closedByAdminLabel}
            </Badge>
          ) : null}

          {row.pendingReviewCount > 0 ? (
            <Badge tone="warning">Review Asinkron ({row.pendingReviewCount})</Badge>
          ) : null}

          {row.blindClose ? (
            <span className="flex items-center gap-1 text-xs text-fg-subtle">
              <EyeOff className="size-3" aria-hidden="true" />
              Blind close
            </span>
          ) : null}
        </div>
      </TD>

      <TD className="text-right">
        <Button
          variant="neutral"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
          }}
          className="inline-flex items-center gap-1 text-pos-xs"
        >
          <FileText className="size-3.5" aria-hidden="true" />
          Rincian
        </Button>
      </TD>
    </TR>
  )
}

/**
 * Satu kelompok tender: deklarasi, ekspektasi, dan selisihnya.
 *
 * `null` pada ekspektasi berarti server **belum** merekonsiliasi shift ini.
 * Ditampilkan sebagai "—", bukan sebagai Rp 0: nol berarti "seharusnya kosong",
 * dan menampilkannya untuk shift yang belum dihitung akan membuat setiap
 * deklarasi tampak sebagai kelebihan uang sebesar nilai penuhnya.
 */
function VarianceCell({
  declaredMinor,
  expectedMinor,
  varianceMinor,
  thresholdMinor,
}: {
  declaredMinor: number
  expectedMinor: number | null
  varianceMinor: number | null
  thresholdMinor: number
}) {
  const exceeds = varianceMinor !== null && Math.abs(varianceMinor) > thresholdMinor

  return (
    <TD>
      <div className="flex flex-col gap-0.5 text-right">
        <span className="flex items-center justify-end gap-1">
          <span className="text-xs text-fg-muted">Deklarasi</span>
          <Money minor={declaredMinor} size="sm" />
        </span>

        <span className="flex items-center justify-end gap-1">
          <span className="text-xs text-fg-muted">Sistem</span>
          {expectedMinor === null ? (
            <span className="text-sm text-fg-subtle">—</span>
          ) : (
            <Money minor={expectedMinor} size="sm" tone="muted" />
          )}
        </span>

        {varianceMinor === null ? null : (
          <span className="flex items-center justify-end gap-1 border-t border-border pt-0.5">
            <span className="text-xs text-fg-muted">Selisih</span>
            <Money
              minor={varianceMinor}
              size="sm"
              signed
              tone={exceeds ? 'danger' : varianceMinor === 0 ? 'default' : 'muted'}
            />
          </span>
        )}
      </div>
    </TD>
  )
}
