'use client'

import { AlertTriangle, EyeOff, FileText, ShieldAlert, Wallet } from 'lucide-react'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Banner, EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Money } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { FilterButton } from '@/components/ui/filter-button'
import { DateRangePicker } from '@/features/admin/reports/components/DateRangePicker'
import { ShiftDetailDrawer } from '@/features/admin/reports/components/ShiftDetailDrawer'
import { useDateRange, useShiftReconciliation } from '@/features/admin/reports/hooks/useReports'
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
 *
 * Layar ini berada di bundle Admin, di balik token Business. Batas itu bukan
 * sekadar organisasi berkas: `no-restricted-imports` melarang Admin menyentuh
 * database lokal POS dan sebaliknya ([05 §1.1.4]), sehingga tidak ada jalan
 * bagi angka ini merembes ke perangkat kasir lewat impor yang tidak sengaja.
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
  const [range, setRange] = useDateRange(7)
  const [onlyFlagged, setOnlyFlagged] = React.useState(false)
  const [selectedShiftId, setSelectedShiftId] = React.useState<string | null>(null)
  const { data, isPending, error } = useShiftReconciliation(outletId, range)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat rekonsiliasi shift')
  }, [error])

  const allRows = data ?? []
  const flaggedCount = allRows.filter((r) => r.flagged).length
  const totalPendingReview = allRows.reduce((acc, r) => acc + r.pendingReviewCount, 0)
  const displayRows = onlyFlagged ? allRows.filter((r) => r.flagged) : allRows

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
        <DateRangePicker value={range} onChange={setRange} inlinePresets />
      </div>


      {!isRangeWithinLimit(range) ? (
        <Banner tone="warning" title="Rentang terlalu panjang">
          Persempit rentang menjadi maksimal 7 hari.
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

      {isPending ? (
        <SkeletonTable rows={6} />
      ) : displayRows.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={onlyFlagged ? 'Tidak ada shift yang berselisih' : 'Belum ada shift pada rentang ini'}
          description={
            onlyFlagged
              ? 'Seluruh shift pada periode ini berada dalam ambang toleransi yang aman.'
              : 'Shift muncul di sini setelah kasir menutupnya dan perangkatnya tersinkron.'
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
                  onSelect={() => setSelectedShiftId(row.shiftId)}
                />
              ))}
            </TBody>
          </Table>
        </div>
      )}

      {/* ── Drawer Detail Shift ─────────────────────────────────────────── */}
      <ShiftDetailDrawer
        outletId={outletId}
        shiftId={selectedShiftId}
        onClose={() => setSelectedShiftId(null)}
      />
    </div>
  )
}

function ReconciliationRow({
  row,
  onSelect,
}: {
  row: ShiftReconciliationView
  onSelect: () => void
}) {
  return (
    <TR
      onClick={onSelect}
      className={row.flagged ? 'bg-danger-subtle cursor-pointer hover:opacity-90' : 'cursor-pointer hover:bg-surface-hover/60'}
    >
      <TD>
        <div className="flex flex-col">
          <span className="font-medium text-fg">{row.staffName || '—'}</span>
          <span className="text-xs text-fg-muted">
            {formatDateTimeId(row.openedAt)}
            {row.closedAt ? ` → ${formatDateTimeId(row.closedAt)}` : ' → belum ditutup'}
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
          {row.reconciledAt === null ? (
            <Badge tone="neutral">Belum direkonsiliasi</Badge>
          ) : row.flagged ? (
            <Badge tone="danger">Perlu ditinjau</Badge>
          ) : (
            <Badge tone="success">Dalam ambang</Badge>
          )}

          {row.pendingReviewCount > 0 ? (
            <Badge tone="warning">Review Asinkron ({row.pendingReviewCount})</Badge>
          ) : null}

          {!row.blindClose ? (
            <Badge tone="warning">
              <ShieldAlert className="size-3" aria-hidden="true" />
              Tutup paksa
            </Badge>
          ) : (
            <span className="flex items-center gap-1 text-xs text-fg-subtle">
              <EyeOff className="size-3" aria-hidden="true" />
              Blind close
            </span>
          )}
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
          <FileText className="size-3.5" />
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
