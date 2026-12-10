import { NextResponse } from 'next/server'

import { clearBusinessSessionCookies } from '@/app/api/_lib/bff-auth'

export async function POST() {
  const res = NextResponse.json({ success: true }, { status: 200 })
  clearBusinessSessionCookies(res)
  return res
}
