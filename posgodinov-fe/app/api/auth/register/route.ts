import { NextResponse, type NextRequest } from 'next/server'

import { buildAuthenticatedBootstrapResponse, getBackendBaseUrl } from '@/app/api/_lib/bff-auth'
import type { AuthResponse } from '@/lib/types/api'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const resp = await fetch(`${getBackendBaseUrl()}/v1/auth/business/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    })

    const json = (await resp.json().catch(() => null)) as
      | (AuthResponse & { message?: string; errors?: Record<string, string> })
      | null

    if (!resp.ok) {
      return NextResponse.json(
        { message: json?.message || 'Gagal mendaftar', errors: json?.errors },
        { status: resp.status },
      )
    }

    if (!json?.access_token || !json?.refresh_token || !json?.business?.id) {
      return NextResponse.json(
        { message: 'Respons pendaftaran dari server tidak valid' },
        { status: 502 },
      )
    }

    return await buildAuthenticatedBootstrapResponse({
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      business: json.business,
      status: 201,
    })
  } catch {
    return NextResponse.json(
      { message: 'Tidak dapat terhubung ke server autentikasi' },
      { status: 502 },
    )
  }
}
