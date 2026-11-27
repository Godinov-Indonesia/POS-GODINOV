'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

import { scheduleProactiveRefresh } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'
import { listOutlets } from '@/lib/api/endpoints/outlets'
import { queryClient } from '@/lib/query/query-client'
import { queryKeys } from '@/lib/query/keys'
import type { AuthResponse } from '@/lib/types/api'

/**
 * Quarantine handler OAuth Google.
 *
 * BE mengarahkan ke /oauth/callback?access_token=...&refresh_token=...&business=JSON
 * setelah pertukaran token Google berhasil. Komponen ini:
 * 1. Membaca params dari URL
 * 2. Menyimpan sesi ke session store
 * 3. Menentukan outlet dan mengarahkan ke dashboard
 *
 * Halaman ini sengaja blank — tidak ada UI — karena operasinya berlangsung sangat cepat.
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

      // BE mengirim token via hash fragment (#access_token=...); fallback ke query string (?) jika ada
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
        // URLSearchParams.get() sudah melakukan percent-decode 1 kali
        business = JSON.parse(businessRaw)
      } catch {
        try {
          business = JSON.parse(decodeURIComponent(businessRaw))
        } catch {
          setError('Data bisnis tidak valid.')
          return
        }
      }

      const payload: AuthResponse = {
        business,
        access_token: accessToken,
        refresh_token: refreshToken,
      }

      // Simpan sesi
      useSessionStore.getState().setSession(payload)
      const expiry = useSessionStore.getState().accessTokenExpiry
      if (expiry !== null) scheduleProactiveRefresh(expiry)

      // Tentukan tujuan navigasi berdasarkan jumlah outlet
      try {
        const outlets = await queryClient.fetchQuery({
          queryKey: queryKeys.outlets(),
          queryFn: listOutlets,
        })
        if (!active) return
        if (outlets.length === 0) {
          router.replace('/admin/outlets/new')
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

  // Blank quarantine — tidak ada UI, hanya proses token
  return null
}
