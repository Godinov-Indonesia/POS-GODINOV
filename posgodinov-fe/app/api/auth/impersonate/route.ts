import { NextResponse, type NextRequest } from 'next/server'

import {
  buildAuthenticatedBootstrapResponse,
  getBackendBaseUrl,
  IMPERSONATE_COOKIE_MAX_AGE,
} from '@/app/api/_lib/bff-auth'
import type { ApiEnvelope, Business } from '@/lib/types/api'

type ImpersonateBody = {
  access_token?: string
  refresh_token?: string
  business?: Business | null
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ImpersonateBody
    const accessToken = body.access_token?.trim()
    const refreshToken = body.refresh_token?.trim() || null

    if (!accessToken) {
      return NextResponse.json({ message: 'Token impersonasi tidak ditemukan' }, { status: 400 })
    }

    // Validasi token langsung ke BE (`/v1/auth/business/me`) agar token palsu selalu ditolak.
    const meResp = await fetch(`${getBackendBaseUrl()}/v1/auth/business/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    })

    const meJson = (await meResp.json().catch(() => null)) as
      | (ApiEnvelope<Business> & { message?: string })
      | Business
      | null

    if (!meResp.ok) {
      return NextResponse.json(
        {
          message:
            (meJson && 'message' in meJson && meJson.message) ||
            'Token impersonasi tidak valid atau sudah kedaluwarsa',
        },
        { status: meResp.status },
      )
    }

    const business =
      (meJson && 'data' in meJson ? meJson.data : (meJson as Business | null)) ?? body.business
    if (!business?.id) {
      return NextResponse.json({ message: 'Data bisnis impersonasi tidak valid' }, { status: 502 })
    }

    return await buildAuthenticatedBootstrapResponse({
      accessToken,
      refreshToken,
      business,
      accessMaxAge: IMPERSONATE_COOKIE_MAX_AGE,
      refreshMaxAge: IMPERSONATE_COOKIE_MAX_AGE,
    })
  } catch {
    return NextResponse.json(
      { message: 'Tidak dapat memverifikasi sesi impersonasi' },
      { status: 502 },
    )
  }
}
