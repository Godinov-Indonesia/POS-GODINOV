import { NextResponse, type NextRequest } from 'next/server'

function readRuntimeEnv(key: string): string {
  return process.env[key] ?? ''
}

const RESERVED_SUBDOMAINS = new Set(['www', 'api', 'admin', 'app', 'pos', 'menu', 'mail'])

function extractSubdomain(hostHeader: string | null): string {
  if (!hostHeader) return ''
  const host = hostHeader.split(':')[0].trim().toLowerCase()
  if (!host || host === 'localhost' || host === '127.0.0.1') return ''

  const rootDomain = (readRuntimeEnv('NEXT_PUBLIC_MENU_ROOT_DOMAIN') || 'domainpossaya.id').toLowerCase()
  if (host.endsWith(`.${rootDomain}`)) {
    const slug = host.slice(0, -(rootDomain.length + 1))
    if (slug && !slug.includes('.') && !RESERVED_SUBDOMAINS.has(slug)) {
      return slug
    }
  }
  if (host.endsWith('.localhost')) {
    const slug = host.slice(0, -'.localhost'.length)
    if (slug && !slug.includes('.') && !RESERVED_SUBDOMAINS.has(slug)) {
      return slug
    }
  }
  return ''
}

export function proxy(request: NextRequest) {
  const hostSlug = extractSubdomain(request.headers.get('host'))
  const querySlug = request.nextUrl.searchParams.get('tenant')?.trim().toLowerCase() || ''
  const resolvedTenant = hostSlug || querySlug

  const requestHeaders = new Headers(request.headers)
  if (resolvedTenant) {
    requestHeaders.set('x-menu-tenant', resolvedTenant)
  }
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
