/**
 * Endpoint auth Business — BFF `HttpOnly` cookie (`/api/auth/*`) untuk login,
 * register, OAuth Google, impersonate, dan bootstrap; endpoint publik stateless
 * (`forgot-password`, `reset-password`, `oauth/google` URL) tetap langsung ke BE.
 */

import { adminRequest } from '@/lib/api/admin-client'
import { request } from '@/lib/api/http'
import type {
  Business,
  BusinessBootstrapPayload,
  DeviceBindRequest,
  DeviceBindResponse,
  LoginRequest,
  RegisterRequest,
} from '@/lib/types/api'

/** `POST /api/auth/register` — set cookie `business_*` + kembalikan bootstrap. */
export const registerBusiness = (body: RegisterRequest): Promise<BusinessBootstrapPayload> =>
  request<BusinessBootstrapPayload>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `POST /api/auth/login` — set cookie `business_*` + kembalikan bootstrap. */
export const loginBusiness = (body: LoginRequest): Promise<BusinessBootstrapPayload> =>
  request<BusinessBootstrapPayload>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `POST /api/auth/oauth/google` — tukar `?code=` Google di server, set cookie `business_*` + bootstrap. */
export const exchangeGoogleOAuthCode = (
  body:
    | { code: string; redirect_uri: string }
    | { access_token: string; refresh_token: string; business?: Business },
): Promise<BusinessBootstrapPayload> =>
  request<BusinessBootstrapPayload>('/api/auth/oauth/google', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `POST /api/auth/impersonate` — validasi token impersonasi di server, set cookie `business_*` + bootstrap. */
export const impersonateBusiness = (body: {
  access_token: string
  refresh_token?: string
  business?: Business | null
}): Promise<BusinessBootstrapPayload> =>
  request<BusinessBootstrapPayload>('/api/auth/impersonate', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `GET /api/auth/bootstrap` — muat sesi aktif + daftar outlet + status onboarding dari cookie `business_*`. */
export const getSessionBootstrap = (): Promise<BusinessBootstrapPayload> =>
  request<BusinessBootstrapPayload>('/api/auth/bootstrap', {
    method: 'GET',
    raw: true,
    auth: 'none',
    cache: 'no-store',
  })

/** `POST /v1/auth/device/bind` — pemasangan perangkat POS. */
export const bindDevice = (body: DeviceBindRequest): Promise<DeviceBindResponse> =>
  request<DeviceBindResponse>('/v1/auth/device/bind', {
    method: 'POST',
    body: JSON.stringify(body),
    auth: 'none',
  })

/** `GET /v1/auth/business/oauth/google?format=json` — ambil URL otorisasi Google dengan redirect ke FE. */
export const getGoogleOAuthURL = (redirectUri: string): Promise<{ url: string; state: string }> =>
  request<{ url: string; state: string }>(
    `/v1/auth/business/oauth/google?format=json&redirect_uri=${encodeURIComponent(redirectUri)}`,
    { raw: true, auth: 'none' },
  )

/** `POST /v1/auth/business/forgot-password` — selalu 200, tidak bocorkan info email. */
export const forgotPassword = (body: { email: string }): Promise<{ message: string }> =>
  request<{ message: string }>('/v1/auth/business/forgot-password', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `POST /v1/auth/business/reset-password` — ubah password dengan token reset. */
export const resetPassword = (body: {
  token: string
  new_password: string
  confirmation_password: string
}): Promise<{ message: string }> =>
  request<{ message: string }>('/v1/auth/business/reset-password', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `GET /v1/auth/business/me` — profil bisnis terbaru (termasuk `tour_completed_at`). */
export const getBusinessMe = (): Promise<Business> =>
  adminRequest<Business>('/v1/auth/business/me')

/** `POST /v1/auth/business/tour-complete` — tandai tour onboarding selesai di backend. */
export const completeBusinessTour = (): Promise<Business> =>
  adminRequest<Business>('/v1/auth/business/tour-complete', {
    method: 'POST',
  })

/** `PATCH /v1/business/menu-subdomain` — atur subdomain custom halaman order QR customer. */
export const updateMenuSubdomain = (subdomain: string): Promise<Business> =>
  adminRequest<Business>('/v1/business/menu-subdomain', {
    method: 'PATCH',
    body: JSON.stringify({ subdomain }),
  })
