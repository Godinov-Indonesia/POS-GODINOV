'use client'

import { Package, Plus, Tags, Upload } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Money, Num } from '@/components/ui/money'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toast, toastApiError } from '@/components/ui/toaster'
import { CategoryContent } from '@/features/admin/categories/components/CategoryScreen'
import { CachedImage } from '@/features/admin/products/components/CachedImage'
import { useDeleteProduct, useProducts } from '@/features/admin/products/hooks/useProducts'
import { calculateHpp } from '@/features/admin/products/lib/hpp'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { evictCachedImage, syncOutletImages } from '@/lib/cache/image-cache'
import type { ProductView } from '@/lib/types/domain'

/** D-10 Daftar Produk & Kategori — docs/04 §B.1. */
export function ProductList() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTab: 'products' | 'categories' =
    searchParams.get('tab') === 'categories' ? 'categories' : 'products'

  const switchTab = (nextTab: 'products' | 'categories') => {
    if (nextTab === activeTab) return
    const params = new URLSearchParams(searchParams.toString())
    if (nextTab === 'categories') {
      params.set('tab', 'categories')
    } else {
      params.delete('tab')
    }
    const qs = params.toString()
    router.replace(qs ? `/admin/products?${qs}` : '/admin/products', { scroll: false })
  }

  const importHref =
    activeTab === 'categories'
      ? '/admin/products/import?kind=categories'
      : '/admin/products/import?kind=products'

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Produk & Kategori"
        description={
          activeTab === 'categories'
            ? 'Pengelompokan produk pada tab kasir dan menu QR. Bersifat per-outlet.'
            : 'Kelola daftar menu dan produk beserta resep bahan bakunya.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={importHref}
              data-tour="products-import-btn"
              className={buttonVariants({ variant: 'neutral' })}
            >
              <Upload className="size-4" aria-hidden="true" />
              Impor Massal
            </Link>
            {activeTab === 'products' ? (
              <Link
                href="/admin/products/new"
                data-tour="products-add-btn"
                className={buttonVariants({ variant: 'primary' })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah Produk
              </Link>
            ) : (
              <Link
                href="/admin/categories/new"
                className={buttonVariants({ variant: 'primary' })}
              >
                <Plus className="size-4" aria-hidden="true" />
                Tambah Kategori
              </Link>
            )}
          </div>
        }
      />

      {/* Tab Navigasi: Daftar Produk | Kategori */}
      <div
        role="tablist"
        aria-label="Navigasi produk dan kategori"
        className="flex items-center gap-1 border-b border-border"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'products'}
          onClick={() => switchTab('products')}
          className={
            activeTab === 'products'
              ? 'inline-flex items-center gap-2 border-b-2 border-[#004AC6] px-4 py-2.5 text-pos-sm font-semibold text-[#004AC6] transition-colors cursor-pointer'
              : 'inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-pos-sm font-medium text-fg-muted transition-colors hover:text-fg cursor-pointer'
          }
        >
          <Package className="size-4" aria-hidden="true" />
          <span>Daftar Produk</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'categories'}
          onClick={() => switchTab('categories')}
          className={
            activeTab === 'categories'
              ? 'inline-flex items-center gap-2 border-b-2 border-[#004AC6] px-4 py-2.5 text-pos-sm font-semibold text-[#004AC6] transition-colors cursor-pointer'
              : 'inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-pos-sm font-medium text-fg-muted transition-colors hover:text-fg cursor-pointer'
          }
        >
          <Tags className="size-4" aria-hidden="true" />
          <span>Kategori</span>
        </button>
      </div>

      <OutletGuard>
        {(outletId) =>
          activeTab === 'categories' ? (
            <CategoryContent outletId={outletId} />
          ) : (
            <ProductTable outletId={outletId} />
          )
        }
      </OutletGuard>
    </div>
  )
}

function ProductTable({ outletId }: { outletId: string }) {
  const { data, isPending, error } = useProducts(outletId)
  const deleteProduct = useDeleteProduct(outletId)
  const [pendingDelete, setPendingDelete] = React.useState<ProductView | null>(null)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat produk')
  }, [error])

  // Inkremental Pre-download: Unduh seluruh gambar produk outlet ke Cache Storage browser
  // (Hanya mengunduh gambar yang belum ada di cache, lewati yang sudah ada)
  React.useEffect(() => {
    if (data?.length) {
      const urls = data
        .map((p) => p.image_url)
        .filter((u): u is string => Boolean(u && u.trim()))
      if (urls.length) {
        syncOutletImages(urls).catch((err) => {
          console.warn('[ProductTable] Gagal sinkronisasi cache gambar:', err)
        })
      }
    }
  }, [data])

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteProduct.mutateAsync(pendingDelete.id)
      if (pendingDelete.image_url) {
        evictCachedImage(pendingDelete.image_url).catch(() => {})
      }
      toast.success('Produk dihapus')
      setPendingDelete(null)
    } catch (e) {
      toastApiError(e, 'Gagal menghapus produk')
    }
  }

  if (isPending) return <SkeletonTable />

  if (!data?.length) {
    return (
      <EmptyState
        icon={Package}
        title="Belum ada produk"
        description="Grid kasir akan kosong sampai produk pertama dibuat."
        action={
          <Link href="/admin/products/new" className={buttonVariants({ variant: 'primary' })}>
            Tambah Produk
          </Link>
        }
      />
    )
  }

  return (
    <>
      <div data-tour="products-table">
        <Table>
          <THead>
            <TR>
              <TH>Nama</TH>
              <TH>Kategori</TH>
              <TH numeric>Harga jual</TH>
              <TH numeric>HPP</TH>
              <TH numeric>Resep</TH>
              <TH>Aksi</TH>
            </TR>
          </THead>
          <TBody>
            {data.map((product, idx) => {
              const hppMinor = calculateHpp(product.recipes)
              const belowCost = product.price_minor < hppMinor && product.recipes.length > 0

              return (
                <TR key={product.id}>
                  <TD className="font-medium">
                    <div className="flex items-center gap-3">
                      <div className="size-10 shrink-0 overflow-hidden rounded-md border border-border bg-bg-subtle">
                        <CachedImage
                          src={product.image_url}
                          alt={product.name}
                          className="size-full object-cover"
                        />
                      </div>
                      <div>
                        <div>{product.name}</div>
                        {product.sku ? (
                          <div className="font-mono text-xs font-normal text-fg-muted">{product.sku}</div>
                        ) : null}
                      </div>
                    </div>
                  </TD>
                  <TD className="text-fg-muted">{product.category?.name ?? '—'}</TD>
                  <TD numeric>
                    <Money minor={product.price_minor} size="sm" tone={belowCost ? 'danger' : 'default'} />
                  </TD>
                  <TD numeric>
                    {product.recipes.length ? (
                      <Money minor={hppMinor} size="sm" tone="muted" />
                    ) : (
                      <span className="text-fg-subtle">—</span>
                    )}
                  </TD>
                  <TD numeric>
                    {product.recipes.length === 0 ? (
                      <Badge tone="neutral">Tanpa resep</Badge>
                    ) : (
                      <Num>{product.recipes.length}</Num>
                    )}
                  </TD>
                  <TD>
                    <div className="flex items-center gap-4">
                      <Link
                        href={`/admin/products/${product.id}/edit`}
                        data-tour={idx === 0 ? 'product-row-edit-btn' : undefined}
                        className="font-medium text-accent underline"
                      >
                        Ubah
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        data-tour={idx === 0 ? 'product-row-delete-btn' : undefined}
                        className="text-danger"
                        onClick={() => setPendingDelete(product)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        pending={deleteProduct.isPending}
        title={`Hapus produk ${pendingDelete?.name ?? ''}?`}
        description="Produk yang dihapus tidak akan ditampilkan lagi pada daftar menu kasir. Riwayat transaksi masa lalu yang memuat produk ini tetap tersimpan dengan aman."
      />
    </>
  )
}
