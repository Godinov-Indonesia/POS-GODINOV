"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Reveal } from "@/components/common/Reveal";
import type { PricingPlan } from "@/lib/content";
import { cn } from "@/lib/utils";

const rupiah = new Intl.NumberFormat("id-ID");
const YEARLY_DISCOUNT = 0.2;

type BillingCycle = "monthly" | "yearly";

function displayPrice(plan: PricingPlan, isYearly: boolean) {
  if (plan.customPrice || plan.monthlyPrice === null) return null;
  if (!isYearly) return plan.monthlyPrice;
  return Math.round(plan.monthlyPrice * (1 - YEARLY_DISCOUNT));
}

function formatPrice(plan: PricingPlan, isYearly: boolean) {
  const price = displayPrice(plan, isYearly);
  return price === null ? "Custom" : `Rp\u00A0${rupiah.format(price)}`;
}

function priceNote(plan: PricingPlan, isYearly: boolean) {
  if (plan.customPrice || plan.monthlyPrice === null) {
    return "Sesuai kebutuhan jaringan";
  }
  if (plan.monthlyPrice === 0) return "Gratis selamanya";
  if (isYearly) {
    const perMonth = displayPrice(plan, true) ?? 0;
    return `Ditagih Rp ${rupiah.format(perMonth * 12)} / tahun`;
  }
  return "per outlet / bulan";
}

export function PricingSection({
  plans,
  heading,
  subheading,
}: {
  plans: PricingPlan[];
  heading: string;
  subheading: string;
}) {
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const isYearly = billing === "yearly";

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
            className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F7F9FB] p-1"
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
              Tahunan
              <span
                className={cn(
                  "ml-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold transition-colors duration-200",
                  isYearly
                    ? "bg-[#ECFDF5] text-[#059669]"
                    : "bg-[#E2E8F0] text-[#475569]"
                )}
              >
                Hemat 20%
              </span>
            </button>
          </div>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isPopular = Boolean(plan.highlighted);
            const isExternal = plan.ctaHref.startsWith("http");
            const isCustom = Boolean(plan.customPrice) || plan.monthlyPrice === null;
            const monthlyPrice = plan.monthlyPrice;
            const showCompare = isYearly && monthlyPrice !== null && monthlyPrice > 0;

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative flex h-full flex-col rounded-2xl bg-white p-6 transition-colors duration-200 sm:p-7",
                  isPopular ? "border-2 border-[#0F172A]" : "border border-[#E2E8F0]"
                )}
              >
                {isPopular && (
                  <span className="absolute -top-3 left-6 rounded-full bg-[#0F172A] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-white sm:left-7">
                    Paling Populer
                  </span>
                )}

                <p className="text-[18px] font-semibold tracking-[-0.01em] text-[#0F172A]">{plan.name}</p>
                <p className="mt-0.5 text-[13px] leading-[1.45] text-[#64748B] sm:text-[14px]">
                  {plan.description}
                </p>

                <p className="tnum mt-5 whitespace-nowrap font-mono text-[clamp(28px,2.1vw,30px)] font-bold leading-none tracking-tight text-[#0F172A]">
                  {formatPrice(plan, isYearly)}
                  {!isCustom && (
                    <span className="ml-1.5 font-mono text-[12px] font-medium tracking-normal text-[#64748B]">
                      /bln
                    </span>
                  )}
                </p>
                <p
                  className={cn(
                    "tnum mt-1 min-h-4 text-[11px] leading-4 text-[#64748B]",
                    showCompare ? "visible" : "invisible"
                  )}
                >
                  {showCompare && monthlyPrice !== null ? (
                    <>
                      Dari{" "}
                      <span className="whitespace-nowrap line-through">
                        Rp&nbsp;{rupiah.format(monthlyPrice)}
                      </span>{" "}
                      /bln
                    </>
                  ) : (
                    "\u00A0"
                  )}
                </p>
                <p className="tnum mt-0.5 min-h-[18px] text-[12px] leading-[1.4] text-[#64748B] sm:text-[13px]">
                  {priceNote(plan, isYearly)}
                </p>

                <a
                  href={plan.ctaHref}
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                  className={cn(
                    "mt-5 flex h-11 items-center justify-center rounded-full px-4 text-center text-[14px] font-medium transition-colors sm:text-[15px]",
                    isPopular
                      ? "bg-[#004AC6] text-white hover:bg-[#003EA8]"
                      : "border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#94A3B8] hover:bg-[#F7F9FB]"
                  )}
                >
                  {plan.ctaText}
                </a>

                <ul className="mt-5 space-y-2 border-t border-[#E2E8F0] pt-4">
                  {plan.features.map((feature) => (
                    <li
                      key={feature.name}
                      className="flex items-start gap-2 text-[13px] leading-[1.45] sm:text-[14px]"
                    >
                      {feature.included ? (
                        <Check size={15} className="mt-0.5 shrink-0 text-[#007B71]" />
                      ) : (
                        <X size={15} className="mt-0.5 shrink-0 text-[#94A3B8]" />
                      )}
                      <span className={feature.included ? "text-[#0F172A]" : "text-[#94A3B8]"}>
                        {feature.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-center text-[12px] text-[#64748B] sm:text-[13px]">
          Semua harga belum termasuk PPN. Pilih bulanan atau tahunan, batalkan kapan saja tanpa penalti.
        </p>
      </Reveal>
    </section>
  );
}
