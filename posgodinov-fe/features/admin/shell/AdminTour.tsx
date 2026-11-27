'use client'

import * as React from 'react'

import { SpotlightTour, type TourStep } from '@/components/ui/spotlight-tour'
import { completeBusinessTour, getBusinessMe } from '@/lib/api/endpoints/auth'
import { useSessionStore } from '@/lib/auth/session-store'

const TOUR_CACHE_PREFIX = 'godinov.admin.tour-done.'

export const ADMIN_TOUR_STEPS: TourStep[] = [
  {
    id: 'outlet-switcher',
    target: 'outlet-switcher',
    area: 'header',
    title: 'Pemilih Outlet Aktif',
    description:
      'Gunakan dropdown ini untuk berpindah cabang outlet. Seluruh data produk, staf, stok, dan laporan mengikuti outlet yang dipilih.',
  },
  {
    id: 'nav-outlets',
    target: 'nav-outlets',
    area: 'sidebar',
    title: 'Outlet & Info Pemasangan',
    description:
      'Kelola cabang bisnis Anda di sini. Buka "Info pemasangan" pada tiap outlet untuk mengunduh APK Android dan menyalin kredensial penautan perangkat.',
  },
  {
    id: 'nav-staff',
    target: 'nav-staff',
    area: 'sidebar',
    title: 'Daftarkan Staff & PIN Kasir',
    description:
      'Tambahkan kasir, supervisor, atau admin gudang beserta PIN 4–6 digit yang dipakai saat login di perangkat Android POS.',
  },
  {
    id: 'nav-products',
    target: 'nav-products',
    area: 'sidebar',
    title: 'Katalog Produk & Resep',
    description:
      'Atur kategori, produk jual, bahan baku, serta resep (BOM) agar stok gudang otomatis terpotong setiap transaksi kasir.',
  },
  {
    id: 'nav-promos',
    target: 'nav-promos',
    area: 'sidebar',
    title: 'Promo & Paket Bundling',
    description:
      'Buat kode voucher, diskon otomatis per produk/kategori, promo beli X gratis Y, dan paket bundling (tersedia di paket Pro & Enterprise).',
  },
  {
    id: 'nav-reports',
    target: 'nav-reports',
    area: 'sidebar',
    title: 'Laporan & Rekonsiliasi Shift',
    description:
      'Pantau riwayat transaksi penjualan, diskon promo yang terpakai, serta selisih kas laci dari penutupan shift kasir.',
  },
  {
    id: 'header-subscription',
    target: 'header-subscription',
    area: 'header',
    title: 'Status Paket Langganan',
    description:
      'Cek kuota outlet, fitur aktif, atau lakukan upgrade ke Pro/Enterprise kapan saja dari tombol ini. Anda dapat mengulang tour dari ikon kompas di sebelahnya.',
  },
]

function isCachedDone(businessId: string): boolean {
  if (typeof window === 'undefined') return false
  return window.localStorage.getItem(`${TOUR_CACHE_PREFIX}${businessId}`) === '1'
}

function setCachedDone(businessId: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(`${TOUR_CACHE_PREFIX}${businessId}`, '1')
}

export function AdminTour({
  manualOpen,
  onManualClose,
  onSetMobileSidebar,
}: {
  manualOpen: boolean
  onManualClose: () => void
  onSetMobileSidebar: (open: boolean) => void
}) {
  const business = useSessionStore((s) => s.business)
  const status = useSessionStore((s) => s.status)
  const setBusiness = useSessionStore((s) => s.setBusiness)

  const [autoOpen, setAutoOpen] = React.useState(false)
  const [stepIndex, setStepIndex] = React.useState(0)
  const checkedRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (status !== 'authenticated' || !business?.id) return
    if (business.tour_completed_at || isCachedDone(business.id)) {
      setCachedDone(business.id)
      return
    }
    if (checkedRef.current === business.id) return
    checkedRef.current = business.id

    let cancelled = false
    let openTimer: number | undefined

    void (async () => {
      try {
        const latest = await getBusinessMe()
        if (cancelled) return
        setBusiness(latest)
        if (latest.tour_completed_at) {
          setCachedDone(latest.id)
          return
        }
      } catch {
        // Fallback ke state sesi yang ada bila /me gagal sesaat
      }

      if (!cancelled) {
        openTimer = window.setTimeout(() => {
          setStepIndex(0)
          setAutoOpen(true)
        }, 500)
      }
    })()

    return () => {
      cancelled = true
      if (openTimer) window.clearTimeout(openTimer)
    }
  }, [status, business, setBusiness])

  const isOpen = manualOpen || autoOpen

  // Reset indeks ke langkah pertama setiap kali tour dibuka ulang secara manual
  React.useEffect(() => {
    if (manualOpen) {
      // Gunakan callback di timer 0ms agar tidak memicu cascading setState sinkron
      const t = window.setTimeout(() => setStepIndex(0), 0)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [manualOpen])

  const handlePrepareStep = React.useCallback(
    (step: TourStep) => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        onSetMobileSidebar(step.area === 'sidebar')
      }
    },
    [onSetMobileSidebar],
  )

  const handleClose = React.useCallback(() => {
    setAutoOpen(false)
    onManualClose()
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onSetMobileSidebar(false)
    }
    if (business?.id) {
      setCachedDone(business.id)
      if (!business.tour_completed_at) {
        void completeBusinessTour()
          .then((updated) => {
            if (updated) setBusiness(updated)
          })
          .catch(() => {
            // Cache lokal tetap mencegah tour muncul ulang di browser ini
          })
      }
    }
  }, [business, onManualClose, onSetMobileSidebar, setBusiness])

  return (
    <SpotlightTour
      open={isOpen}
      steps={ADMIN_TOUR_STEPS}
      stepIndex={stepIndex}
      onStepChange={setStepIndex}
      onClose={handleClose}
      onPrepareStep={handlePrepareStep}
    />
  )
}
