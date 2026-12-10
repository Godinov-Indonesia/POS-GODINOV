'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'

import { Toaster } from '@/components/ui/toaster'
import { registerDateHeaderObserver } from '@/lib/api/http'
import { clearLegacyWebStorageTokens } from '@/lib/auth/token-storage'
import { queryClient } from '@/lib/query/query-client'
import { detectClockSkew } from '@/lib/time'

registerDateHeaderObserver(detectClockSkew)

export function RootProviders({ children }: { children: React.ReactNode }) {
  // Bersihkan sisa token Web Storage dari versi sebelum migrasi BFF HttpOnly cookie.
  React.useEffect(() => {
    clearLegacyWebStorageTokens()
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  )
}
