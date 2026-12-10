/**
 * Klien Admin — melalui Next.js BFF (`/api/be/*`) dengan cookie `HttpOnly`.
 *
 * Header `Authorization` dan `X-Business-ID` serta pemulihan otomatis `401`
 * (refresh token) seluruhnya dijalankan di server oleh `/api/be/[...path]`.
 * Jika server tetap mengembalikan `401` atau `403 SUSPENDED`, sesi sudah tidak
 * dapat dipulihkan dan klien langsung menjalankan `hardLogout`.
 */

import { PosApiError } from '@/lib/api/errors'
import { request, requestList, type RequestOptions } from '@/lib/api/http'
import { hardLogout } from '@/lib/auth/session-manager'
import { useSessionStore } from '@/lib/auth/session-store'
import type { ApiPaginatedEnvelope } from '@/lib/types/api'

function withOptionalBusinessId(opts: RequestOptions): RequestOptions {
  const businessId = useSessionStore.getState().business?.id
  if (!businessId) return opts
  return {
    ...opts,
    headers: {
      ...opts.headers,
      'X-Business-ID': businessId,
    },
  }
}

async function withSessionGuard<T>(
  opts: RequestOptions,
  run: (o: RequestOptions) => Promise<T>,
): Promise<T> {
  try {
    return await run({ ...opts, auth: 'access' })
  } catch (e) {
    if (
      e instanceof PosApiError &&
      e.statusCode === 403 &&
      e.message.toUpperCase().includes('SUSPENDED')
    ) {
      hardLogout('suspended')
      throw e
    }
    if (e instanceof PosApiError && e.isUnauthorized) {
      hardLogout('expired')
      throw e
    }
    throw e
  }
}

export function adminRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  return withSessionGuard(withOptionalBusinessId(opts), (o) => request<T>(path, o))
}

/**
 * Pembungkus WAJIB untuk endpoint koleksi Admin ([05 §3.1]).
 * Tidak ada endpoint koleksi yang boleh memanggil `adminRequest<T[]>()`.
 */
export function adminRequestList<T>(path: string, opts: RequestOptions = {}): Promise<T[]> {
  return withSessionGuard(withOptionalBusinessId(opts), (o) => requestList<T>(path, o))
}

export type PaginatedResult<T> = {
  items: T[]
  total: number
  limit: number
  offset: number
}

export async function adminRequestPaginated<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<PaginatedResult<T>> {
  const res = await withSessionGuard(withOptionalBusinessId(opts), (o) =>
    request<ApiPaginatedEnvelope<T[] | null>>(path, { ...o, raw: true }),
  )
  return {
    items: res?.data ?? [],
    total: res?.meta?.total ?? 0,
    limit: res?.meta?.limit ?? 20,
    offset: res?.meta?.offset ?? 0,
  }
}

/** Endpoint `/bulk` mengirim ARRAY TELANJANG, bukan objek berpembungkus ([03 §5.2]). */
export function adminBulk<T>(
  path: string,
  items: unknown[],
  opts: RequestOptions = {},
): Promise<T[]> {
  return withSessionGuard(withOptionalBusinessId(opts), (o) =>
    requestList<T>(path, { ...o, method: 'POST', bareArrayBody: items }),
  )
}
