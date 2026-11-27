'use client'

import { History, Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PromoFormSheet } from '@/features/admin/promos/components/PromoFormSheet'
import { PromoPlanGateBanner } from '@/features/admin/promos/components/PromoPlanGateBanner'
import { PromoRevisionsSheet } from '@/features/admin/promos/components/PromoRevisionsSheet'
import {
  useDeletePromo,
  usePromoEngineAccess,
  usePromoRevisions,
  usePromos,
  useUpdatePromoStatus,
} from '@/features/admin/promos/hooks/usePromos'
import {
  PROMO_TYPE_LABELS,
  formatActiveDays,
  formatPromoRuleSummary,
} from '@/features/admin/promos/lib/promo-helpers'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { formatDateId } from '@/lib/time'
import type { PromoView } from '@/lib/types/domain'

const PAGE_SIZE = 20

export function PromoList() {
  const { hasAccess, planName } = usePromoEngineAccess()
  const { data: outlets = [] } = useOutlets()
  const [search, setSearch] = React.useState('')
  const [outletFilter, setOutletFilter] = React.useState('')
  const [typeFilter, setTypeFilter] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState('')
  const [offset, setOffset] = React.useState(0)

  const { data, isPending, error } = usePromos({
    search: search.trim() || undefined,
    outlet_id: outletFilter || undefined,
    type: typeFilter || undefined,
    status: statusFilter || undefined,
    limit: PAGE_SIZE,
    offset,
  })
  const toggleStatus = useUpdatePromoStatus()
  const deletePromo = useDeletePromo()

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<PromoView | null>(null)
  const [revisionId, setRevisionId] = React.useState<string | null>(null)
  const revisionsQuery = usePromoRevisions(revisionId)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat daftar promo')
  }, [error])

  const handleToggleStatus = async (promo: PromoView, active: boolean) => {
    try {
      await toggleStatus.mutateAsync({ id: promo.id, status: active ? 'ACTIVE' : 'INACTIVE' })
      toast.success(`Promo ${active ? 'diaktifkan' : 'dinonaktifkan'}.`)
    } catch (err) {
      toastApiError(err, 'Gagal mengubah status promo')
    }
  }

  const handleDelete = async (promo: PromoView) => {
    try {
      await deletePromo.mutateAsync(promo.id)
      toast.success('Promo dihapus.')
    } catch (err) {
      toastApiError(err, 'Gagal menghapus promo')
    }
  }

  const promos = data?.items ?? []
  const total = data?.total ?? 0

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Promo & Kupon"
        description="Kelola diskon kode voucher, promo item/kategori, beli X gratis Y, dan combo."
        action={
          <Button
            variant="primary"
            data-tour="promos-create-btn"
            disabled={!hasAccess}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="size-4" /> Buat Promo
          </Button>
        }
      />

      {!hasAccess ? (
        <div data-tour="promos-plan-banner">
          <PromoPlanGateBanner planName={planName} />
        </div>
      ) : null}

      <div
        data-tour="promos-filters"
        className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-surface p-3.5 shadow-card sm:grid-cols-4"
      >
        <Input
          placeholder="Cari nama atau kode promo…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setOffset(0)
          }}
        />
        <Select
          value={outletFilter}
          onChange={(e) => {
            setOutletFilter(e.target.value)
            setOffset(0)
          }}
        >
          <option value="">Semua Outlet</option>
          {outlets.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
        <Select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value)
            setOffset(0)
          }}
        >
          <option value="">Semua Tipe</option>
          {Object.entries(PROMO_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setOffset(0)
          }}
        >
          <option value="">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
          <option value="QUOTA_EXHAUSTED">Kuota Habis</option>
        </Select>
      </div>

      {isPending ? (
        <SkeletonTable />
      ) : promos.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="Belum ada promo"
          description="Buat promo voucher atau promo otomatis untuk menarik pelanggan."
        />
      ) : (
        <>
          <div data-tour="promos-table">
          <Table>
            <THead>
              <TR>
                <TH>Promo</TH>
                <TH>Tipe & Aturan</TH>
                <TH>Outlet</TH>
                <TH>Jadwal</TH>
                <TH>Kuota</TH>
                <TH>Status</TH>
                <TH className="text-right">Aksi</TH>
              </TR>
            </THead>
            <TBody>
              {promos.map((p, idx) => (
                <TR key={p.id}>
                  <TD>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-fg">{p.name}</span>
                      {p.code ? (
                        <span className="w-fit rounded bg-bg-muted px-1.5 py-0.5 font-mono text-pos-xs text-accent">
                          {p.code}
                        </span>
                      ) : null}
                    </div>
                  </TD>
                  <TD>
                    <div className="flex flex-col gap-1">
                      <Badge tone="neutral">{PROMO_TYPE_LABELS[p.type]}</Badge>
                      <span className="text-pos-xs text-fg-muted">
                        {formatPromoRuleSummary(p.type, p.rule)}
                      </span>
                    </div>
                  </TD>
                  <TD className="text-pos-xs text-fg-muted">
                    {p.all_outlets ? 'Semua Outlet' : `${p.outlet_ids.length} Outlet`}
                  </TD>
                  <TD>
                    <div className="flex flex-col text-pos-xs text-fg-muted">
                      <span>
                        {formatDateId(p.start_at.slice(0, 10))} –{' '}
                        {p.end_at ? formatDateId(p.end_at.slice(0, 10)) : '∞'}
                      </span>
                      <span>{formatActiveDays(p.active_days)}</span>
                    </div>
                  </TD>
                  <TD className="font-mono text-pos-xs">
                    {p.quota != null ? `${p.used_count}/${p.quota}` : `${p.used_count}/∞`}
                  </TD>
                  <TD>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={p.status === 'ACTIVE'}
                        disabled={!hasAccess || p.status === 'QUOTA_EXHAUSTED'}
                        onCheckedChange={(checked) => void handleToggleStatus(p, checked)}
                        aria-label={`Ubah status ${p.name}`}
                      />
                      {p.status === 'QUOTA_EXHAUSTED' ? (
                        <Badge tone="warning">Habis</Badge>
                      ) : null}
                    </div>
                  </TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        data-tour={idx === 0 ? 'promo-row-revisions-btn' : undefined}
                        onClick={() => setRevisionId(p.id)}
                        title="Riwayat Revisi"
                      >
                        <History className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!hasAccess}
                        onClick={() => {
                          setEditing(p)
                          setFormOpen(true)
                        }}
                        title="Edit"
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!hasAccess}
                        onClick={() => void handleDelete(p)}
                        title="Hapus"
                      >
                        <Trash2 className="size-4 text-danger" />
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          </div>

          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between text-pos-xs text-fg-muted">
              <span>
                Menampilkan {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} dari {total} promo
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="neutral"
                  disabled={offset === 0}
                  onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  Sebelumnya
                </Button>
                <Button
                  size="sm"
                  variant="neutral"
                  disabled={offset + PAGE_SIZE >= total}
                  onClick={() => setOffset((o) => o + PAGE_SIZE)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <PromoFormSheet open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
      <PromoRevisionsSheet
        open={!!revisionId}
        onClose={() => setRevisionId(null)}
        title="Riwayat Revisi Promo"
        revisions={revisionsQuery.data}
        isPending={revisionsQuery.isPending}
      />
    </div>
  )
}
