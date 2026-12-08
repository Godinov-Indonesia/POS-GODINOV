import { redirect } from 'next/navigation'

/** Halaman Laporan Waste telah dinonaktifkan; arahkan ke Pembukuan. */
export default function WasteReportPage() {
  redirect('/admin/reports/bookkeeping')
}
