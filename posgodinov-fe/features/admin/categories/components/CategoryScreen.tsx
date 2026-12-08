'use client'

import { ArrowLeft, Plus, Tags } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, SkeletonTable } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toast, toastApiError } from '@/components/ui/toaster'
import {
  useCategories,
  useCreateCategoriesBulk,
  useCreateCategory,
} from '@/features/admin/categories/hooks/useCategories'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'

/** D-09 Kategori — docs/04 §B.1. */
export function CategoryScreen() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Kategori Produk"
        description="Pengelompokan produk pada tab kasir. Bersifat per-outlet."
        action={
          <Link
            href="/admin/categories/new"
            className={buttonVariants({ variant: 'primary' })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Kategori
          </Link>
        }
      />

      <OutletGuard>{(outletId) => <CategoryContent outletId={outletId} />}</OutletGuard>
    </div>
  )
}

export function CategoryContent({ outletId }: { outletId: string }) {
  const { data, isPending, error } = useCategories(outletId)

  React.useEffect(() => {
    if (error) toastApiError(error, 'Gagal memuat kategori')
  }, [error])

  return (
    <div className="min-w-0" data-tour="categories-list-area">
      {isPending ? (
        <SkeletonTable />
      ) : !data?.length ? (
        <EmptyState
          icon={Tags}
          title="Belum ada kategori"
          description="Produk tanpa kategori tetap muncul di kasir pada tab “Lainnya”, tetapi kategori membuat grid kasir jauh lebih cepat dipindai."
          action={
            <Link
              href="/admin/categories/new"
              className={buttonVariants({ variant: 'primary' })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Kategori
            </Link>
          }
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Nama</TH>
              <TH>Deskripsi</TH>
            </TR>
          </THead>
          <TBody>
            {data.map((category) => (
              <TR key={category.id}>
                <TD className="font-medium">{category.name}</TD>
                <TD className="text-fg-muted">{category.description || '—'}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  )
}

/** Halaman khusus Tambah Kategori (/admin/categories/new). */
export function CategoryCreatePage() {
  const router = useRouter()
  const [mode, setMode] = React.useState<'single' | 'bulk'>('single')

  const goBackToCategories = () => {
    router.push('/admin/products?tab=categories')
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link
        href="/admin/products?tab=categories"
        className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke Daftar Kategori
      </Link>

      <PageHeader
        title="Tambah Kategori"
        description="Kategori tampil sebagai tab pengelompokan produk di layar kasir & menu QR."
      />

      <div
        role="tablist"
        aria-label="Mode tambah kategori"
        className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-bg-muted p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'single'}
          onClick={() => setMode('single')}
          className={
            mode === 'single'
              ? 'rounded-full bg-surface px-4 py-1.5 text-pos-xs font-semibold text-fg shadow-xs transition-colors cursor-pointer'
              : 'rounded-full px-4 py-1.5 text-pos-xs font-medium text-fg-muted transition-colors hover:text-fg cursor-pointer'
          }
        >
          Satuan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'bulk'}
          onClick={() => setMode('bulk')}
          className={
            mode === 'bulk'
              ? 'rounded-full bg-surface px-4 py-1.5 text-pos-xs font-semibold text-fg shadow-xs transition-colors cursor-pointer'
              : 'rounded-full px-4 py-1.5 text-pos-xs font-medium text-fg-muted transition-colors hover:text-fg cursor-pointer'
          }
        >
          Banyak Sekaligus
        </button>
      </div>

      <OutletGuard>
        {(outletId) => (
          <Card>
            <CardHeader>
              <CardTitle>
                {mode === 'single' ? 'Detail Kategori Baru' : 'Tambah Banyak Kategori Sekaligus'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {mode === 'single' ? (
                <SingleCategoryFormFields
                  outletId={outletId}
                  onSuccess={goBackToCategories}
                  onCancel={goBackToCategories}
                />
              ) : (
                <BulkCategoryFormFields
                  outletId={outletId}
                  onSuccess={goBackToCategories}
                  onCancel={goBackToCategories}
                />
              )}
            </CardContent>
          </Card>
        )}
      </OutletGuard>
    </div>
  )
}

function SingleCategoryFormFields({
  outletId,
  onSuccess,
  onCancel,
}: {
  outletId: string
  onSuccess?: () => void
  onCancel?: () => void
}) {
  const createCategory = useCreateCategory(outletId)
  const [name, setName] = React.useState('')
  const [description, setDescription] = React.useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await createCategory.mutateAsync({ name: name.trim(), description: description.trim() })
      toast.success('Kategori ditambahkan')
      setName('')
      setDescription('')
      onSuccess?.()
    } catch (error) {
      toastApiError(error, 'Gagal menambahkan kategori')
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Nama kategori" htmlFor="category-name" required>
        <Input
          id="category-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Minuman Panas"
          autoFocus
        />
      </Field>
      <Field label="Deskripsi" htmlFor="category-description" hint="Opsional.">
        <Textarea
          id="category-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Keterangan singkat kategori (opsional)"
        />
      </Field>
      <div className="mt-2 flex items-center justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="neutral" onClick={onCancel}>
            Batal
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          className="bg-[#004AC6] text-white hover:bg-[#003EA8]"
          disabled={createCategory.isPending || !name.trim()}
        >
          {createCategory.isPending ? 'Menyimpan…' : 'Simpan Kategori'}
        </Button>
      </div>
    </form>
  )
}

function BulkCategoryFormFields({
  outletId,
  onSuccess,
  onCancel,
}: {
  outletId: string
  onSuccess?: () => void
  onCancel?: () => void
}) {
  const createBulk = useCreateCategoriesBulk(outletId)
  const [raw, setRaw] = React.useState('')

  const names = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!names.length) return
    try {
      await createBulk.mutateAsync(names.map((name) => ({ name, description: '' })))
      toast.success(`${names.length} kategori ditambahkan`)
      setRaw('')
      onSuccess?.()
    } catch (error) {
      toastApiError(error, 'Gagal menambahkan kategori massal')
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field
        label="Satu nama per baris"
        htmlFor="category-bulk"
        required
        hint="Seluruh batch dibatalkan bila ada satu baris yang ditolak server."
      >
        <Textarea
          id="category-bulk"
          rows={6}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={'Minuman Panas\nMinuman Dingin\nMakanan Ringan'}
        />
      </Field>
      <div className="mt-2 flex items-center justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="neutral" onClick={onCancel}>
            Batal
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          className="bg-[#004AC6] text-white hover:bg-[#003EA8]"
          disabled={createBulk.isPending || !names.length}
        >
          {createBulk.isPending ? 'Menyimpan…' : `Tambah ${names.length || ''} Kategori`}
        </Button>
      </div>
    </form>
  )
}

/** Dipakai di OnboardingGate. */
export function SingleCategoryForm({
  outletId,
  onSuccess,
}: {
  outletId: string
  onSuccess?: () => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tambah kategori</CardTitle>
      </CardHeader>
      <CardContent>
        <SingleCategoryFormFields outletId={outletId} onSuccess={onSuccess} />
      </CardContent>
    </Card>
  )
}
