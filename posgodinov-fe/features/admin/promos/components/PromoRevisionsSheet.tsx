'use client'

import { History } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/feedback'
import { Sheet } from '@/components/ui/sheet'
import { formatDateTimeId } from '@/lib/time'
import type { PromoRevisionDto } from '@/lib/types/api'

export function PromoRevisionsSheet({
  open,
  onClose,
  title,
  revisions,
  isPending,
}: {
  open: boolean
  onClose: () => void
  title: string
  revisions: PromoRevisionDto[] | undefined
  isPending: boolean
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description="Setiap perubahan menyimpan snapshot rule dan versi master outlet agar transaksi offline terverifikasi tanpa false-flag."
      className="lg:w-[40rem]"
      footer={
        <Button variant="neutral" onClick={onClose} className="w-full sm:w-auto">
          Tutup
        </Button>
      }
    >
      <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pr-1">
        {isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : !revisions?.length ? (
          <EmptyState
            icon={History}
            title="Belum ada riwayat revisi"
            description="Revisi akan tercatat otomatis saat aturan dibuat atau diperbarui."
          />
        ) : (
          revisions.map((rev) => (
            <div
              key={rev.id}
              className="flex flex-col gap-2 rounded-lg border border-border bg-bg-muted/40 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tone="info">Revisi #{rev.revision}</Badge>
                <span className="text-pos-xs text-fg-muted">
                  {formatDateTimeId(rev.created_at)}
                </span>
              </div>
              <div className="text-pos-xs text-fg-muted">
                Versi outlet:{' '}
                <span className="font-mono text-fg">
                  {Object.keys(rev.outlet_versions ?? {}).length > 0
                    ? Object.entries(rev.outlet_versions)
                        .map(([oid, v]) => `${oid}:v${v}`)
                        .join(', ')
                    : '—'}
                </span>
              </div>
              <pre className="max-h-36 overflow-auto rounded border border-border bg-surface p-2 text-pos-xs font-mono text-fg">
                {JSON.stringify(rev.snapshot, null, 2)}
              </pre>
            </div>
          ))
        )}
      </div>
    </Sheet>
  )
}
