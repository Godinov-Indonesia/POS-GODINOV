import type { CreatePublicMenuOrderRequest, MenuOrder, PublicMenuResolveResponse } from '@/lib/types'

declare global {
  interface Window {
    __MENU_ENV__?: {
      apiUrl?: string
    }
  }
}

function resolveApiBase(): string {
  const runtimeUrl = typeof window !== 'undefined' ? window.__MENU_ENV__?.apiUrl : undefined
  const raw = (runtimeUrl || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/v1').replace(
    /\/+$/,
    '',
  )
  if (raw.endsWith('/api/v1')) {
    return `${raw.slice(0, -'/api/v1'.length)}/v1`
  }
  return raw.endsWith('/v1') ? raw : `${raw}/v1`
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${resolveApiBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    cache: 'no-store',
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(json?.message || `Permintaan gagal (${res.status})`)
  }
  return (json?.data ?? json) as T
}

export function resolvePublicMenu(params: {
  tenant: string
  outlet: string
  table: string
  sig: string
}): Promise<PublicMenuResolveResponse> {
  const q = new URLSearchParams({
    tenant: params.tenant,
    outlet: params.outlet,
    table: params.table,
    sig: params.sig,
  })
  return apiFetch<PublicMenuResolveResponse>(`/public/menu/resolve?${q.toString()}`)
}

export function checkoutPublicOrder(body: CreatePublicMenuOrderRequest): Promise<MenuOrder> {
  return apiFetch<MenuOrder>('/public/menu/checkout', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function getPublicOrderStatus(tenant: string, orderId: string): Promise<MenuOrder> {
  const q = new URLSearchParams({ tenant })
  return apiFetch<MenuOrder>(`/public/menu/orders/${encodeURIComponent(orderId)}?${q.toString()}`)
}

export function simulateMockPayment(tenant: string, orderId: string): Promise<MenuOrder> {
  const q = new URLSearchParams({ tenant })
  return apiFetch<MenuOrder>(
    `/public/menu/orders/${encodeURIComponent(orderId)}/simulate-pay?${q.toString()}`,
    { method: 'POST' },
  )
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}
