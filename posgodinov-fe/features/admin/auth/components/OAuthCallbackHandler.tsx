'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

import { clearPopupDeferFlags } from '@/features/admin/tour/tour-gate'
import { exchangeGoogleOAuthCode } from '@/lib/api/endpoints/auth'
import { applyBootstrapSession } from '@/lib/auth/session-manager'
import type { Business } from '@/lib/types/api'

/**
 * Quarantine handler OAuth Google (`/oauth/callback`).
 *
 * 1. Google redirect ke `/oauth/callback?code=...&state=...`
 * 2. Page ini verifikasi `state` lalu memanggil `POST /api/auth/oauth/google`
 * 3. BFF menukar kode ke BE, memasang cookie `business_*` (HttpOnly), dan membalas bootstrap
 * 4. Page menerapkan bootstrap (auto-pilih outlet) lalu mengarahkan ke `/admin`.
 */
export function OAuthCallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let active = true

    const processCallback = async () => {
      await Promise.resolve()
      if (!active) return

      const oauthError = searchParams.get('error')
      if (oauthError) {
        setError(`Login Google dibatalkan (${oauthError}).`)
        return
      }

      const code = searchParams.get('code')
      if (code) {
        const returnedState = searchParams.get('state') || ''
        const savedState =
          typeof window !== 'undefined' ? sessionStorage.getItem('godinov_oauth_state') : null
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('godinov_oauth_state')
        }
        if (savedState && returnedState !== savedState) {
          setError('State keamanan OAuth tidak cocok. Silakan coba login ulang.')
          return
        }

        try {
          const redirectUri = `${window.location.origin}/oauth/callback`
          const bootstrap = await exchangeGoogleOAuthCode({ code, redirect_uri: redirectUri })
          if (!active) return
          clearPopupDeferFlags()
          applyBootstrapSession(bootstrap, { resetCache: true })
          router.replace('/admin')
        } catch (err) {
          if (!active) return
          setError(err instanceof Error ? err.message : 'Gagal menukar kode OAuth Google.')
        }
        return
      }

      // Fallback: token dikirim langsung melalui hash fragment / query string
      const hashRaw = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : ''
      const hashParams = new URLSearchParams(hashRaw)

      const accessToken = hashParams.get('access_token') || searchParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token')
      const businessRaw = hashParams.get('business') || searchParams.get('business')

      if (!accessToken || !refreshToken || !businessRaw) {
        setError('Parameter OAuth tidak lengkap.')
        return
      }

      let business: Business
      try {
        business = JSON.parse(businessRaw) as Business
      } catch {
        try {
          business = JSON.parse(decodeURIComponent(businessRaw)) as Business
        } catch {
          setError('Data bisnis tidak valid.')
          return
        }
      }

      try {
        const bootstrap = await exchangeGoogleOAuthCode({
          access_token: accessToken,
          refresh_token: refreshToken,
          business,
        })
        if (!active) return
        applyBootstrapSession(bootstrap, { resetCache: true })
        router.replace('/admin')
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Gagal memproses sesi OAuth Google.')
      }
    }

    void processCallback()
    return () => {
      active = false
    }
  }, [router, searchParams])

  if (error) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg p-4">
        <div className="w-full max-w-sm space-y-4 text-center">
          <p className="text-pos-base font-semibold text-fg">Login Google Gagal</p>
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
