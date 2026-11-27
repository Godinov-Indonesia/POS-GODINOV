/**
 * Endpoint auth Business — docs/03 §1.
 *
 * ⚠️ Ketiga endpoint ini memakai **Bentuk B: tanpa amplop** dan tanpa header
 * Authorization. Ini satu-satunya tempat `raw: true` dipakai di seluruh aplikasi.
 */

import { request } from '@/lib/api/http'
import type {
  AuthResponse,
  Business,
  DeviceBindRequest,
  DeviceBindResponse,
  LoginRequest,
  RegisterRequest,
} from '@/lib/types/api'

/** `POST /v1/auth/business/register` — `201`. Rate limit 10 req/menit per IP. */
export const registerBusiness = (body: RegisterRequest): Promise<AuthResponse> =>
  request<AuthResponse>('/v1/auth/business/register', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/** `POST /v1/auth/business/login` — `200`. Tidak ada rate limit di backend. */
export const loginBusiness = (body: LoginRequest): Promise<AuthResponse> =>
  request<AuthResponse>('/v1/auth/business/login', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

/**
 * `POST /v1/auth/device/bind` — `200` (bukan `201`), **beramplop**.
 *
 * Dijalankan satu kali saat pemasangan perangkat. `password` adalah password
 * Business Owner, dikirim teks polos tanpa rate limit — temuan keamanan paling
 * mendesak dari audit ([03 §2.1]).
 */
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

/** `POST /v1/auth/business/oauth/google/exchange` — tukar `?code=` Google dari FE page dengan token sesi. */
export const exchangeGoogleOAuthCode = (body: {
  code: string
  redirect_uri: string
}): Promise<AuthResponse> =>
  request<AuthResponse>('/v1/auth/business/oauth/google/exchange', {
    method: 'POST',
    body: JSON.stringify(body),
    raw: true,
    auth: 'none',
  })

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
  request<Business>('/v1/auth/business/me', { auth: 'access' })

/** `POST /v1/auth/business/tour-complete` — tandai tour onboarding selesai di backend. */
export const completeBusinessTour = (): Promise<Business> =>
  request<Business>('/v1/auth/business/tour-complete', {
    method: 'POST',
    auth: 'access',
  })

/** `PATCH /v1/business/menu-subdomain` — atur subdomain custom halaman order QR customer. */
export const updateMenuSubdomain = (subdomain: string): Promise<Business> =>
  request<Business>('/v1/business/menu-subdomain', {
    method: 'PATCH',
    body: JSON.stringify({ subdomain }),
    auth: 'access',
  })
