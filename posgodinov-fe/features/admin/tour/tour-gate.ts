'use client'

const SPOTLIGHT_COUNT_PREFIX = 'godinov.admin.spotlight-count.'
const POPUP_DEFER_PREFIX = 'godinov.admin.popup-defer.'

export const REQUIRED_SPOTLIGHT_TRIGGERS = 4

export function getSpotlightCount(businessId: string): number {
  if (typeof window === 'undefined') return 0
  const raw = window.localStorage.getItem(`${SPOTLIGHT_COUNT_PREFIX}${businessId}`)
  const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function hasStoredSpotlightCount(businessId: string): boolean {
  if (typeof window === 'undefined') return false
  return window.localStorage.getItem(`${SPOTLIGHT_COUNT_PREFIX}${businessId}`) !== null
}

/**
 * Inisialisasi gate popup iklan pada sesi login saat ini:
 * - Pengguna lama yang sudah menuntaskan tour sebelum fitur ini (`tourCompletedAt != null`)
 *   langsung dianggap sudah melewati ambang 4x spotlight.
 * - Jika hitungan masih < 4 saat login, tandai `popup-defer` pada `sessionStorage`
 *   agar popup iklan tetap ditahan sepanjang sesi login ini walau kuota 4x tercapai
 *   di tengah sesi, dan baru muncul di login berikutnya.
 */
export function ensurePopupGateInitialized(
  businessId: string,
  tourCompletedAt?: string | null,
): number {
  if (typeof window === 'undefined') return 0
  if (!hasStoredSpotlightCount(businessId)) {
    const initial = tourCompletedAt ? REQUIRED_SPOTLIGHT_TRIGGERS : 0
    window.localStorage.setItem(`${SPOTLIGHT_COUNT_PREFIX}${businessId}`, String(initial))
  }
  const count = getSpotlightCount(businessId)
  if (count < REQUIRED_SPOTLIGHT_TRIGGERS) {
    window.sessionStorage.setItem(`${POPUP_DEFER_PREFIX}${businessId}`, '1')
  }
  return count
}

/** Naikkan counter setiap kali spotlight tour (shell / halaman / tab) dipicu. */
export function recordSpotlightTrigger(
  businessId: string,
  tourCompletedAt?: string | null,
): number {
  if (typeof window === 'undefined') return 0
  const current = ensurePopupGateInitialized(businessId, tourCompletedAt)
  const next = current + 1
  window.localStorage.setItem(`${SPOTLIGHT_COUNT_PREFIX}${businessId}`, String(next))
  return next
}

/** Popup iklan hanya boleh muncul setelah >= 4x spotlight DAN tidak di sesi login onboarding. */
export function canShowCampaignPopup(
  businessId?: string | null,
  tourCompletedAt?: string | null,
): boolean {
  if (typeof window === 'undefined' || !businessId) return false
  const count = ensurePopupGateInitialized(businessId, tourCompletedAt)
  if (count < REQUIRED_SPOTLIGHT_TRIGGERS) return false
  return window.sessionStorage.getItem(`${POPUP_DEFER_PREFIX}${businessId}`) !== '1'
}

export function clearPopupDeferFlags(): void {
  if (typeof window === 'undefined') return
  const keysToRemove: string[] = []
  for (let i = 0; i < window.sessionStorage.length; i += 1) {
    const k = window.sessionStorage.key(i)
    if (k?.startsWith(POPUP_DEFER_PREFIX)) keysToRemove.push(k)
  }
  for (const k of keysToRemove) window.sessionStorage.removeItem(k)
}
