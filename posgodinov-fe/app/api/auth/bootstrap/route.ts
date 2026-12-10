import { NextResponse, type NextRequest } from 'next/server'

import {
  BUSINESS_ACCESS_TOKEN_COOKIE,
  BUSINESS_ID_COOKIE,
  BUSINESS_REFRESH_TOKEN_COOKIE,
  clearBusinessSessionCookies,
  fetchBackendBootstrap,
  refreshBusinessAccessToken,
  setBusinessAccessCookie,
  setBusinessSessionCookies,
} from '@/app/api/_lib/bff-auth'

export async function GET(req: NextRequest) {
  try {
    let accessToken = req.cookies.get(BUSINESS_ACCESS_TOKEN_COOKIE)?.value?.trim() || ''
    const refreshToken = req.cookies.get(BUSINESS_REFRESH_TOKEN_COOKIE)?.value?.trim() || ''
    const existingBusinessId = req.cookies.get(BUSINESS_ID_COOKIE)?.value?.trim() || ''

    if (!accessToken && !refreshToken) {
      const res = NextResponse.json({ message: 'Sesi tidak ditemukan' }, { status: 401 })
      clearBusinessSessionCookies(res)
      return res
    }

    let refreshedToken: string | null = null
    if (!accessToken && refreshToken) {
      refreshedToken = await refreshBusinessAccessToken(refreshToken)
      if (!refreshedToken) {
        const res = NextResponse.json({ message: 'Sesi telah berakhir' }, { status: 401 })
        clearBusinessSessionCookies(res)
        return res
      }
      accessToken = refreshedToken
    }

    let result = await fetchBackendBootstrap(accessToken)

    if (!result.ok && result.status === 401 && refreshToken && !refreshedToken) {
      refreshedToken = await refreshBusinessAccessToken(refreshToken)
      if (refreshedToken) {
        accessToken = refreshedToken
        result = await fetchBackendBootstrap(accessToken)
      }
    }

    if (!result.ok) {
      const res = NextResponse.json({ message: result.message }, { status: result.status })
      if (result.status === 401 || (result.status === 403 && result.message.toUpperCase().includes('SUSPENDED'))) {
        clearBusinessSessionCookies(res)
      }
      return res
    }

    const res = NextResponse.json(result.data, { status: 200 })
    if (refreshedToken) {
      setBusinessAccessCookie(res, refreshedToken)
    }
    if (!existingBusinessId || existingBusinessId !== result.data.business.id) {
      setBusinessSessionCookies(res, {
        accessToken,
        refreshToken: refreshToken || null,
        businessId: result.data.business.id,
      })
    }
    return res
  } catch {
    return NextResponse.json(
      { message: 'Tidak dapat memuat sesi bisnis dari server' },
      { status: 502 },
    )
  }
}
