import { ArrowLeft, Mail, MapPin, MessageCircle } from 'lucide-react'
import Link from 'next/link'
import type * as React from 'react'

import { Logo } from '@/components/brand/Logo'
import { cn } from '@/lib/utils/cn'

export interface LegalSection {
  id: string
  title: string
  content: React.ReactNode
}

interface LegalDocumentShellProps {
  active: 'privacy' | 'terms'
  title: string
  subtitle: string
  effectiveDate: string
  sections: LegalSection[]
}

const CONTACT = {
  email: 'hello@godinov.id',
  whatsapp: '+62 896-7393-5314',
  whatsappUrl:
    'https://wa.me/6289673935314?text=Halo%20Godinov,%20saya%20ingin%20bertanya%20mengenai%20kebijakan%20Godinov%20POS',
  location: 'Tangerang, Banten, Indonesia',
  companyUrl: 'https://godinov.id',
} as const

export function LegalDocumentShell({
  active,
  title,
  subtitle,
  effectiveDate,
  sections,
}: LegalDocumentShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/login" aria-label="Godinov POS — Masuk" className="shrink-0">
            <Logo priority className="h-8" />
          </Link>

          <nav aria-label="Dokumen Legal" className="flex items-center gap-1 rounded-lg bg-bg-muted p-1">
            <Link
              href="/privacy-policy"
              className={cn(
                'rounded-md px-3 py-1.5 text-pos-xs font-medium transition-colors sm:text-pos-sm',
                active === 'privacy'
                  ? 'bg-surface text-fg shadow-card'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              Kebijakan Privasi
            </Link>
            <Link
              href="/terms-of-service"
              className={cn(
                'rounded-md px-3 py-1.5 text-pos-xs font-medium transition-colors sm:text-pos-sm',
                active === 'terms'
                  ? 'bg-surface text-fg shadow-card'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              Ketentuan Layanan
            </Link>
          </nav>

          <Link
            href="/login"
            className="hidden items-center gap-1.5 text-pos-sm font-medium text-accent transition-colors hover:text-accent-hover sm:inline-flex"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Masuk</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <article className="rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-10">
          <div className="border-b border-border pb-6">
            <p className="font-mono text-pos-xs uppercase tracking-wider text-fg-subtle">
              Dokumen Legal · Godinov POS
            </p>
            <h1 className="mt-2 text-pos-xl font-bold tracking-tight text-fg">{title}</h1>
            <p className="mt-2 max-w-2xl text-pos-sm leading-relaxed text-fg-muted">{subtitle}</p>
            <p className="mt-4 text-pos-xs text-fg-subtle">
              Berlaku efektif &amp; terakhir diperbarui: <strong className="font-medium text-fg">{effectiveDate}</strong>
            </p>
          </div>

          <nav
            aria-label="Daftar Isi"
            className="mt-6 rounded-xl border border-border bg-bg p-4 sm:p-5"
          >
            <p className="text-pos-xs font-semibold uppercase tracking-wider text-fg-subtle">
              Daftar Isi
            </p>
            <ol className="mt-2.5 grid gap-1.5 text-pos-sm sm:grid-cols-2">
              {sections.map((section, idx) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-fg-muted transition-colors hover:text-accent hover:underline underline-offset-2"
                  >
                    {idx + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-8 space-y-8">
            {sections.map((section, idx) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="text-pos-md font-semibold tracking-tight text-fg">
                  {idx + 1}. {section.title}
                </h2>
                <div className="mt-2.5 space-y-3 text-pos-sm leading-relaxed text-fg-muted [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                  {section.content}
                </div>
              </section>
            ))}
          </div>

          <aside className="mt-10 rounded-xl border border-border bg-bg p-5">
            <h2 className="text-pos-sm font-semibold text-fg">Kontak Resmi Godinov POS</h2>
            <p className="mt-1 text-pos-xs leading-relaxed text-fg-muted">
              Pertanyaan terkait data pribadi, pencabutan akses, atau ketentuan penggunaan dapat dikirimkan ke:
            </p>
            <div className="mt-3 flex flex-col gap-2 text-pos-xs text-fg-muted sm:flex-row sm:flex-wrap sm:gap-x-6">
              <a
                href={`mailto:${CONTACT.email}`}
                className="inline-flex items-center gap-1.5 text-accent hover:text-accent-hover hover:underline"
              >
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{CONTACT.email}</span>
              </a>
              <a
                href={CONTACT.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-accent hover:text-accent-hover hover:underline"
              >
                <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{CONTACT.whatsapp}</span>
              </a>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0 text-fg-subtle" aria-hidden="true" />
                <span>{CONTACT.location}</span>
              </span>
            </div>
          </aside>
        </article>
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-3 px-4 text-pos-xs text-fg-subtle sm:flex-row sm:px-6">
          <p>© 2026 Godinov Indonesia. Seluruh hak cipta dilindungi.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy-policy" className="hover:text-fg">
              Kebijakan Privasi
            </Link>
            <Link href="/terms-of-service" className="hover:text-fg">
              Ketentuan Layanan
            </Link>
            <a
              href={CONTACT.companyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-fg"
            >
              godinov.id
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
