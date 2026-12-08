'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Building2, Eye, EyeOff, Hash, Lock, Mail, User } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { useForm } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toastApiError } from '@/components/ui/toaster'
import { useAuthFlow } from '@/features/admin/auth/hooks/useAuthFlow'
import { registerSchema, type RegisterForm as RegisterValues } from '@/lib/validation/auth'

const INPUT_CLASS =
  'h-touch rounded-[10px] pl-11 placeholder:text-fg-muted focus:border-brand-cobalt focus:ring-4 focus:ring-brand-cobalt/10 focus-visible:outline-none'
const LABEL_CLASS = 'text-[13px] font-semibold'

/** D-02 Registrasi — docs/03 §1.1. Rate limit 10 request/menit per IP. */
export function RegisterForm() {
  const { register: submitRegister, pending } = useAuthFlow()
  const [showPassword, setShowPassword] = React.useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })

  const onSubmit = handleSubmit(async (values) => {
    try {
      // Backend tetap menerima `confirmation_password`; form publik tidak
      // menampilkannya lagi agar alur pendaftaran lebih ringkas.
      await submitRegister({ ...values, confirmation_password: values.password })
    } catch (error) {
      toastApiError(error, 'Gagal mendaftarkan bisnis')
    }
  })

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-pos-2xl font-bold leading-[1.05] tracking-[-0.04em] text-fg">
          Daftarkan Bisnis
        </h1>
        <p className="max-w-[380px] text-[15px] leading-[1.55] text-fg-muted">
          Buat akun pemilik untuk mengelola seluruh outlet dan operasional bisnis Anda.
        </p>
      </div>

      <div className="flex gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs text-[#1E3A8A]">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/70">
          <Hash className="size-[15px]" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.06em]">
            Serial bisnis otomatis
          </p>
          <p className="mt-1 leading-[1.5] text-[#1E3A8A]/80">
            Sistem akan membuat serial bisnis unik untuk menghubungkan seluruh outlet dan
            perangkat Anda.
          </p>
        </div>
      </div>

      <Field
        label="Nama bisnis"
        htmlFor="name"
        required
        error={errors.name?.message}
        labelClassName={LABEL_CLASS}
      >
        <div className="relative">
          <Building2
            className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-fg-subtle"
            aria-hidden="true"
          />
          <Input
            id="name"
            autoFocus
            autoComplete="organization"
            aria-required="true"
            placeholder="Kopi Godinov"
            invalid={!!errors.name}
            className={INPUT_CLASS}
            {...register('name')}
          />
        </div>
      </Field>

      <Field
        label="Nama pemilik"
        htmlFor="owner_name"
        required
        error={errors.owner_name?.message}
        labelClassName={LABEL_CLASS}
      >
        <div className="relative">
          <User
            className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-fg-subtle"
            aria-hidden="true"
          />
          <Input
            id="owner_name"
            autoComplete="name"
            aria-required="true"
            placeholder="Ayu Lestari"
            invalid={!!errors.owner_name}
            className={INPUT_CLASS}
            {...register('owner_name')}
          />
        </div>
      </Field>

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
            aria-required="true"
            placeholder="ayu@kopigodinov.id"
            invalid={!!errors.email}
            className={INPUT_CLASS}
            {...register('email')}
          />
        </div>
      </Field>

      <Field
        label="Kata sandi"
        htmlFor="password"
        required
        error={errors.password?.message}
        labelClassName={LABEL_CLASS}
      >
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-fg-subtle"
            aria-hidden="true"
          />
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            aria-required="true"
            placeholder="Minimal 8 karakter"
            invalid={!!errors.password}
            className={`${INPUT_CLASS} pr-12`}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            className="absolute inset-y-0 right-3 flex items-center text-fg-subtle transition-colors hover:text-fg-muted"
          >
            {showPassword ? (
              <EyeOff className="size-[18px]" aria-hidden="true" />
            ) : (
              <Eye className="size-[18px]" aria-hidden="true" />
            )}
          </button>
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
        {pending ? 'Mendaftarkan…' : 'Daftarkan Bisnis'}
        {!pending ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
      </Button>

      <p className="text-center text-pos-sm text-fg-muted">
        Sudah punya akun?{' '}
        <Link
          href="/login"
          className="font-semibold text-brand-cobalt underline-offset-4 hover:underline"
        >
          Masuk
        </Link>
      </p>
    </form>
  )
}
