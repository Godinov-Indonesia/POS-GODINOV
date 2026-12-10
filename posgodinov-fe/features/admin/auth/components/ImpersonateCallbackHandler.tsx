'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

import { clearPopupDeferFlags } from '@/features/admin/tour/tour-gate'
import { impersonateBusiness } from '@/lib/api/endpoints/auth'
import { applyBootstrapSession } from '@/lib/auth/session-manager'
import type { Business } from '@/lib/types/api'

/**
 * Quarantine handler untuk Impersonasi Merchant dari Landlord Portal.
 *
 * 1. Membaca token impersonasi dari query params
 * 2. Mengirim ke `POST /api/auth/impersonate` (BFF memvalidasi token ke BE,
 *    memasang cookie `business_*` HttpOnly berumur 30 menit, dan membalas bootstrap)
 * 3. Menerapkan bootstrap lalu mengarahkan ke `/admin`.
 */
export function ImpersonateCallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const token = searchParams.get('token') || searchParams.get('access_token')
    const refreshToken = searchParams.get('refresh_token') || undefined
    const businessRaw = searchParams.get('business')

    let isMounted = true

    const loginAndRedirect = async () => {
      await Promise.resolve()
      if (!isMounted) return
      if (!token) {
        setError('Token impersonasi tidak ditemukan.')
        return
      }

      let business: Business | null = null
      if (businessRaw) {
        try {
          business = JSON.parse(decodeURIComponent(businessRaw)) as Business
        } catch {
          try {
            business = JSON.parse(businessRaw) as Business
          } catch {
            business = null
          }
        }
      }

      try {
        const bootstrap = await impersonateBusiness({
          access_token: token,
          refresh_token: refreshToken,
          business,
        })
        if (!isMounted) return
        clearPopupDeferFlags()
        applyBootstrapSession(bootstrap, { resetCache: true })
        router.replace('/admin')
      } catch (err) {
        if (!isMounted) return
        setError(
          err instanceof Error
            ? err.message
            : 'Sesi impersonasi gagal diverifikasi. Silakan coba lagi dari Portal Landlord.',
        )
      }
    }

    void loginAndRedirect()

    return () => {
      isMounted = false
    }
  }, [router, searchParams])

  if (error) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg p-4">
        <div className="w-full max-w-sm space-y-4 text-center">
          <p className="text-pos-base font-semibold text-fg">Impersonasi Gagal</p>
          <p className="text-pos-sm text-fg-muted">{error}</p>
          <a href="/login" className="text-pos-sm font-medium text-accent underline">
            Kembali ke halaman login
          </a>
        </div>
      </main>
    )
  }

  return null
}
