'use client'

import { Globe, Check } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { toastApiError } from '@/components/ui/toaster'
import {
  useBusinessProfile,
  useUpdateMenuSubdomain,
} from '@/features/admin/outlets/hooks/useOutletTables'
import { useSessionStore } from '@/lib/auth/session-store'

const MENU_ROOT_DOMAIN = process.env.NEXT_PUBLIC_MENU_ROOT_DOMAIN || 'domainpossaya.id'

export function MenuSubdomainBanner({ outletId }: { outletId?: string }) {
  const storeBiz = useSessionStore((s) => s.business)
  const { data: freshBiz } = useBusinessProfile()
  const activeSubdomain = freshBiz?.menu_subdomain ?? storeBiz?.menu_subdomain ?? ''

  const [draft, setDraft] = React.useState<string | null>(null)
  const inputValue = draft ?? activeSubdomain

  const updateMut = useUpdateMenuSubdomain(outletId)

  const normalized = inputValue.trim().toLowerCase()
  const isDirty = normalized !== (activeSubdomain ?? '')

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!normalized) return
    updateMut.mutate(normalized, {
      onSuccess: () => {
        setDraft(null)
        toast.success(`Subdomain menu aktif: ${normalized}.${MENU_ROOT_DOMAIN}`)
      },
      onError: (err) => toastApiError(err, 'Gagal menyimpan subdomain menu'),
    })
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="size-4 text-accent" aria-hidden="true" />
            <CardTitle className="text-base">Domain Custom Menu QR Customer</CardTitle>
          </div>
          {activeSubdomain ? (
            <Badge tone="success">
              https://{activeSubdomain}.{MENU_ROOT_DOMAIN}
            </Badge>
          ) : (
            <Badge tone="warning">Belum diatur</Badge>
          )}
        </div>
        <CardDescription>
          Tentukan nama subdomain khusus bisnis Anda untuk halaman scan QR meja di{' '}
          <span className="font-mono text-fg">{'{namabusiness}.' + MENU_ROOT_DOMAIN}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2">
          <div className="flex flex-1 min-w-[240px] items-center rounded-md border border-border-strong bg-surface focus-within:ring-2 focus-within:ring-accent">
            <Input
              value={inputValue}
              onChange={(e) => setDraft(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              placeholder="contoh: kopiniku"
              className="border-0 focus-visible:ring-0 font-mono"
              aria-label="Subdomain Menu Bisnis"
              maxLength={63}
            />
            <span className="shrink-0 pr-3 font-mono text-pos-xs text-fg-muted">
              .{MENU_ROOT_DOMAIN}
            </span>
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={updateMut.isPending || !normalized || !isDirty}
          >
            <Check className="size-4" aria-hidden="true" />
            {updateMut.isPending ? 'Menyimpan...' : 'Simpan Domain'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
