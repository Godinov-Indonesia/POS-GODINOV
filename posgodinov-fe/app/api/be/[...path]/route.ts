import { NextResponse, type NextRequest } from 'next/server'

import {
  BUSINESS_ACCESS_TOKEN_COOKIE,
  BUSINESS_ID_COOKIE,
  BUSINESS_REFRESH_TOKEN_COOKIE,
  clearBusinessSessionCookies,
  getBackendBaseUrl,
  refreshBusinessAccessToken,
  setBusinessAccessCookie,
} from '@/app/api/_lib/bff-auth'

const PASS_THROUGH_RESPONSE_HEADERS = [
  'content-type',
  'content-disposition',
  'date',
  'x-idempotency-replayed',
  'cache-control',
] as const

async function forwardToBackend(
  req: NextRequest,
  targetUrl: string,
  accessToken: string,
  businessId: string,
  bodyBuffer: ArrayBuffer | null,
): Promise<Response> {
  const headers = new Headers()
  const contentType = req.headers.get('content-type')
  if (contentType) headers.set('content-type', contentType)

  const accept = req.headers.get('accept')
  if (accept) headers.set('accept', accept)

  const idempotencyKey = req.headers.get('idempotency-key')
  if (idempotencyKey) headers.set('idempotency-key', idempotencyKey)

  headers.set('authorization', `Bearer ${accessToken}`)
  if (businessId) {
    headers.set('x-business-id', businessId)
  }

  return fetch(targetUrl, {
    method: req.method,
    headers,
    body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
    cache: 'no-store',
  })
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path } = await context.params
  if (
    !Array.isArray(path) ||
    path.length === 0 ||
    path[0] !== 'v1' ||
    path.some((seg) => !seg || seg === '.' || seg === '..')
  ) {
    return NextResponse.json({ message: 'Path API tidak valid' }, { status: 400 })
  }

  let accessToken = req.cookies.get(BUSINESS_ACCESS_TOKEN_COOKIE)?.value?.trim() || ''
  const refreshToken = req.cookies.get(BUSINESS_REFRESH_TOKEN_COOKIE)?.value?.trim() || ''
  const businessId =
    req.cookies.get(BUSINESS_ID_COOKIE)?.value?.trim() ||
    req.headers.get('x-business-id')?.trim() ||
    ''

  if (!accessToken && !refreshToken) {
    const res = NextResponse.json(
      { message: 'Sesi tidak tersedia — silakan login ulang' },
      { status: 401 },
    )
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

  const targetUrl = `${getBackendBaseUrl()}/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  const bodyBuffer = hasBody ? await req.arrayBuffer() : null

  try {
    let upstream = await forwardToBackend(req, targetUrl, accessToken, businessId, bodyBuffer)

    if (upstream.status === 401 && refreshToken && !refreshedToken) {
      refreshedToken = await refreshBusinessAccessToken(refreshToken)
      if (refreshedToken) {
        accessToken = refreshedToken
        upstream = await forwardToBackend(req, targetUrl, accessToken, businessId, bodyBuffer)
      }
    }

    const resHeaders = new Headers()
    for (const headerName of PASS_THROUGH_RESPONSE_HEADERS) {
      const val = upstream.headers.get(headerName)
      if (val) resHeaders.set(headerName, val)
    }

    const rawBody = await upstream.arrayBuffer()
    const res = new NextResponse(rawBody.byteLength > 0 ? rawBody : null, {
      status: upstream.status,
      headers: resHeaders,
    })

    if (refreshedToken && upstream.status !== 401) {
      setBusinessAccessCookie(res, refreshedToken)
    }

    if (upstream.status === 401) {
      clearBusinessSessionCookies(res)
    }

    return res
  } catch {
    return NextResponse.json(
      { message: 'Server backend tidak merespons. Coba beberapa saat lagi.' },
      { status: 502 },
    )
  }
}

export const GET = handleProxy
export const POST = handleProxy
export const PUT = handleProxy
export const PATCH = handleProxy
export const DELETE = handleProxy
