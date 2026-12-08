"use client";

import { Check } from "lucide-react";
import type { PricingPlan } from "@/lib/content";
import { cn } from "@/lib/utils";

const rupiah = new Intl.NumberFormat("id-ID");

export function displayPrice(plan: PricingPlan, isYearly: boolean): number | null {
  if (plan.customPrice) return null;
  if (!isYearly) return plan.monthlyPrice;
  if (plan.yearlyPricePerMonth !== null) return plan.yearlyPricePerMonth;
  if (plan.yearlyTotalPrice !== undefined && plan.yearlyTotalPrice !== null) {
    return Math.round(plan.yearlyTotalPrice / 12);
  }
  return plan.monthlyPrice;
}

function formatPrice(plan: PricingPlan, isYearly: boolean): string {
  const price = displayPrice(plan, isYearly);
  return price === null ? "Custom" : `Rp\u00A0${rupiah.format(price)}`;
}

function priceNote(plan: PricingPlan, isYearly: boolean): string {
  const currentPrice = displayPrice(plan, isYearly);
  if (plan.customPrice || currentPrice === null) {
    return "Sesuai kebutuhan jaringan";
  }
  if (
    (plan.monthlyPrice ?? 0) === 0 &&
    (plan.yearlyTotalPrice ?? 0) === 0 &&
    currentPrice === 0
  ) {
    return "Gratis selamanya";
  }
  if (isYearly) {
    const totalYearly =
      plan.yearlyTotalPrice !== undefined && plan.yearlyTotalPrice !== null
        ? plan.yearlyTotalPrice
        : currentPrice * 12;
    return `Ditagih Rp\u00A0${rupiah.format(totalYearly)} / tahun`;
  }
  return "Ditagih per bulan";
}

export function PricingCard({
  plan,
  isYearly,
}: {
  plan: PricingPlan;
  isYearly: boolean;
}) {
  const isPopular = Boolean(plan.highlighted);
  const isExternal = plan.ctaHref.startsWith("http");
  const currentPrice = displayPrice(plan, isYearly);
  const isCustom = Boolean(plan.customPrice) || currentPrice === null;
  const monthlyPrice = plan.monthlyPrice;
  const showCompare =
    isYearly &&
    !isCustom &&
    monthlyPrice !== null &&
    monthlyPrice > 0 &&
    currentPrice !== null &&
    currentPrice < monthlyPrice;

  const bulletItems =
    plan.highlights && plan.highlights.length > 0
      ? plan.highlights
      : plan.features.filter((f) => f.included).map((f) => f.name);

  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl bg-white p-6 transition-all duration-200 sm:p-7",
        isPopular
          ? "border-2 border-[#004AC6] shadow-xl"
          : "border border-[#E2E8F0]"
      )}
    >
      {isPopular && (
        <span className="absolute -top-3 left-6 rounded-full bg-[#004AC6] px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-white sm:left-7">
          Paling Populer
        </span>
      )}

      <p className="text-[18px] font-semibold tracking-[-0.01em] text-[#0F172A]">
        {plan.name}
      </p>
      <p className="mt-1 min-h-[42px] text-[13px] leading-[1.45] text-[#64748B] sm:text-[14px]">
        {plan.description}
      </p>

      <p className="tnum mt-5 whitespace-nowrap font-mono text-[clamp(26px,2.2vw,32px)] font-bold leading-none tracking-tight text-[#0F172A]">
        {formatPrice(plan, isYearly)}
        {!isCustom && (
          <span className="ml-1.5 font-mono text-[12px] font-medium tracking-normal text-[#64748B]">
            /bln
          </span>
        )}
      </p>
      <p
        className={cn(
          "tnum mt-1.5 flex min-h-5 flex-wrap items-center gap-1.5 text-[11px] leading-4 text-[#64748B]",
          showCompare ? "visible" : "invisible"
        )}
      >
        {showCompare && monthlyPrice !== null ? (
          <>
            <span>
              Dari{" "}
              <span className="whitespace-nowrap line-through">
                Rp&nbsp;{rupiah.format(monthlyPrice)}
              </span>{" "}
              /bln
            </span>
            {plan.yearlySavingsLabel && (
              <span className="rounded-full bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#059669]">
                {plan.yearlySavingsLabel}
              </span>
            )}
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
          "mt-5 flex h-11 w-full items-center justify-center rounded-full px-4 text-center text-[14px] font-medium transition-colors sm:text-[15px]",
          isPopular
            ? "bg-[#004AC6] text-white hover:bg-[#003EA8]"
            : "border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#94A3B8] hover:bg-[#F7F9FB]"
        )}
      >
        {plan.ctaText}
      </a>

      <div className="mt-5 border-t border-[#E2E8F0] pt-4">
        {plan.featureHeader && (
          <p className="mb-2.5 text-[12px] font-semibold tracking-[0.01em] text-[#475569]">
            {plan.featureHeader}
          </p>
        )}
        <ul className="space-y-2.5">
          {bulletItems.map((label) => (
            <li
              key={label}
              className="flex items-start gap-2.5 text-[13px] leading-[1.45] text-[#0F172A] sm:text-[14px]"
            >
              <Check
                size={16}
                className={cn(
                  "mt-0.5 shrink-0",
                  isPopular ? "text-[#004AC6]" : "text-[#007B71]"
                )}
              />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
