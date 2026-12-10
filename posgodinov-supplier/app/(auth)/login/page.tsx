"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck, LogIn } from "lucide-react";
import { toast } from "sonner";

export default function SupplierLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message || "Email atau password salah");
        return;
      }
      toast.success("Login berhasil");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-7 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-brand-cobalt text-white flex items-center justify-center">
            <Truck className="size-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fg">Godinov Supplier Portal</h1>
            <p className="text-xs text-fg-muted">Masuk untuk kelola katalog, PO, dan promosi</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-fg block mb-1.5">Email Perusahaan</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="supplier@perusahaan.id"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm text-fg focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm text-fg focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="size-4" />
            {loading ? "Memproses..." : "Masuk Portal Supplier"}
          </button>
        </form>

        <p className="text-center text-xs text-fg-muted">
          Belum jadi mitra supplier?{" "}
          <Link href="/register" className="font-semibold text-brand-cobalt hover:underline">
            Daftar Supplier Baru
          </Link>
        </p>
      </div>
    </div>
  );
}
