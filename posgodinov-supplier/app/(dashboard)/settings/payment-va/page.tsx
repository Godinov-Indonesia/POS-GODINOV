"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Landmark, Copy, Save, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { ApiResponse, Supplier } from "@/lib/types";

const BANKS = ["BCA", "BRI", "MANDIRI", "BNI", "PERMATA", "CIMB"];

export default function SupplierPaymentVASettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["supplier-profile"],
    queryFn: () => apiClient<ApiResponse<Supplier>>("/api/supplier/profile"),
  });

  const [form, setForm] = useState({
    company_name: "",
    pic_name: "",
    phone: "",
    city: "",
    address: "",
    description: "",
    static_va_bank: "BCA",
    static_va_number: "",
    static_va_account_name: "",
    payment_instructions: "",
  });

  useEffect(() => {
    const s = data?.data;
    if (!s) return;
    setForm({
      company_name: s.company_name || "",
      pic_name: s.pic_name || "",
      phone: s.phone || "",
      city: s.city || "",
      address: s.address || "",
      description: s.description || "",
      static_va_bank: s.static_va_bank || "BCA",
      static_va_number: s.static_va_number || "",
      static_va_account_name: s.static_va_account_name || "",
      payment_instructions: s.payment_instructions || "",
    });
  }, [data?.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiClient<ApiResponse<Supplier>>("/api/supplier/profile", {
        method: "PUT",
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      toast.success("Profil dan Static Mock VA berhasil disimpan");
      queryClient.invalidateQueries({ queryKey: ["supplier-profile"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const copyVA = async () => {
    if (!form.static_va_number) return;
    await navigator.clipboard.writeText(form.static_va_number);
    toast.success("Nomor VA disalin");
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-surface border border-border p-8 text-xs text-fg-muted">
        Memuat pengaturan...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Static Mock Virtual Account & Profil</h1>
        <p className="text-xs text-fg-muted mt-1">
          Atur nomor Static Mock VA dan instruksi pembayaran yang akan tampil di modal pembayaran Owner saat membuat Purchase Order.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="lg:col-span-3 rounded-2xl bg-surface border border-border p-5 space-y-5 text-xs"
        >
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-fg">Informasi Static Mock VA</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-fg block mb-1">Bank VA</label>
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
              <div>
                <label className="font-semibold text-fg block mb-1">Nomor Static VA</label>
                <input
                  required
                  value={form.static_va_number}
                  onChange={(e) => setForm({ ...form, static_va_number: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-fg block mb-1">Nama Penerima VA</label>
                <input
                  required
                  value={form.static_va_account_name}
                  onChange={(e) => setForm({ ...form, static_va_account_name: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-fg block mb-1">Instruksi Pembayaran</label>
                <textarea
                  rows={3}
                  value={form.payment_instructions}
                  onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })}
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-border space-y-3">
            <h2 className="text-sm font-bold text-fg">Profil Perusahaan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="font-semibold text-fg block mb-1">Nama Perusahaan</label>
                <input
                  required
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Nama PIC</label>
                <input
                  required
                  value={form.pic_name}
                  onChange={(e) => setForm({ ...form, pic_name: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Telepon / WA</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Kota</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
              <div>
                <label className="font-semibold text-fg block mb-1">Alamat</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full h-10 rounded-xl border border-border bg-bg px-3 text-sm focus:outline-none focus:border-brand-cobalt"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="h-10 px-5 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="size-4" />
            {updateMutation.isPending ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </form>

        {/* Live Preview Owner Checkout VA Card */}
        <div className="lg:col-span-2 space-y-3">
          <div className="rounded-2xl bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Landmark className="size-4 text-brand-cobalt" />
              <h2 className="text-sm font-bold text-fg">Preview Tampilan Owner (Checkout PO)</h2>
            </div>
            <div className="rounded-xl bg-surface-inverse text-white p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Virtual Account {form.static_va_bank}</span>
                <span className="rounded-full bg-blue-500/20 text-blue-200 px-2 py-0.5">
                  Mock Static VA
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-bold tracking-wider">
                  {form.static_va_number || "8808XXXXXXXXXX"}
                </span>
                <button
                  type="button"
                  onClick={copyVA}
                  className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="size-3.5" /> Salin
                </button>
              </div>
              <div className="text-xs text-slate-300">
                Penerima: <strong className="text-white">{form.static_va_account_name || "-"}</strong>
              </div>
            </div>

            <div className="rounded-xl bg-bg p-3.5 text-xs text-fg-muted space-y-1.5">
              <div className="font-semibold text-fg">Instruksi Pembayaran:</div>
              <p className="leading-relaxed">
                {form.payment_instructions || "Belum ada instruksi pembayaran."}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Snapshot VA otomatis disimpan di setiap PO agar histori pembayaran konsisten.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
