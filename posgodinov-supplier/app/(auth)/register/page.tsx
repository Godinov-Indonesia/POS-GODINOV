"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck, UserPlus } from "lucide-react";
import { toast } from "sonner";

const BANKS = ["BCA", "BRI", "MANDIRI", "BNI", "PERMATA", "CIMB"];

export default function SupplierRegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    company_name: "",
    pic_name: "",
    email: "",
    password: "",
    phone: "",
    city: "",
    address: "",
    static_va_bank: "BCA",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message || "Registrasi gagal");
        return;
      }
      toast.success("Registrasi berhasil! Akun menunggu verifikasi Landlord.");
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
      <div className="w-full max-w-lg rounded-2xl bg-surface border border-border p-7 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-brand-cobalt text-white flex items-center justify-center">
            <Truck className="size-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fg">Daftar Mitra Supplier</h1>
            <p className="text-xs text-fg-muted">
              Nomor Static Mock VA otomatis dibuat saat pendaftaran.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-fg block mb-1">Nama Perusahaan / Toko</label>
            <input
              required
              value={form.company_name}
              onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              placeholder="PT Bahan Baku Nusantara"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">Nama PIC</label>
            <input
              required
              value={form.pic_name}
              onChange={(e) => setForm({ ...form, pic_name: e.target.value })}
              placeholder="Budi Santoso"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">No. Telepon / WA</label>
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="081234567890"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="sales@supplier.id"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">Password (min. 8)</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">Kota</label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Bandung"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-fg block mb-1">Bank Static Mock VA</label>
            <select
              value={form.static_va_bank}
              onChange={(e) => setForm({ ...form, static_va_bank: e.target.value })}
              className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
            >
              {BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-fg block mb-1">Alamat Gudang / Kantor</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Jl. Industri No. 12"
              className="w-full h-10 rounded-xl border border-border bg-bg px-3.5 text-sm focus:outline-none focus:border-brand-cobalt"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="sm:col-span-2 mt-2 h-10 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <UserPlus className="size-4" />
            {loading ? "Mendaftar..." : "Daftar Sebagai Supplier"}
          </button>
        </form>

        <p className="text-center text-xs text-fg-muted">
          Sudah punya akun?{" "}
          <Link href="/login" className="font-semibold text-brand-cobalt hover:underline">
            Masuk di sini
          </Link>
        </p>
      </div>
    </div>
  );
}
