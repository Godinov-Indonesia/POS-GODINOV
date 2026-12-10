import { NextResponse, type NextRequest } from 'next/server'

const ACCESS_COOKIE = 'business_access_token'
const REFRESH_COOKIE = 'business_refresh_token'
const BUSINESS_ID_COOKIE = 'business_id'

function clearCookies(res: NextResponse): NextResponse {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, BUSINESS_ID_COOKIE]) {
    res.cookies.delete(name)
  }
  return res
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl

  // Biarkan route API, aset Next.js, dan file statis lewat tanpa guard halaman.
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname.includes('.')
  ) {
    return NextResponse.next()
  }

  const hasSessionCookie = Boolean(
    request.cookies.get(ACCESS_COOKIE)?.value || request.cookies.get(REFRESH_COOKIE)?.value,
  )

  const isAuthPage = pathname === '/login' || pathname === '/register'
  if (isAuthPage) {
    const reason = searchParams.get('reason')
    if (reason === 'expired' || reason === 'suspended') {
      return clearCookies(NextResponse.next())
    }
    if (hasSessionCookie) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }
    return NextResponse.next()
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!hasSessionCookie) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
