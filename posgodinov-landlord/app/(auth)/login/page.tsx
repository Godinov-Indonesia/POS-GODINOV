"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { toast } from "sonner";
import { Mail, Lock, Eye, EyeOff, ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Banner } from "@/components/ui/feedback";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("from") || "/dashboard";
  const sessionExpired =
    searchParams.get("expired") === "1" ||
    searchParams.get("reason") === "expired";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg("Email dan password wajib diisi");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const resp = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await resp.json();

      if (!resp.ok || !data.success) {
        throw new Error(data.message || "Email atau password salah");
      }

      toast.success("Login berhasil! Mengalihkan...");
      router.push(fromUrl);
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat login";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-[2px] bg-brand-cobalt" aria-hidden="true" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand-cobalt">
          Superadmin Access
        </span>
      </div>

      <h1 className="mt-5 text-4xl font-bold leading-[1.02] tracking-[-0.045em] text-fg sm:text-[42px]">
        Portal
        <br />
        Superadmin
      </h1>
      <p className="mt-3 max-w-[360px] text-sm leading-relaxed text-fg-muted">
        Kelola tenant, paket langganan, campaign, dan backup sistem.
      </p>

      {sessionExpired && (
        <div className="mt-5">
          <Banner tone="warning">
            <div className="font-semibold">Sesi Anda telah berakhir</div>
            <div className="mt-0.5 text-[11px]">
              Silakan masuk kembali untuk melanjutkan ke console.
            </div>
          </Banner>
        </div>
      )}

      {errorMsg && (
        <div className="mt-5">
          <Banner tone="danger">
            <span>{errorMsg}</span>
          </Banner>
        </div>
      )}

      <div className="mt-7 space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-fg">
            Email Admin
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-fg-subtle">
              <Mail className="size-4" />
            </div>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@godinov.com"
              autoComplete="email"
              required
              className="h-12 rounded-xl border-[#CBD5E1] pl-11 pr-4 text-sm focus:border-brand-cobalt focus:ring-4 focus:ring-brand-cobalt/10"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-fg">
            Kata Sandi
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-fg-subtle">
              <Lock className="size-4" />
            </div>
            <Input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
              className="h-12 rounded-xl border-[#CBD5E1] pl-11 pr-12 text-sm focus:border-brand-cobalt focus:ring-4 focus:ring-brand-cobalt/10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute inset-y-0 right-3.5 flex cursor-pointer items-center text-fg-subtle transition-colors hover:text-fg"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        block
        disabled={loading}
        className="mt-5 h-12 text-sm"
      >
        <span>{loading ? "Memverifikasi..." : "Masuk ke Landlord"}</span>
        {!loading && <ArrowRight className="size-4" />}
      </Button>

      <div className="mt-4 flex items-center gap-2 text-[11.5px] leading-relaxed text-fg-muted">
        <ShieldCheck className="size-3.5 shrink-0 text-[#059669]" />
        <span>Akses diaudit otomatis oleh sistem.</span>
      </div>
    </form>
  );
}

function PlatformSummaryCard() {
  return (
    <div className="w-full max-w-[470px] rounded-2xl bg-white/95 p-5 shadow-2xl ring-1 ring-white/50 backdrop-blur-md">
      <div className="flex items-center justify-between gap-4">
        <span className="text-[11.5px] font-semibold text-[#64748B]">
          Ringkasan Platform
        </span>
        <span className="tnum inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 font-mono text-[10px] font-bold text-[#047857]">
          <span className="size-1.5 rounded-full bg-[#059669]" aria-hidden="true" />
          99.98% Uptime
        </span>
      </div>

      <div className="mt-2.5 flex items-end gap-2">
        <span className="tnum font-mono text-[34px] font-bold leading-none tracking-[-0.04em] text-[#0F172A]">
          128
        </span>
        <span className="pb-0.5 text-[13px] font-semibold text-[#475569]">
          Tenant Aktif
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.04em] text-[#475569]">
          <span className="size-1.5 rounded-full bg-[#059669]" aria-hidden="true" />
          Automated Drive Backup
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.04em] text-[#475569]">
          <span className="size-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
          Real-time Audit Log
        </span>
      </div>
    </div>
  );
}

function ShowcasePanel() {
  return (
    <aside className="hidden bg-white p-5 lg:sticky lg:top-0 lg:block lg:h-dvh">
      <div className="relative h-full overflow-hidden rounded-3xl bg-[#0F172A] shadow-xl">
        <Image
          src="/images/admin-ilustrasion.jpg"
          alt="Ilustrasi pengelolaan ekosistem tenant Godinov ERP"
          fill
          priority
          sizes="(min-width: 1440px) 840px, (min-width: 1024px) 50vw, 100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/95 via-[#0F172A]/55 to-transparent" />

        <div className="relative flex h-full flex-col justify-end px-8 pb-8 xl:px-12 xl:pb-12">
          <div className="max-w-[660px]">
            <div className="flex items-center gap-2.5">
              <span className="size-2 rounded-[2px] bg-white" aria-hidden="true" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/80">
                Godinov ERP
              </span>
            </div>
            <h2 className="mt-5 text-[32px] font-bold leading-[1.07] tracking-[-0.045em] text-white drop-shadow-[0_2px_18px_rgba(15,23,42,0.35)] xl:text-[42px]">
              Kendali penuh seluruh ekosistem tenant dalam satu pusat.
            </h2>
          </div>

          <div className="mt-7">
            <PlatformSummaryCard />
          </div>
        </div>
      </div>
    </aside>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh grid-cols-1 overflow-hidden bg-white text-fg lg:grid-cols-[500px_1fr] xl:grid-cols-[560px_1fr]">
      <section className="flex min-h-dvh flex-col px-5 py-8 sm:px-10 lg:px-12 lg:py-10 xl:px-14">
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col">
          <header className="flex shrink-0 items-center">
            <Logo priority className="h-9 sm:h-10" />
          </header>

          <div className="flex flex-1 items-center py-8">
            <Suspense
              fallback={
                <div className="h-80 w-full animate-pulse rounded-xl bg-bg-muted" />
              }
            >
              <LoginForm />
            </Suspense>
          </div>

          <footer className="shrink-0 border-t border-border pt-4">
            <span className="text-[10.5px] text-fg-subtle">
              &copy; {new Date().getFullYear()} Godinov ERP
            </span>
          </footer>
        </div>
      </section>

      <ShowcasePanel />
    </main>
  );
}
