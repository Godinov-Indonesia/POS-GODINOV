import type { PackageFilterParams, PromoFilterParams } from '@/lib/types/api'
import type { DateRange } from '@/lib/time'

/**
 * Factory query key — docs/05 §1.2.2.
 *
 * ⚠️ `activeOutletId` **wajib** menjadi bagian query key ([04 §B.2]).
 * Melanggar aturan ini menghasilkan bug paling berbahaya di aplikasi ini: data
 * outlet A ditampilkan setelah pengguna berpindah ke outlet B.
 *
 * Seluruh key ber-scope outlet berbagi prefiks `['outlet', outletId]` sehingga
 * satu `removeQueries()` membersihkan semuanya saat berpindah outlet.
 */
export const queryKeys = {
  bootstrap: () => ['business', 'bootstrap'] as const,
  outlets: () => ['outlets'] as const,

  outletScope: (outletId: string) => ['outlet', outletId] as const,

  staff: (o: string) => [...queryKeys.outletScope(o), 'staff'] as const,
  outletTables: (o: string) => [...queryKeys.outletScope(o), 'tables'] as const,
  /** `GET /v1/business/staff` — lintas outlet, tidak ber-scope. */
  allStaff: () => ['staff', 'all'] as const,
  categories: (o: string) => [...queryKeys.outletScope(o), 'categories'] as const,
  products: (o: string) => [...queryKeys.outletScope(o), 'products'] as const,
  rawMaterials: (o: string) => [...queryKeys.outletScope(o), 'raw-materials'] as const,
  receiptSettings: (o: string) => [...queryKeys.outletScope(o), 'receipt-settings'] as const,
  restockRecommendations: (o: string, shiftId?: string | null) =>
    [...queryKeys.outletScope(o), 'restock-recommendations', shiftId || 'latest'] as const,

  reportDashboard: (o: string, range: DateRange) =>
    [...queryKeys.outletScope(o), 'reports', 'dashboard', range.start, range.end] as const,
  reportTransactions: (o: string, range: DateRange) =>
    [...queryKeys.outletScope(o), 'reports', 'transactions', range.start, range.end] as const,
  reportBookkeeping: (o: string, range: DateRange) =>
    [...queryKeys.outletScope(o), 'reports', 'bookkeeping', range.start, range.end] as const,
  reportRestock: (o: string) => [...queryKeys.outletScope(o), 'reports', 'restock'] as const,
  reportWaste: (o: string) => [...queryKeys.outletScope(o), 'reports', 'waste'] as const,
  reportShiftReconciliation: (o: string, range: DateRange) =>
    [...queryKeys.outletScope(o), 'reports', 'shift-reconciliation', range.start, range.end] as const,
  reportShiftDetail: (o: string, shiftId: string) =>
    [...queryKeys.outletScope(o), 'reports', 'shift-reconciliation', 'detail', shiftId] as const,
  reportOpnames: (o: string) => [...queryKeys.outletScope(o), 'reports', 'opnames'] as const,
  soForms: (o: string, status?: string) =>
    [...queryKeys.outletScope(o), 'so-forms', status ?? 'all'] as const,
  soFormDetail: (o: string, formId: string) =>
    [...queryKeys.outletScope(o), 'so-forms', 'detail', formId] as const,

  posCredentials: () => ['business', 'pos-credentials'] as const,
  paymentStatus: () => ['business', 'payment-status'] as const,
  subscription: () => ['subscription'] as const,
  subscriptionInvoices: () => ['subscription', 'invoices'] as const,
  subscriptionInvoice: (invoiceNumber: string) =>
    ['subscription', 'invoices', invoiceNumber] as const,
  promos: (filter?: PromoFilterParams) => ['promos', filter ?? {}] as const,
  promoDetail: (id: string) => ['promos', 'detail', id] as const,
  promoRevisions: (id: string) => ['promos', 'revisions', id] as const,
  promoPackages: (filter?: PackageFilterParams) => ['promo-packages', filter ?? {}] as const,
  promoPackageDetail: (id: string) => ['promo-packages', 'detail', id] as const,
  promoPackageRevisions: (id: string) => ['promo-packages', 'revisions', id] as const,
} as const
