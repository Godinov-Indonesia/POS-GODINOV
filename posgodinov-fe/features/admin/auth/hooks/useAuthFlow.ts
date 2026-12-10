'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { clearPopupDeferFlags } from '@/features/admin/tour/tour-gate'
import { loginBusiness, registerBusiness } from '@/lib/api/endpoints/auth'
import { applyBootstrapSession } from '@/lib/auth/session-manager'
import type { BusinessBootstrapPayload, LoginRequest, RegisterRequest } from '@/lib/types/api'

/**
 * Alur pasca-autentikasi berbasis BFF HttpOnly cookie + bootstrap tunggal.
 *
 * Respons `/api/auth/login` dan `/api/auth/register` sudah memuat profil bisnis,
 * daftar outlet, dan status onboarding otoritatif dari BE. Outlet aktif dipilih
 * otomatis (outlet terakhir yang masih valid atau outlet pertama), lalu langsung
 * diarahkan ke `/admin` tanpa layar pemilihan outlet dan tanpa flash onboarding.
 */
export function useAuthFlow() {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)

  const finish = React.useCallback(
    (payload: BusinessBootstrapPayload) => {
      clearPopupDeferFlags()
      applyBootstrapSession(payload, { resetCache: true })
      router.replace('/admin')
    },
    [router],
  )

  const login = React.useCallback(
    async (body: LoginRequest) => {
      setPending(true)
      try {
        const bootstrap = await loginBusiness(body)
        finish(bootstrap)
      } finally {
        setPending(false)
      }
    },
    [finish],
  )

  const register = React.useCallback(
    async (body: RegisterRequest) => {
      setPending(true)
      try {
        const bootstrap = await registerBusiness(body)
        finish(bootstrap)
      } finally {
        setPending(false)
      }
    },
    [finish],
  )

  return { login, register, pending }
}
