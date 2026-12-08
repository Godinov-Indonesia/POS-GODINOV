'use client'

import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  RotateCcw,
  Tags,
  UploadCloud,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table'
import { toast, toastApiError } from '@/components/ui/toaster'
import {
  useCategories,
  useCreateCategoriesBulk,
} from '@/features/admin/categories/hooks/useCategories'
import { useCreateRawMaterialsBulk } from '@/features/admin/inventory/hooks/useRawMaterials'
import { useCreateProductsBulk } from '@/features/admin/products/hooks/useProducts'
import {
  buildImportExampleText,
  downloadImportTemplate,
  IMPORT_KIND_ORDER,
  IMPORT_META,
  IMPORT_SPECS,
  parseImportMatrix,
  readSpreadsheetFile,
  readSpreadsheetText,
  type ImportKind,
  type ParsedImport,
  type PreviewRow,
  type SpreadsheetMatrix,
} from '@/features/admin/products/lib/spreadsheet-import'
import { OutletGuard } from '@/features/admin/shell/OutletGuard'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { cn } from '@/lib/utils/cn'

const PREVIEW_LIMIT = 100
const MAX_FILE_BYTES = 10 * 1024 * 1024

const KIND_ICON: Record<ImportKind, LucideIcon> = {
  products: Package,
  categories: Tags,
  'raw-materials': Boxes,
}

const STEPS = [
  {
    number: 1,
    title: 'Unduh Template',
    description: 'Pilih jenis data lalu unduh file .xlsx.',
  },
  {
    number: 2,
    title: 'Upload & Preview',
    description: 'Unggah file dan periksa validasi per baris.',
  },
  {
    number: 3,
    title: 'Impor',
    description: 'Kirim baris valid ke sistem.',
  },
] as const

/** Impor Massal — Produk, Kategori, dan Bahan Baku. */
export function BulkImport() {
  const searchParams = useSearchParams()
  const rawKind = searchParams.get('kind')
  const initialKind: ImportKind =
    rawKind === 'categories' || rawKind === 'raw-materials' || rawKind === 'products'
      ? rawKind
      : 'products'

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Impor Massal"
        description="Unduh template Excel, unggah kembali, lalu periksa validasi sebelum impor."
      />
      <OutletGuard>
        {(outletId) => <BulkImportContent outletId={outletId} initialKind={initialKind} />}
      </OutletGuard>
    </div>
  )
}

export function BulkImportContent({
  outletId,
  initialKind = 'products',
}: {
  outletId: string
  initialKind?: ImportKind
}) {
  const { data: categories, isPending: categoriesPending } = useCategories(outletId)
  const createProducts = useCreateProductsBulk(outletId)
  const createCategories = useCreateCategoriesBulk(outletId)
  const createRawMaterials = useCreateRawMaterialsBulk(outletId)

  const [kind, setKind] = React.useState<ImportKind>(initialKind)
  const [matrix, setMatrix] = React.useState<SpreadsheetMatrix | null>(null)
  const [fileName, setFileName] = React.useState<string | null>(null)
  const [sourceMode, setSourceMode] = React.useState<'file' | 'text'>('file')
  const [text, setText] = React.useState('')
  const [templateError, setTemplateError] = React.useState<string | null>(null)
  const [fileError, setFileError] = React.useState<string | null>(null)
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<{ count: number } | null>(null)
  const [parsing, setParsing] = React.useState(false)
  const [downloading, setDownloading] = React.useState(false)
  const [dragActive, setDragActive] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const submittingRef = React.useRef(false)

  const meta = IMPORT_META[kind]
  const spec = IMPORT_SPECS[kind]
  const previewColumns = spec.columns.filter((column) => column.preview)

  const categoriesForParser = React.useMemo(
    () => categories?.map((category) => ({ id: category.id, name: category.name })),
    [categories],
  )

  const parsed = React.useMemo<ParsedImport | null>(
    () => (matrix ? parseImportMatrix(kind, matrix, categoriesForParser) : null),
    [matrix, kind, categoriesForParser],
  )

  const rows: PreviewRow[] = parsed?.rows ?? []
  const validRows = rows.filter((row) => row.errors.length === 0)
  const invalidRows = rows.filter((row) => row.errors.length > 0)
  const warningCount = rows.reduce((total, row) => total + row.warnings.length, 0)
  const pending =
    createProducts.isPending || createCategories.isPending || createRawMaterials.isPending

  const canImport = Boolean(
    parsed &&
      !parsed.headerError &&
      invalidRows.length === 0 &&
      validRows.length > 0 &&
      !pending &&
      !result &&
      (kind !== 'products' || !categoriesPending),
  )

  const currentStep = result ? 3 : matrix ? 2 : 1
  const visibleRows =
    rows.length <= PREVIEW_LIMIT
      ? rows
      : rows.filter(
          (row, index) =>
            index < PREVIEW_LIMIT || row.errors.length > 0 || row.warnings.length > 0,
        )

  const resetImport = () => {
    setMatrix(null)
    setFileName(null)
    setSourceMode('file')
    setText('')
    setTemplateError(null)
    setFileError(null)
    setSubmitError(null)
    setResult(null)
    setDragActive(false)
  }

  const chooseKind = (next: ImportKind) => {
    if (pending || next === kind) return
    resetImport()
    setKind(next)
  }

  const handleFile = React.useCallback(
    async (file: File) => {
      if (parsing || pending) return

      setFileError(null)
      setSubmitError(null)
      setResult(null)
      setMatrix(null)
      setFileName(null)

      if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
        setFileError('Format file harus .xlsx, .xls, atau .csv.')
        return
      }

      if (file.size > MAX_FILE_BYTES) {
        setFileError('Ukuran file maksimal 10 MB.')
        return
      }

      setParsing(true)
      try {
        const nextMatrix = await readSpreadsheetFile(file)
        setMatrix(nextMatrix)
        setFileName(file.name)
        setSourceMode('file')
      } catch (error) {
        setFileError(
          error instanceof Error
            ? error.message
            : 'File tidak dapat dibaca. Pastikan file tidak rusak.',
        )
      } finally {
        setParsing(false)
      }
    },
    [parsing, pending],
  )

  const handleText = async () => {
    if (parsing || pending) return

    if (!text.trim()) {
      setFileError('Tempel data terlebih dahulu.')
      return
    }

    setParsing(true)
    setFileError(null)
    setSubmitError(null)
    setResult(null)
    setMatrix(null)
    setFileName(null)

    try {
      const nextMatrix = await readSpreadsheetText(text)
      setMatrix(nextMatrix)
      setFileName('Tempelan teks / CSV')
    } catch (error) {
      setFileError(
        error instanceof Error
          ? error.message
          : 'Teks tidak dapat dibaca. Pastikan baris header sesuai template.',
      )
    } finally {
      setParsing(false)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setDragActive(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void handleFile(file)
  }

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void handleFile(file)
    event.target.value = ''
  }

  const handleDownload = async () => {
    setDownloading(true)
    setTemplateError(null)
    try {
      await downloadImportTemplate(kind)
      toast.success(`Template ${meta.label.toLowerCase()} berhasil diunduh`)
    } catch (error) {
      setTemplateError(
        error instanceof Error ? error.message : 'Template tidak dapat dibuat. Coba lagi.',
      )
    } finally {
      setDownloading(false)
    }
  }

  const handleImport = async () => {
    if (
      submittingRef.current ||
      !parsed ||
      parsed.headerError ||
      invalidRows.length > 0 ||
      validRows.length === 0
    ) {
      return
    }

    submittingRef.current = true
    setSubmitError(null)
    setResult(null)

    try {
      let importedCount = 0

      if (parsed.kind === 'products') {
        const payloads = parsed.rows
          .filter((row) => row.errors.length === 0)
          .map((row) => row.payload)
        const created = await createProducts.mutateAsync(payloads)
        importedCount = created.length || payloads.length
      } else if (parsed.kind === 'categories') {
        const payloads = parsed.rows
          .filter((row) => row.errors.length === 0)
          .map((row) => row.payload)
        const created = await createCategories.mutateAsync(payloads)
        importedCount = created.length || payloads.length
      } else {
        const payloads = parsed.rows
          .filter((row) => row.errors.length === 0)
          .map((row) => row.payload)
        const created = await createRawMaterials.mutateAsync(payloads)
        importedCount = created.length || payloads.length
      }

      setResult({ count: importedCount })
      toast.success(`${importedCount} ${meta.plural} berhasil diimpor`)
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : `Gagal mengimpor ${meta.plural}.`,
      )
      toastApiError(error, `Gagal mengimpor ${meta.plural}`)
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {STEPS.map((step) => {
          const done =
            step.number < currentStep || (step.number === 3 && Boolean(result))
          const active = step.number === currentStep && !done

          return (
            <div
              key={step.number}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3',
                active
                  ? 'border-brand-cobalt/40 bg-surface'
                  : 'border-border bg-surface',
              )}
            >
              <StepBadge number={step.number} active={active} done={done} />
              <div className="min-w-0">
                <p className="text-pos-sm font-semibold text-fg">{step.title}</p>
                <p className="truncate text-pos-xs text-fg-muted">{step.description}</p>
              </div>
            </div>
          )
        })}
      </div>

      <Card data-tour="import-template-card">
        <CardHeader className="flex-row items-start gap-3">
          <StepBadge number={1} active={currentStep === 1} done={Boolean(matrix)} />
          <div className="flex flex-col gap-1">
            <CardTitle>Unduh Template Excel</CardTitle>
            <CardDescription>
              Pilih jenis data. Template berisi header yang jelas, 2 baris contoh, dan sheet
              petunjuk pengisian.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {IMPORT_KIND_ORDER.map((option) => {
              const Icon = KIND_ICON[option]
              const optionMeta = IMPORT_META[option]
              const selected = option === kind

              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  disabled={pending}
                  onClick={() => chooseKind(option)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                    'disabled:cursor-not-allowed disabled:opacity-60',
                    selected
                      ? 'border-brand-cobalt bg-brand-cobalt text-white shadow-card'
                      : 'border-border bg-surface text-fg hover:bg-bg-muted',
                  )}
                >
                  <Icon
                    className={cn(
                      'mt-0.5 size-5 shrink-0',
                      selected ? 'text-white' : 'text-brand-cobalt',
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-pos-sm font-semibold">{optionMeta.label}</span>
                    <span
                      className={cn(
                        'mt-0.5 block text-pos-xs',
                        selected ? 'text-white/80' : 'text-fg-muted',
                      )}
                    >
                      {optionMeta.description}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border-strong bg-surface-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-cobalt/10 text-brand-cobalt">
                <FileSpreadsheet className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-pos-sm font-semibold text-fg">Template {meta.label}</p>
                <p className="text-pos-xs text-fg-muted">
                  File .xlsx siap diedit di Excel, Google Sheets, atau LibreOffice.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={handleDownload}
              disabled={downloading}
              data-tour="import-download-btn"
              className="shrink-0 bg-[#004AC6] text-white"
            >
              {downloading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              {downloading ? 'Membuat template…' : 'Unduh Template Excel (.xlsx)'}
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {spec.columns.map((column) => (
              <Badge key={column.field} tone={column.required ? 'info' : 'neutral'}>
                {column.header}
              </Badge>
            ))}
          </div>

          <Banner tone="info" title="Kolom bertanda * wajib diisi">
            Hapus atau ganti 2 baris contoh sebelum mengunggah. Baris contoh yang masih utuh akan
            ditandai sebagai kesalahan agar tidak ikut terimpor.
          </Banner>

          {templateError ? (
            <Banner tone="danger" title="Template tidak dapat dibuat">
              {templateError}
            </Banner>
          ) : null}
        </CardContent>
      </Card>

      <Card data-tour="import-upload-card">
        <CardHeader className="flex-row items-start gap-3">
          <StepBadge
            number={2}
            active={currentStep === 2}
            done={Boolean(result)}
          />
          <div className="flex flex-col gap-1">
            <CardTitle>Upload & Preview</CardTitle>
            <CardDescription>
              Tarik dan lepas file Excel/CSV, atau tempel data langsung. Semua pembacaan file
              dilakukan di browser.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="inline-flex w-fit rounded-lg border border-border bg-bg-muted p-1">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={cn(
                'rounded-md px-3 py-1.5 text-pos-xs font-semibold transition-colors',
                sourceMode === 'file'
                  ? 'bg-surface text-fg shadow-card'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('text')}
              className={cn(
                'rounded-md px-3 py-1.5 text-pos-xs font-semibold transition-colors',
                sourceMode === 'text'
                  ? 'bg-surface text-fg shadow-card'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              Tempel Teks / CSV
            </button>
          </div>

          {sourceMode === 'file' ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                className="sr-only"
                onChange={handleFileInput}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                disabled={parsing || pending}
                className={cn(
                  'flex min-h-44 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors',
                  'disabled:cursor-not-allowed disabled:opacity-60',
                  dragActive
                    ? 'border-brand-cobalt bg-brand-cobalt/5'
                    : 'border-border-strong bg-surface hover:border-brand-cobalt/60 hover:bg-bg-muted/50',
                )}
              >
                {parsing ? (
                  <Loader2 className="size-8 animate-spin text-brand-cobalt" aria-hidden="true" />
                ) : (
                  <UploadCloud className="size-8 text-brand-cobalt" aria-hidden="true" />
                )}
                <span className="text-pos-base font-semibold text-fg">
                  {parsing ? 'Membaca file…' : 'Tarik & lepas file di sini'}
                </span>
                <span className="text-pos-sm text-fg-muted">atau klik untuk memilih file</span>
                <span className="text-pos-xs text-fg-subtle">
                  .xlsx, .xls, .csv — maksimal 10 MB
                </span>
              </button>
            </>
          ) : (
            <>
              <Field
                label="Tempel data"
                htmlFor="import-text"
                hint="Tempel langsung dari Excel (dipisah tab) atau CSV. Baris header wajib ada."
              >
                <Textarea
                  id="import-text"
                  rows={10}
                  className="font-mono text-pos-sm"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder={buildImportExampleText(kind)}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  onClick={() => void handleText()}
                  disabled={parsing || pending || !text.trim()}
                >
                  {parsing ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="size-4" aria-hidden="true" />
                  )}
                  Proses Teks
                </Button>
                <Button
                  variant="neutral"
                  onClick={() => setText(buildImportExampleText(kind))}
                  data-tour="import-example-btn"
                >
                  Isi dengan contoh
                </Button>
              </div>
            </>
          )}

          {fileName ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-pos-sm text-fg">
              <FileSpreadsheet className="size-4 shrink-0 text-brand-cobalt" aria-hidden="true" />
              <span className="min-w-0 truncate">{fileName}</span>
            </div>
          ) : null}

          {fileError ? (
            <Banner tone="danger" title="File tidak dapat diproses">
              {fileError}
            </Banner>
          ) : null}
        </CardContent>
      </Card>

      <Card data-tour="import-preview-card">
        <CardHeader className="flex-row items-start gap-3">
          <StepBadge
            number={3}
            active={currentStep === 3}
            done={Boolean(result)}
          />
          <div className="flex flex-col gap-1">
            <CardTitle>Preview & Eksekusi Impor</CardTitle>
            <CardDescription>
              Hanya baris tanpa kesalahan yang dapat dikirim. Impor bersifat all-or-nothing.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!matrix ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface-subtle p-4 text-pos-sm text-fg-muted">
              Unggah file atau tempel data terlebih dahulu. Preview dan validasi akan muncul di
              sini.
            </p>
          ) : parsed?.headerError ? (
            <Banner tone="danger" title="File belum sesuai template">
              {parsed.headerError}
            </Banner>
          ) : rows.length === 0 ? (
            <Banner tone="warning" title="Tidak ada baris data">
              File hanya berisi header. Tambahkan baris data lalu unggah ulang.
            </Banner>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success" icon={CheckCircle2}>
                  {validRows.length} Baris Siap Impor
                </Badge>
                <Badge
                  tone={invalidRows.length > 0 ? 'danger' : 'neutral'}
                  icon={invalidRows.length > 0 ? AlertTriangle : CheckCircle2}
                >
                  {invalidRows.length} Baris Perlu Diperbaiki
                </Badge>
                {warningCount > 0 ? (
                  <Badge tone="warning" icon={AlertTriangle}>
                    {warningCount} Peringatan
                  </Badge>
                ) : null}
                <span className="text-pos-xs text-fg-muted">
                  Total {rows.length} baris data
                </span>
              </div>

              <Table>
                <THead>
                  <TR>
                    <TH className="w-16">Baris</TH>
                    {previewColumns.map((column) => (
                      <TH key={column.field} numeric={column.numeric}>
                        {column.header}
                      </TH>
                    ))}
                    <TH className="min-w-56">Status</TH>
                  </TR>
                </THead>
                <TBody>
                  {visibleRows.map((row) => (
                    <PreviewTableRow
                      key={row.line}
                      row={row}
                      numericColumns={previewColumns.map((column) => Boolean(column.numeric))}
                    />
                  ))}
                </TBody>
              </Table>

              {rows.length > PREVIEW_LIMIT ? (
                <p className="text-pos-xs text-fg-muted">
                  Menampilkan {visibleRows.length} dari {rows.length} baris. Seluruh baris
                  bermasalah atau berperingatan tetap ditampilkan; baris valid lainnya akan ikut
                  diimpor.
                </p>
              ) : null}

              {result ? (
                <div
                  role="status"
                  className="flex flex-col gap-3 rounded-xl border border-success-text/30 bg-success-subtle p-4 text-success-text sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-pos-sm font-semibold">
                        {result.count} {meta.plural} berhasil diimpor
                      </p>
                      <p className="text-pos-xs">
                        Data sudah masuk ke outlet aktif dan daftar terkait telah diperbarui.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={meta.listHref}
                      className={buttonVariants({ variant: 'neutral', size: 'sm' })}
                    >
                      {meta.listLabel}
                    </Link>
                    <Button variant="ghost" size="sm" onClick={resetImport}>
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Impor Lagi
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-surface-subtle p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-pos-sm font-semibold text-fg">3. Eksekusi Impor</p>
                      <p className="text-pos-sm text-fg-muted">
                        {invalidRows.length > 0
                          ? `Perbaiki ${invalidRows.length} baris bermasalah, lalu unggah ulang file.`
                          : kind === 'products' && categoriesPending
                            ? 'Memuat daftar kategori outlet, sebentar…'
                            : validRows.length > 0
                              ? `${validRows.length} baris valid siap dikirim ke sistem.`
                              : 'Belum ada baris valid untuk diimpor.'}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      className="shrink-0 bg-[#004AC6] text-white"
                      onClick={() => void handleImport()}
                      disabled={!canImport}
                      data-tour="import-submit-btn"
                    >
                      {pending ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                      )}
                      {pending ? 'Mengimpor…' : `Impor ${validRows.length} Data Sekarang`}
                    </Button>
                  </div>

                  {submitError ? (
                    <Banner tone="danger" title="Impor gagal" className="mt-3">
                      {submitError}
                    </Banner>
                  ) : null}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StepBadge({
  number,
  active,
  done,
}: {
  number: number
  active: boolean
  done: boolean
}) {
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full text-pos-sm font-bold',
        done
          ? 'bg-success-subtle text-success-text'
          : active
            ? 'bg-brand-cobalt text-white'
            : 'bg-bg-muted text-fg-muted',
      )}
      aria-hidden="true"
    >
      {done ? <CheckCircle2 className="size-4" /> : number}
    </span>
  )
}

function PreviewTableRow({
  row,
  numericColumns,
}: {
  row: PreviewRow
  numericColumns: boolean[]
}) {
  return (
    <TR className={row.errors.length > 0 ? 'bg-danger-subtle/30' : undefined}>
      <TD className="align-top font-mono text-pos-xs text-fg-muted">{row.line}</TD>
      {row.cells.map((cell, index) => (
        <TD
          key={index}
          numeric={Boolean(cell.numeric ?? numericColumns[index])}
          className={cn('align-top', cell.muted && 'text-fg-subtle')}
        >
          {cell.text}
        </TD>
      ))}
      <TD className="min-w-56 align-top">
        {row.errors.length > 0 ? (
          <div className="flex flex-col gap-1">
            {row.errors.map((error) => (
              <span key={error} className="flex items-start gap-1 text-pos-xs text-danger">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </span>
            ))}
          </div>
        ) : (
          <Badge tone="success" icon={CheckCircle2}>
            Siap
          </Badge>
        )}

        {row.warnings.length > 0 ? (
          <div className="mt-1 flex flex-col gap-1">
            {row.warnings.map((warning) => (
              <span key={warning} className="flex items-start gap-1 text-pos-xs text-warning-text">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{warning}</span>
              </span>
            ))}
          </div>
        ) : null}
      </TD>
    </TR>
  )
}
