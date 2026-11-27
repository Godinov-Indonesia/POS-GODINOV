'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

import { exchangeGoogleOAuthCode } from '@/lib/api/endpoints/auth'
import { listOutlets } from '@/lib/api/endpoints/outlets'
import { scheduleProactiveRefresh } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'
import { clearPopupDeferFlags } from '@/features/admin/tour/tour-gate'
import { queryKeys } from '@/lib/query/keys'
import { queryClient } from '@/lib/query/query-client'
import type { AuthResponse } from '@/lib/types/api'

/**
 * Quarantine handler OAuth Google (`/oauth/callback` — page kosong pemroses sesi).
 *
 * Alur utama (FE-first):
 * 1. Google redirect ke `/oauth/callback?code=...&state=...`
 * 2. Page ini verifikasi `state` lalu mengirim `{ code, redirect_uri }` ke BE (`POST /oauth/google/exchange`)
 * 3. BE membalas `{ business, access_token, refresh_token }`
 * 4. Page menyimpan sesi lalu mengarahkan ke `/admin` (atau `/admin/outlets/new`).
 *
 * Tetap mendukung fallback `#access_token=...` jika redirect langsung berasal dari BE.
 */
export function OAuthCallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let active = true

    const completeLogin = async (payload: AuthResponse) => {
      clearPopupDeferFlags()
      queryClient.clear()
      useSessionStore.getState().setSession(payload)
      const expiry = useSessionStore.getState().accessTokenExpiry
      if (expiry !== null) scheduleProactiveRefresh(expiry)

      try {
        const outlets = await queryClient.fetchQuery({
          queryKey: queryKeys.outlets(),
          queryFn: listOutlets,
        })
        if (!active) return
        if (outlets.length === 0) {
          router.replace('/admin')
        } else if (outlets.length === 1) {
          useSessionStore.getState().setActiveOutlet(outlets[0].id)
          router.replace('/admin')
        } else {
          router.replace('/admin')
        }
      } catch {
        if (!active) return
        router.replace('/admin')
      }
    }

    const processCallback = async () => {
      await Promise.resolve()
      if (!active) return

      const oauthError = searchParams.get('error')
      if (oauthError) {
        setError(`Login Google dibatalkan (${oauthError}).`)
        return
      }

      // 1. Alur FE exchange: Google mengembalikan `?code=...&state=...` langsung ke page ini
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
          const payload = await exchangeGoogleOAuthCode({ code, redirect_uri: redirectUri })
          if (!active) return
          await completeLogin(payload)
        } catch (err) {
          if (!active) return
          setError(err instanceof Error ? err.message : 'Gagal menukar kode OAuth Google.')
        }
        return
      }

      // 2. Fallback: token dikirim BE melalui hash fragment (`#access_token=...`) atau query string
      const hashRaw = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : ''
      const hashParams = new URLSearchParams(hashRaw)

      const accessToken = hashParams.get('access_token') || searchParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token')
      const businessRaw = hashParams.get('business') || searchParams.get('business')

      if (!accessToken || !refreshToken || !businessRaw) {
        setError('Parameter OAuth tidak lengkap.')
        return
      }

      let business: AuthResponse['business']
      try {
        business = JSON.parse(businessRaw)
      } catch {
        try {
          business = JSON.parse(decodeURIComponent(businessRaw))
        } catch {
          setError('Data bisnis tidak valid.')
          return
        }
      }

      await completeLogin({
        business,
        access_token: accessToken,
        refresh_token: refreshToken,
      })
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
