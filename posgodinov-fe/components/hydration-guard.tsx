'use client'

import * as React from 'react'

const emptySubscribe = () => () => {}
const getClientSnapshot = () => true
const getServerSnapshot = () => false

/**
 * Penjaga hidrasi klien (React 19 `useSyncExternalStore`):
 * mengembalikan `false` saat SSR dan `true` segera setelah terhidrasi di browser.
 */
export function useHasHydrated(): boolean {
  return React.useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot)
}

export function HydrationGuard({
  children,
  fallback,
}: {
  children: React.ReactNode
  fallback: React.ReactNode
}) {
  return useHasHydrated() ? <>{children}</> : <>{fallback}</>
}
