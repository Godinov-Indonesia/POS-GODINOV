'use client'

import { History, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { Switch } from '@/components/ui/switch'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PackageFormSheet } from '@/features/admin/promos/components/PackageFormSheet'
import { PromoPlanGateBanner } from '@/features/admin/promos/components/PromoPlanGateBanner'
import { PromoRevisionsSheet } from '@/features/admin/promos/components/PromoRevisionsSheet'
import {
  useDeletePackage,
  usePackageRevisions,
  usePackages,
  usePromoEngineAccess,
  useUpdatePackageStatus,
} from '@/features/admin/promos/hooks/usePromos'
import { formatActiveDays } from '@/features/admin/promos/lib/promo-helpers'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { formatDateId } from '@/lib/time'
import type { PromoPackageView } from '@/lib/types/domain'

const PAGE_SIZE = 20

export function PackageList() {
  const { hasAccess, planName } = usePromoEngineAccess()
  const { data: outlets = [] } = useOutlets()
  const [search, setSearch] = React.useState('')
  const [outletFilter, setOutletFilter] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState('')
  const [offset, setOffset] = React.useState(0)

  const { data, isPending, error } = usePackages({
    search: search.trim() || undefined,
    outlet_id: outletFilter || undefined,
    status: statusFilter || undefined,
    limit: PAGE_SIZE,
    offset,
  })
  const toggleStatus = useUpdatePackageStatus()
  const deletePackage = useDeletePackage()

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<PromoPackageView | null>(null)
  const [revisionId, setRevisionId] = React.useState<string | null>(null)
  const revisionsQuery = usePackageRevisions(revisionId)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat daftar paket promo')
  }, [error])

  const handleToggleStatus = async (pkg: PromoPackageView, active: boolean) => {
    try {
      await toggleStatus.mutateAsync({ id: pkg.id, status: active ? 'ACTIVE' : 'INACTIVE' })
      toast.success(`Paket ${active ? 'diaktifkan' : 'dinonaktifkan'}.`)
    } catch (err) {
      toastApiError(err, 'Gagal mengubah status paket')
    }
  }

  const handleDelete = async (pkg: PromoPackageView) => {
    try {
      await deletePackage.mutateAsync(pkg.id)
      toast.success('Paket promo dihapus.')
    } catch (err) {
      toastApiError(err, 'Gagal menghapus paket promo')
    }
  }

  const packages = data?.items ?? []
  const total = data?.total ?? 0

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Paket Bundling"
        description="Buat menu paket harga tetap dengan pemotongan stok bahan baku komponen otomatis."
        action={
          <Button
            variant="primary"
            data-tour="packages-create-btn"
            disabled={!hasAccess}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="size-4" /> Buat Paket
          </Button>
        }
      />

      {!hasAccess ? (
        <div data-tour="packages-plan-banner">
          <PromoPlanGateBanner planName={planName} />
        </div>
      ) : null}

      <div
        data-tour="packages-filters"
        className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-surface p-3.5 shadow-card sm:grid-cols-3"
      >
        <Input
          placeholder="Cari nama paket…"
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
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setOffset(0)
          }}
        >
          <option value="">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
        </Select>
      </div>

      {isPending ? (
        <SkeletonTable />
      ) : packages.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Belum ada paket bundling"
          description="Gabungkan beberapa produk menjadi satu paket menu dengan harga khusus."
        />
      ) : (
        <>
          <div data-tour="packages-table">
          <Table>
            <THead>
              <TR>
                <TH>Nama Paket</TH>
                <TH numeric>Harga Paket</TH>
                <TH>Komponen</TH>
                <TH>Outlet</TH>
                <TH>Jadwal</TH>
                <TH>Status</TH>
                <TH className="text-right">Aksi</TH>
              </TR>
            </THead>
            <TBody>
              {packages.map((pkg) => (
                <TR key={pkg.id}>
                  <TD className="font-semibold text-fg">{pkg.name}</TD>
                  <TD numeric>
                    <Money minor={pkg.price_minor} size="sm" />
                  </TD>
                  <TD className="text-pos-xs text-fg-muted">{pkg.items.length} item</TD>
                  <TD className="text-pos-xs text-fg-muted">
                    {pkg.all_outlets ? 'Semua Outlet' : `${pkg.outlet_ids.length} Outlet`}
                  </TD>
                  <TD>
                    <div className="flex flex-col text-pos-xs text-fg-muted">
                      <span>
                        {formatDateId(pkg.start_at.slice(0, 10))} –{' '}
                        {pkg.end_at ? formatDateId(pkg.end_at.slice(0, 10)) : '∞'}
                      </span>
                      <span>{formatActiveDays(pkg.active_days)}</span>
                    </div>
                  </TD>
                  <TD>
                    <Switch
                      checked={pkg.status === 'ACTIVE'}
                      disabled={!hasAccess}
                      onCheckedChange={(checked) => void handleToggleStatus(pkg, checked)}
                      aria-label={`Ubah status ${pkg.name}`}
                    />
                  </TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRevisionId(pkg.id)}
                        title="Riwayat Revisi"
                      >
                        <History className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!hasAccess}
                        onClick={() => {
                          setEditing(pkg)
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
                        onClick={() => void handleDelete(pkg)}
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
                Menampilkan {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} dari {total} paket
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

      <PackageFormSheet open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
      <PromoRevisionsSheet
        open={!!revisionId}
        onClose={() => setRevisionId(null)}
        title="Riwayat Revisi Paket"
        revisions={revisionsQuery.data}
        isPending={revisionsQuery.isPending}
      />
    </div>
  )
}
