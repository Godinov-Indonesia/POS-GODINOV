'use client'

import { Plus, QrCode, Receipt, Store } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { buttonVariants } from '@/components/ui/button'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toastApiError } from '@/components/ui/toaster'
import { MenuSubdomainBanner } from '@/features/admin/outlets/components/MenuSubdomainBanner'
import { useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { formatDateTimeId } from '@/lib/time'

/**
 * D-04 Daftar Outlet.
 *
 * Tidak ada kolom aksi edit/hapus: backend **tidak menyediakan** `PUT` maupun
 * `DELETE` untuk outlet ([03 §3.2]). Menampilkan tombol yang pasti gagal lebih
 * buruk daripada tidak menampilkannya sama sekali ([05 §3.5]).
 */
export function OutletList() {
  const { data, isPending, error } = useOutlets()

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat daftar outlet')
  }, [error])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Outlet"
        description="Cabang yang terdaftar pada bisnis Anda."
        action={
          <Link
            href="/admin/outlets/new"
            data-tour="outlets-add-btn"
            className={buttonVariants({ variant: 'primary' })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Outlet
          </Link>
        }
      />

      <div data-tour="outlets-subdomain-banner">
        <MenuSubdomainBanner />
      </div>

      {isPending ? (
        <SkeletonTable />
      ) : !data?.length ? (
        <EmptyState
          icon={Store}
          title="Belum ada outlet"
          description="Outlet adalah wadah bagi seluruh kategori, produk, bahan baku, dan staff. Buat satu outlet sebelum melanjutkan."
          action={
            <Link href="/admin/outlets/new" className={buttonVariants({ variant: 'primary' })}>
              Tambah Outlet
            </Link>
          }
        />
      ) : (
        <div data-tour="outlets-table">
          <Table>
            <THead>
              <TR>
                <TH>Nama</TH>
                <TH>ID Outlet</TH>
                <TH>Serial Tenant</TH>
                <TH>Alamat</TH>
                <TH>Dibuat</TH>
                <TH>Aksi</TH>
              </TR>
            </THead>
            <TBody>
              {data.map((outlet, idx) => (
                <TR key={outlet.id}>
                  <TD className="font-medium">{outlet.name}</TD>
                  <TD className="font-mono">{outlet.id}</TD>
                  <TD className="font-mono">{outlet.serial_tenant || outlet.serial_outlet || '—'}</TD>
                  <TD className="text-fg-muted">{outlet.address || '—'}</TD>
                  <TD className="text-fg-muted">{formatDateTimeId(outlet.created_at)}</TD>
                  <TD>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`/admin/outlets/${outlet.id}/tables`}
                        data-tour={idx === 0 ? 'outlet-row-tables-btn' : undefined}
                        className="inline-flex items-center gap-1 font-medium text-accent underline"
                      >
                        <QrCode className="size-3.5" aria-hidden="true" />
                        QR Meja
                      </Link>
                      <Link
                        href={`/admin/outlets/${outlet.id}/receipt`}
                        data-tour={idx === 0 ? 'outlet-row-receipt-btn' : undefined}
                        className="inline-flex items-center gap-1 font-medium text-accent underline"
                      >
                        <Receipt className="size-3.5" aria-hidden="true" />
                        Desain Struk
                      </Link>
                      <Link
                        href={`/admin/outlets/${outlet.id}/provisioning`}
                        data-tour={idx === 0 ? 'outlet-row-provisioning-btn' : undefined}
                        className="font-medium text-fg-muted underline hover:text-fg"
                      >
                        Info pemasangan
                      </Link>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  )
}
