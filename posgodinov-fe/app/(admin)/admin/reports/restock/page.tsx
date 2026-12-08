import { redirect } from 'next/navigation'

/** Halaman Laporan Restock telah dinonaktifkan; arahkan ke Pembukuan. */
export default function RestockReportPage() {
  redirect('/admin/reports/bookkeeping')
}
