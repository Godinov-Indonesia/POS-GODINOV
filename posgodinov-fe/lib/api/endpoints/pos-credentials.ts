import { adminRequest } from '@/lib/api/admin-client'

export type PosCredentialScope = 'TENANT' | 'GLOBAL'

export type PosCredentialItem = {
  id: string
  code: string
  label: string
  notes?: string | null
  scope: PosCredentialScope
  usage_count: number
  max_usage?: number | null
  expires_at?: string | null
}

export type BusinessPosCredentialsResponse = {
  credentials: PosCredentialItem[]
  primary_code: string | null
}

export async function getBusinessPosCredentials(): Promise<BusinessPosCredentialsResponse> {
  const res = await adminRequest<{
    credentials?: PosCredentialItem[] | null
    primary_code?: string | null
  }>('/v1/business/pos-credentials')

  return {
    credentials: res?.credentials ?? [],
    primary_code: res?.primary_code || null,
  }
}
