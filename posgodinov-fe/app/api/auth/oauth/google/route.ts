import { NextResponse, type NextRequest } from 'next/server'

import { buildAuthenticatedBootstrapResponse, getBackendBaseUrl } from '@/app/api/_lib/bff-auth'
import type { AuthResponse, Business } from '@/lib/types/api'

type OAuthRequestBody =
  | { code: string; redirect_uri: string }
  | { access_token: string; refresh_token: string; business?: Business }

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as OAuthRequestBody

    if ('code' in body && body.code) {
      const resp = await fetch(`${getBackendBaseUrl()}/v1/auth/business/oauth/google/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: body.code, redirect_uri: body.redirect_uri }),
        cache: 'no-store',
      })

      const json = (await resp.json().catch(() => null)) as
        | (AuthResponse & { message?: string; errors?: Record<string, string> })
        | null

      if (!resp.ok) {
        return NextResponse.json(
          { message: json?.message || 'Gagal menukar kode OAuth Google', errors: json?.errors },
          { status: resp.status },
        )
      }

      if (!json?.access_token || !json?.refresh_token || !json?.business?.id) {
        return NextResponse.json(
          { message: 'Respons OAuth Google dari server tidak valid' },
          { status: 502 },
        )
      }

      return await buildAuthenticatedBootstrapResponse({
        accessToken: json.access_token,
        refreshToken: json.refresh_token,
        business: json.business,
      })
    }

    // Fallback: jika token datang langsung dari redirect BE
    if ('access_token' in body && body.access_token && body.refresh_token && body.business?.id) {
      return await buildAuthenticatedBootstrapResponse({
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        business: body.business,
      })
    }

    return NextResponse.json({ message: 'Parameter OAuth Google tidak lengkap' }, { status: 400 })
  } catch {
    return NextResponse.json(
      { message: 'Tidak dapat terhubung ke server autentikasi' },
      { status: 502 },
    )
  }
}
