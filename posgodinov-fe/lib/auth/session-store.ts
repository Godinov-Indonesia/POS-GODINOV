/**
 * Session store (UI metadata saja — tanpa token).
 *
 * Token autentikasi (`business_access_token`, `business_refresh_token`, `business_id`)
 * hidup sepenuhnya di cookie `HttpOnly` yang dikelola oleh BFF Next.js.
 * Store ini hanya menyimpan profil bisnis, status onboarding, dan preferensi
 * `activeOutletId` perangkat di `localStorage`.
 */

import { create } from 'zustand'

import { readActiveOutletId, writeActiveOutletId } from '@/lib/auth/token-storage'
import type {
  Business,
  BusinessBootstrapPayload,
  BusinessOnboardingStatus,
  Outlet,
  OutletId,
} from '@/lib/types/api'

export type SessionStatus = 'bootstrapping' | 'authenticated' | 'unauthenticated' | 'expired'

export type ClearReason = 'logout' | 'expired' | 'suspended' | 'refresh-failed'

export type SessionState = {
  business: Business | null
  onboarding: BusinessOnboardingStatus | null
  /** Outlet yang sedang dipilih pada outlet switcher Admin. */
  activeOutletId: OutletId | null
  status: SessionStatus
}

export type SessionActions = {
  setBootstrap(payload: BusinessBootstrapPayload): void
  setBusiness(business: Business): void
  setOnboarding(onboarding: BusinessOnboardingStatus): void
  setStatus(status: SessionStatus): void
  setActiveOutlet(outletId: OutletId | null): void
  clear(reason: ClearReason): void
}

function resolveDefaultOutletId(outlets: Outlet[], current: OutletId | null): OutletId | null {
  if (!outlets.length) return null
  const preferred = current || readActiveOutletId()
  if (preferred && outlets.some((o) => o.id === preferred)) {
    return preferred
  }
  return outlets[0]!.id
}

const INITIAL_STATE: SessionState = {
  business: null,
  onboarding: null,
  activeOutletId: null,
  status: 'bootstrapping',
}

export const useSessionStore = create<SessionState & SessionActions>()((set, get) => ({
  ...INITIAL_STATE,

  setBootstrap: (payload) => {
    const resolvedOutlet = resolveDefaultOutletId(payload.outlets, get().activeOutletId)
    writeActiveOutletId(resolvedOutlet)
    set({
      business: payload.business,
      onboarding: payload.onboarding,
      activeOutletId: resolvedOutlet,
      status: 'authenticated',
    })
  },

  setBusiness: (business) => set({ business }),

  setOnboarding: (onboarding) => set({ onboarding }),

  setStatus: (status) => set({ status }),

  setActiveOutlet: (outletId) => {
    writeActiveOutletId(outletId)
    set({ activeOutletId: outletId })
  },

  clear: (reason) =>
    set((s) => ({
      ...INITIAL_STATE,
      activeOutletId: s.activeOutletId,
      status: reason === 'logout' ? 'unauthenticated' : 'expired',
    })),
}))
