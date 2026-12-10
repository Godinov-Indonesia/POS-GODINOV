/**
 * Preferensi lokal browser.
 *
 * Token autentikasi (`business_access_token`, `business_refresh_token`, `business_id`)
 * tidak pernah disimpan di Web Storage — seluruhnya dikelola sebagai cookie `HttpOnly`
 * oleh Next.js BFF (`/api/auth/*` dan `/api/be/*`).
 */

export const LEGACY_SESSION_STORAGE_KEY = 'posgodinov.session'
export const LEGACY_REFRESH_TOKEN_KEY = 'posgodinov.refresh'
export const ACTIVE_OUTLET_KEY = 'posgodinov.active-outlet'

const hasWindow = (): boolean => typeof window !== 'undefined'

export const readActiveOutletId = (): string | null =>
  hasWindow() ? window.localStorage.getItem(ACTIVE_OUTLET_KEY) : null

export function writeActiveOutletId(outletId: string | null): void {
  if (!hasWindow()) return
  if (outletId) window.localStorage.setItem(ACTIVE_OUTLET_KEY, outletId)
  else window.localStorage.removeItem(ACTIVE_OUTLET_KEY)
}

/** Bersihkan sisa token Web Storage dari versi sebelum migrasi BFF HttpOnly cookie. */
export function clearLegacyWebStorageTokens(): void {
  if (!hasWindow()) return
  window.sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY)
  window.localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY)
}

export function clearSessionStorage(): void {
  clearLegacyWebStorageTokens()
  // `activeOutletId` sengaja DIPERTAHANKAN agar perangkat mengingat outlet terakhir.
}
