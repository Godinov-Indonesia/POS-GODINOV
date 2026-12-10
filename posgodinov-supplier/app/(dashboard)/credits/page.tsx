"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { ApiResponse, SupplierCreditsSummary } from "@/lib/types";

const PRESETS = [100, 500, 1000, 5000];

export default function SupplierCreditsPage() {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("500");

  const { data, isLoading } = useQuery({
    queryKey: ["supplier-credits"],
    queryFn: () => apiClient<ApiResponse<SupplierCreditsSummary>>("/api/supplier/credits"),
  });

  const topupMutation = useMutation({
    mutationFn: (qty: number) =>
      apiClient("/api/supplier/credits/topup-mock", {
        method: "POST",
        body: JSON.stringify({ amount: qty, note: "Mock Top-Up via Portal Supplier" }),
      }),
    onSuccess: () => {
      toast.success("Mock Top-Up Ad Credits berhasil!");
      queryClient.invalidateQueries({ queryKey: ["supplier-credits"] });
      queryClient.invalidateQueries({ queryKey: ["supplier-profile"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const summary = data?.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg">Saldo & Riwayat Ad Credits</h1>
        <p className="text-xs text-fg-muted mt-1">
          Tarif aktif: 1 credit / impresi · 5 credits / klik (anti-spam dedup 60 menit per bisnis).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface-inverse text-white p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Coins className="size-4 text-amber-400" />
            <span>Saldo Ad Credits Aktif</span>
          </div>
          <div className="font-mono text-4xl font-bold">
            {(summary?.balance ?? 0).toLocaleString("id-ID")}
          </div>
          <div className="text-[11px] text-slate-400">
            Iklan otomatis berhenti tayang jika saldo habis dan aktif kembali setelah top-up.
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl bg-surface border border-border p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-fg">Mock Top-Up Ad Credits (MVP)</h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Simulasi penambahan saldo Ad Credits instan untuk pengujian campaign iklan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAmount(String(p))}
                className={`rounded-xl px-3.5 py-2 text-xs font-mono font-bold border cursor-pointer ${
                  amount === String(p)
                    ? "bg-brand-cobalt text-white border-brand-cobalt"
                    : "bg-bg text-fg border-border hover:bg-bg-muted"
                }`}
              >
                +{p.toLocaleString("id-ID")}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              max="1000000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="flex-1 h-10 rounded-xl border border-border bg-bg px-3 text-sm font-mono"
            />
            <button
              type="button"
              disabled={!Number(amount) || topupMutation.isPending}
              onClick={() => topupMutation.mutate(Number(amount))}
              className="h-10 px-5 rounded-xl bg-brand-cobalt hover:bg-brand-cobalt-hover text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <PlusCircle className="size-4" />
              {topupMutation.isPending ? "Memproses..." : "Top-Up Sekarang"}
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-surface border border-border overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-border text-sm font-bold text-fg">
          Mutasi Ledger Credits
        </div>
        {isLoading ? (
          <div className="p-6 text-center text-xs text-fg-muted">Memuat mutasi...</div>
        ) : (summary?.transactions ?? []).length === 0 ? (
          <div className="p-8 text-center text-xs text-fg-muted">Belum ada transaksi credits.</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-bg text-[11px] font-semibold text-fg-muted uppercase">
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Tipe</th>
                <th className="py-3 px-4">Perubahan</th>
                <th className="py-3 px-4">Saldo Akhir</th>
                <th className="py-3 px-4">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(summary?.transactions ?? []).map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-4 text-fg-muted">
                    {new Date(tx.created_at).toLocaleString("id-ID")}
                  </td>
                  <td className="py-3 px-4 font-semibold text-fg">{tx.tx_type}</td>
                  <td
                    className={`py-3 px-4 font-mono font-bold ${
                      tx.amount >= 0 ? "text-emerald-600" : "text-danger"
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                  </td>
                  <td className="py-3 px-4 font-mono">{tx.balance_after.toLocaleString("id-ID")}</td>
                  <td className="py-3 px-4 text-fg-muted">{tx.note || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
