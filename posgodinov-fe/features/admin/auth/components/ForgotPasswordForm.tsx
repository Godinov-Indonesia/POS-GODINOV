'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Mail, MailCheck } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { forgotPassword } from '@/lib/api/endpoints/auth'

const INPUT_CLASS =
  'h-touch rounded-[10px] pl-11 placeholder:text-fg-muted focus:border-brand-cobalt focus:ring-4 focus:ring-brand-cobalt/10 focus-visible:outline-none'
const LABEL_CLASS = 'text-[13px] font-semibold'

const schema = z.object({
  email: z.string().email('Masukkan alamat email yang valid'),
})

type FormValues = z.infer<typeof schema>

export function ForgotPasswordForm() {
  const [submitted, setSubmitted] = React.useState(false)
  const [pending, setPending] = React.useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async (values) => {
    setPending(true)
    try {
      await forgotPassword(values)
    } catch {
      // Tetap tampilkan pesan sukses untuk mencegah user enumeration
    } finally {
      setPending(false)
      setSubmitted(true)
    }
  })

  if (submitted) {
    return (
      <div className="flex flex-col gap-6" role="status" aria-live="polite">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-subtle text-brand-cobalt">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-pos-2xl font-bold leading-[1.05] tracking-[-0.04em] text-fg">
            Cek Email Anda
          </h1>
          <p className="max-w-[380px] text-[15px] leading-[1.55] text-fg-muted">
            Jika email tersebut terdaftar, kami telah mengirim tautan reset password. Periksa
            inbox dan folder spam Anda.
          </p>
        </div>
        <p className="text-[13px] text-fg-muted">
          <Link
            href="/login"
            className="font-semibold text-brand-cobalt underline underline-offset-4"
          >
            Kembali ke login
          </Link>
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-pos-2xl font-bold leading-[1.05] tracking-[-0.04em] text-fg">
          Lupa Kata Sandi
        </h1>
        <p className="max-w-[380px] text-[15px] leading-[1.55] text-fg-muted">
          Masukkan email yang terdaftar. Kami akan mengirimkan tautan reset password.
        </p>
      </div>

      <Field
        label="Email"
        htmlFor="email"
        required
        error={errors.email?.message}
        labelClassName={LABEL_CLASS}
      >
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-fg-subtle"
            aria-hidden="true"
          />
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            aria-required="true"
            placeholder="owner@kopigodinov.id"
            invalid={!!errors.email}
            className={INPUT_CLASS}
            {...register('email')}
          />
        </div>
      </Field>

      <Button
        type="submit"
        variant="primary"
        size="md"
        block
        disabled={pending}
        className="h-12 rounded-[10px] bg-brand-cobalt text-fg-inverse shadow-none hover:brightness-95"
      >
        {pending ? 'Mengirim…' : 'Kirim Tautan Reset'}
        {!pending ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
      </Button>

      <p className="text-center text-[13px] text-fg-muted">
        <Link
          href="/login"
          className="font-semibold text-brand-cobalt underline underline-offset-4"
        >
          Kembali ke login
        </Link>
      </p>
    </form>
  )
}
