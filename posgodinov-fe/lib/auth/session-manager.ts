/**
 * Session Manager (BFF HttpOnly Cookie).
 *
 * Seluruh refresh token dan injeksi `Authorization` / `X-Business-ID` berjalan
 * di server melalui Next.js Route Handlers (`/api/auth/*` dan `/api/be/*`).
 * Modul ini hanya bertanggung jawab atas:
 * 1. Menerapkan payload bootstrap ke Zustand + React Query cache secara atomik.
 * 2. Hard logout (hapus cookie via `/api/auth/logout` + sinkronisasi lintas tab).
 */

import { useSessionStore, type ClearReason } from '@/lib/auth/session-store'
import { clearSessionStorage } from '@/lib/auth/token-storage'
import { queryKeys } from '@/lib/query/keys'
import { queryClient } from '@/lib/query/query-client'
import type { BusinessBootstrapPayload } from '@/lib/types/api'

type AuthMessage = { type: 'logout'; reason: ClearReason }

const authChannel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('posgodinov.auth') : null

let logoutInFlight = false

export function applyBootstrapSession(
  payload: BusinessBootstrapPayload,
  opts?: { resetCache?: boolean },
): void {
  clearSessionStorage()
  if (opts?.resetCache) {
    queryClient.clear()
  }
  useSessionStore.getState().setBootstrap(payload)
  queryClient.setQueryData(queryKeys.bootstrap(), payload)
  queryClient.setQueryData(queryKeys.outlets(), payload.outlets)
}

export function hardLogout(reason: ClearReason): void {
  if (logoutInFlight) return
  logoutInFlight = true

  clearSessionStorage()
  queryClient.clear()
  useSessionStore.getState().clear(reason)
  authChannel?.postMessage({ type: 'logout', reason } satisfies AuthMessage)

  if (typeof window !== 'undefined') {
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
    }).finally(() => {
      const target =
        reason === 'suspended'
          ? '/login?reason=suspended'
          : reason === 'expired' || reason === 'refresh-failed'
            ? '/login?reason=expired'
            : '/login'
      window.location.replace(target)
    })
  } else {
    logoutInFlight = false
  }
}

authChannel?.addEventListener('message', (ev: MessageEvent<AuthMessage>) => {
  if (ev.data?.type === 'logout') {
    clearSessionStorage()
    queryClient.clear()
    useSessionStore.getState().clear(ev.data.reason)
    if (typeof window !== 'undefined') {
      const target =
        ev.data.reason === 'suspended'
          ? '/login?reason=suspended'
          : ev.data.reason === 'expired' || ev.data.reason === 'refresh-failed'
            ? '/login?reason=expired'
            : '/login'
      window.location.replace(target)
    }
  }
})
