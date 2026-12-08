"use client";

import { useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Reveal } from "@/components/common/Reveal";
import { PricingCard } from "@/components/sections/pricing/PricingCard";
import type { PricingPlan } from "@/lib/content";
import { cn } from "@/lib/utils";

type BillingCycle = "monthly" | "yearly";

export function PricingSection({
  plans,
  heading,
  subheading,
  yearlyDiscountNote,
}: {
  plans: PricingPlan[];
  heading: string;
  subheading: string;
  yearlyDiscountNote?: string;
}) {
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [showComparison, setShowComparison] = useState(false);
  const isYearly = billing === "yearly";

  const toggleSavingsLabel =
    yearlyDiscountNote?.trim() ||
    plans.find((p) => p.highlighted && p.yearlySavingsLabel)
      ?.yearlySavingsLabel ||
    plans.find((p) => p.yearlySavingsLabel)?.yearlySavingsLabel ||
    "";

  const comparisonFeatures = plans[0]?.features ?? [];

  return (
    <section
      id="harga"
      aria-labelledby="pricing-heading"
      className="scroll-mt-24 bg-white px-5 pb-20 pt-4 sm:px-8 sm:pb-24 lg:px-[72px] lg:pb-28"
    >
      <Reveal className="mx-auto max-w-[1440px]">
        <Eyebrow>Harga</Eyebrow>
        <h2
          id="pricing-heading"
          className="mt-4 max-w-[820px] text-[32px] font-medium leading-[1.15] tracking-[-0.03em] text-[#0F172A] sm:text-[38px] lg:text-[40px]"
        >
          {heading}
        </h2>
        <p className="mt-2 max-w-[560px] text-[15px] leading-[1.55] text-[#64748B] sm:text-[17px]">
          {subheading}
        </p>

        <div className="mt-7 flex justify-center">
          <div
            role="group"
            aria-label="Pilih siklus penagihan"
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F7F9FB] p-1"
          >
            <button
              type="button"
              aria-pressed={!isYearly}
              onClick={() => setBilling("monthly")}
              className={cn(
                "flex h-10 items-center justify-center rounded-full px-4 text-[13px] font-medium transition-colors duration-200 sm:px-5 sm:text-[14px]",
                !isYearly
                  ? "bg-white text-[#0F172A] shadow-[0_1px_2px_rgb(15_23_42/0.08)]"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              Bulanan
            </button>
            <button
              type="button"
              aria-pressed={isYearly}
              onClick={() => setBilling("yearly")}
              className={cn(
                "flex h-10 items-center justify-center rounded-full px-3 text-[13px] font-medium transition-colors duration-200 sm:px-4 sm:text-[14px]",
                isYearly
                  ? "bg-white text-[#0F172A] shadow-[0_1px_2px_rgb(15_23_42/0.08)]"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <span>Tahunan</span>
              {toggleSavingsLabel && (
                <span
                  className={cn(
                    "tnum ml-2 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-bold transition-colors duration-200",
                    isYearly
                      ? "bg-[#ECFDF5] text-[#059669]"
                      : "bg-[#E2E8F0] text-[#475569]"
                  )}
                >
                  {toggleSavingsLabel}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="mx-auto mt-9 grid max-w-6xl grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <PricingCard key={plan.id} plan={plan} isYearly={isYearly} />
          ))}
        </div>

        {comparisonFeatures.length > 0 && (
          <div className="mx-auto mt-8 max-w-6xl">
            <div className="flex justify-center">
              <button
                type="button"
                aria-expanded={showComparison}
                aria-controls="lp-pricing-comparison"
                onClick={() => setShowComparison((prev) => !prev)}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[#CBD5E1] bg-white px-5 text-[13px] font-medium text-[#0F172A] transition-colors hover:border-[#94A3B8] hover:bg-[#F7F9FB] sm:text-[14px]"
              >
                <span>
                  {showComparison
                    ? "Tutup perbandingan fitur"
                    : "Lihat perbandingan lengkap semua fitur"}
                </span>
                <ChevronDown
                  size={16}
                  className={cn(
                    "transition-transform duration-200",
                    showComparison && "rotate-180"
                  )}
                />
              </button>
            </div>

            {showComparison && (
              <div
                id="lp-pricing-comparison"
                className="mt-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs"
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB]">
                        <th className="px-4 py-3.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#475569] sm:px-6">
                          Fitur Platform
                        </th>
                        {plans.map((plan) => (
                          <th
                            key={plan.id}
                            className={cn(
                              "px-4 py-3.5 text-center text-[13px] font-semibold sm:px-6 sm:text-[14px]",
                              plan.highlighted
                                ? "text-[#004AC6]"
                                : "text-[#0F172A]"
                            )}
                          >
                            {plan.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {comparisonFeatures.map((baseFeat, idx) => (
                        <tr
                          key={baseFeat.key || baseFeat.name}
                          className="transition-colors hover:bg-[#F7F9FB]/60"
                        >
                          <td className="px-4 py-3 text-[13px] font-medium text-[#0F172A] sm:px-6 sm:text-[14px]">
                            {baseFeat.name}
                          </td>
                          {plans.map((plan) => {
                            const cell =
                              plan.features.find(
                                (f) =>
                                  (baseFeat.key && f.key === baseFeat.key) ||
                                  f.name === baseFeat.name
                              ) ?? plan.features[idx];

                            return (
                              <td
                                key={`${plan.id}-${baseFeat.key || baseFeat.name}`}
                                className="px-4 py-3 text-center text-[13px] sm:px-6"
                              >
                                {cell?.valueLabel ? (
                                  <span className="tnum inline-block rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-mono text-[12px] font-semibold text-[#0F172A]">
                                    {cell.valueLabel}
                                  </span>
                                ) : cell?.included ? (
                                  <Check
                                    size={16}
                                    aria-label="Tersedia"
                                    className={cn(
                                      "mx-auto",
                                      plan.highlighted
                                        ? "text-[#004AC6]"
                                        : "text-[#007B71]"
                                    )}
                                  />
                                ) : (
                                  <X
                                    size={16}
                                    aria-label="Tidak tersedia"
                                    className="mx-auto text-[#CBD5E1]"
                                  />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-[12px] text-[#64748B] sm:text-[13px]">
          Semua harga belum termasuk PPN. Pilih bulanan atau tahunan, batalkan
          kapan saja tanpa penalti.
        </p>
      </Reveal>
    </section>
  );
}
