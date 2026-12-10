import { NextResponse } from 'next/server'

import type { ApiEnvelope, Business, BusinessBootstrapPayload } from '@/lib/types/api'

export const BUSINESS_ACCESS_TOKEN_COOKIE = 'business_access_token'
export const BUSINESS_REFRESH_TOKEN_COOKIE = 'business_refresh_token'
export const BUSINESS_ID_COOKIE = 'business_id'

export const ACCESS_COOKIE_MAX_AGE = 60 * 60 * 24 // 24 jam
export const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7 // 7 hari
export const IMPERSONATE_COOKIE_MAX_AGE = 60 * 30 // 30 menit

export function getBackendBaseUrl(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'http://localhost:8080'
  return raw.replace(/\/+$/, '')
}

function baseCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

export function setBusinessSessionCookies(
  res: NextResponse,
  opts: {
    accessToken: string
    refreshToken?: string | null
    businessId: string
    accessMaxAge?: number
    refreshMaxAge?: number
  },
): void {
  const accessAge = opts.accessMaxAge ?? ACCESS_COOKIE_MAX_AGE
  const refreshAge = opts.refreshMaxAge ?? REFRESH_COOKIE_MAX_AGE

  res.cookies.set(BUSINESS_ACCESS_TOKEN_COOKIE, opts.accessToken, baseCookieOptions(accessAge))
  if (opts.refreshToken) {
    res.cookies.set(BUSINESS_REFRESH_TOKEN_COOKIE, opts.refreshToken, baseCookieOptions(refreshAge))
  }
  res.cookies.set(BUSINESS_ID_COOKIE, opts.businessId, baseCookieOptions(refreshAge))
}

export function setBusinessAccessCookie(
  res: NextResponse,
  accessToken: string,
  maxAge = ACCESS_COOKIE_MAX_AGE,
): void {
  res.cookies.set(BUSINESS_ACCESS_TOKEN_COOKIE, accessToken, baseCookieOptions(maxAge))
}

export function clearBusinessSessionCookies(res: NextResponse): void {
  for (const name of [
    BUSINESS_ACCESS_TOKEN_COOKIE,
    BUSINESS_REFRESH_TOKEN_COOKIE,
    BUSINESS_ID_COOKIE,
  ]) {
    res.cookies.set(name, '', {
      ...baseCookieOptions(0),
      maxAge: 0,
    })
  }
}

export async function refreshBusinessAccessToken(refreshToken: string): Promise<string | null> {
  try {
    const resp = await fetch(`${getBackendBaseUrl()}/v1/auth/business/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
    })
    if (!resp.ok) return null
    const body = (await resp.json().catch(() => null)) as { access_token?: string } | null
    return body?.access_token?.trim() || null
  } catch {
    return null
  }
}

export type BootstrapFetchResult =
  | { ok: true; data: BusinessBootstrapPayload }
  | { ok: false; status: number; message: string }

function normalizeBootstrap(raw: BusinessBootstrapPayload): BusinessBootstrapPayload {
  return {
    business: raw.business,
    outlets: Array.isArray(raw.outlets) ? raw.outlets : [],
    onboarding: raw.onboarding ?? {
      completed: false,
      steps: {
        outlet: false,
        staff: false,
        category: false,
        raw_material: false,
        product: false,
      },
    },
  }
}

export async function fetchBackendBootstrap(
  accessToken: string,
  fallbackBusiness?: Business | null,
): Promise<BootstrapFetchResult> {
  const resp = await fetch(`${getBackendBaseUrl()}/v1/business/bootstrap`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  const json = (await resp.json().catch(() => null)) as
    | ApiEnvelope<BusinessBootstrapPayload>
    | { message?: string }
    | null

  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      message: json?.message || 'Gagal memuat data sesi bisnis',
    }
  }

  const data = (json as ApiEnvelope<BusinessBootstrapPayload> | null)?.data
  if (!data?.business) {
    if (fallbackBusiness) {
      return {
        ok: true,
        data: normalizeBootstrap({
          business: fallbackBusiness,
          outlets: [],
          onboarding: {
            completed: false,
            steps: {
              outlet: false,
              staff: false,
              category: false,
              raw_material: false,
              product: false,
            },
          },
        }),
      }
    }
    return {
      ok: false,
      status: 502,
      message: 'Respons bootstrap bisnis tidak valid',
    }
  }

  return { ok: true, data: normalizeBootstrap(data) }
}

/**
 * Menyelesaikan sesi autentikasi (login / register / OAuth / impersonate):
 * fetch bootstrap di server lalu memasang cookie `business_*` (HttpOnly).
 */
export async function buildAuthenticatedBootstrapResponse(opts: {
  accessToken: string
  refreshToken?: string | null
  business: Business
  status?: number
  accessMaxAge?: number
  refreshMaxAge?: number
}): Promise<NextResponse> {
  const boot = await fetchBackendBootstrap(opts.accessToken, opts.business)
  if (!boot.ok) {
    return NextResponse.json({ message: boot.message }, { status: boot.status })
  }

  const res = NextResponse.json(boot.data, { status: opts.status ?? 200 })
  setBusinessSessionCookies(res, {
    accessToken: opts.accessToken,
    refreshToken: opts.refreshToken,
    businessId: boot.data.business.id,
    accessMaxAge: opts.accessMaxAge,
    refreshMaxAge: opts.refreshMaxAge,
  })
  return res
}
