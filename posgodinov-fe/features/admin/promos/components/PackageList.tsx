'use client'

import { History, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { toast } from 'sonner'

import { Button, buttonVariants } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { Switch } from '@/components/ui/switch'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PromoPlanGateBanner } from '@/features/admin/promos/components/PromoPlanGateBanner'
import { PromoRevisionsSheet } from '@/features/admin/promos/components/PromoRevisionsSheet'
import {
  useDeletePackage,
  usePackageRevisions,
  usePackages,
  usePromoEngineAccess,
  useUpdatePackageStatus,
} from '@/features/admin/promos/hooks/usePromos'
import { formatActiveDays, formatPromoDateId } from '@/features/admin/promos/lib/promo-helpers'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import type { PromoPackageView } from '@/lib/types/domain'

const PAGE_SIZE = 20

function PackageThumbnail({ src, alt }: { src: string | null | undefined; alt: string }) {
  const [failed, setFailed] = React.useState(false)
  const cleanSrc = src?.trim() || ''

  React.useEffect(() => {
    setFailed(false)
  }, [cleanSrc])

  if (!cleanSrc || failed) {
    return (
      <div
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-[#F1F5F9] text-slate-400"
      >
        <Layers className="size-4.5" />
      </div>
    )
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={cleanSrc}
      alt={alt}
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-lg border border-border bg-[#F1F5F9] object-cover"
    />
  )
}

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

  const [pendingDelete, setPendingDelete] = React.useState<PromoPackageView | null>(null)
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

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deletePackage.mutateAsync(pendingDelete.id)
      toast.success('Paket promo dihapus.')
      setPendingDelete(null)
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
          hasAccess ? (
            <Link
              href="/admin/promo-packages/new"
              data-tour="packages-create-btn"
              className={buttonVariants({ variant: 'primary' })}
            >
              <Plus className="size-4" aria-hidden="true" /> Buat Paket
            </Link>
          ) : (
            <Button variant="primary" data-tour="packages-create-btn" disabled>
              <Plus className="size-4" aria-hidden="true" /> Buat Paket
            </Button>
          )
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
                    <TD className="font-semibold text-fg">
                      <div className="flex items-center gap-3">
                        <PackageThumbnail src={pkg.image_url} alt={pkg.name} />
                        <span className="min-w-0 truncate">{pkg.name}</span>
                      </div>
                    </TD>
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
                          {formatPromoDateId(pkg.start_at)} –{' '}
                          {pkg.end_at ? formatPromoDateId(pkg.end_at) : '∞'}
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
                          <History className="size-4" aria-hidden="true" />
                        </Button>
                        {hasAccess ? (
                          <Link
                            href={`/admin/promo-packages/${pkg.id}/edit`}
                            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                            title="Edit"
                            aria-label={`Edit ${pkg.name}`}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Link>
                        ) : (
                          <Button size="sm" variant="ghost" disabled title="Edit">
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!hasAccess}
                          onClick={() => setPendingDelete(pkg)}
                          title="Hapus"
                          aria-label={`Hapus ${pkg.name}`}
                        >
                          <Trash2 className="size-4 text-danger" aria-hidden="true" />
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

      <ConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        pending={deletePackage.isPending}
        title={`Hapus paket ${pendingDelete?.name ?? ''}?`}
        description="Paket bundling yang dihapus tidak lagi tampil di daftar menu kasir. Riwayat transaksi terdahulu tetap aman."
      />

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
