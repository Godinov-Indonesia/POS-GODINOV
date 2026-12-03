"use client";

import * as React from "react";
import Image from "next/image";
import { Check, Printer, Smartphone, Tablet } from "lucide-react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Reveal } from "@/components/common/Reveal";
import { brandContent } from "@/lib/content/brand";
import { hardwareItems, type HardwareItem } from "@/lib/content/lp";
import { cn } from "@/lib/utils";

const ICONS: Record<HardwareItem["id"], React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  tablet: Tablet,
  handheld: Smartphone,
  printer: Printer,
};

export function HardwareShowcase() {
  const [activeId, setActiveId] = React.useState<HardwareItem["id"]>(hardwareItems[0].id);
  const active = hardwareItems.find((item) => item.id === activeId) ?? hardwareItems[0];

  return (
    <section
      id="perangkat"
      aria-labelledby="hardware-heading"
      className="scroll-mt-24 bg-white px-5 pb-20 pt-4 sm:px-8 sm:pb-24 lg:px-[72px] lg:pb-28"
    >
      <Reveal className="mx-auto max-w-[1440px]">
        <Eyebrow>Perangkat</Eyebrow>
        <h2
          id="hardware-heading"
          className="mt-4 max-w-[820px] text-[32px] font-medium leading-[1.15] tracking-[-0.03em] text-[#0F172A] sm:text-[38px] lg:text-[40px]"
        >
          Hardware yang siap menemani shift panjang.
        </h2>

        <div className="mt-8 grid overflow-hidden rounded-3xl border-2 border-[#0F172A] lg:mt-10 lg:grid-cols-2">
          <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden bg-[#F3F4F6] sm:min-h-[380px] lg:min-h-[440px]">
            {hardwareItems.map((item) => (
              <Image
                key={item.id}
                src={item.image}
                alt={item.imageAlt}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                aria-hidden={item.id !== active.id}
                className={cn(
                  "object-contain p-4 transition-[opacity,translate] duration-[220ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] sm:p-6",
                  item.id === active.id ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
                )}
              />
            ))}
          </div>

          <div className="flex flex-col bg-[#0F172A] p-6 text-white sm:p-8 lg:p-10">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5" role="tablist" aria-label="Pilih perangkat">
                {hardwareItems.map((item) => {
                  const Icon = ICONS[item.id];
                  const isActive = item.id === active.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={item.label}
                      title={item.label}
                      onClick={() => setActiveId(item.id)}
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-xl border transition-colors",
                        isActive
                          ? "border-white bg-white text-[#0F172A]"
                          : "border-white/25 bg-transparent text-white/70 hover:border-white/60 hover:text-white"
                      )}
                    >
                      <Icon size={18} strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>

              <span
                key={active.id}
                className="hardware-switch self-start rounded-full border border-white/20 px-3 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[#93C5FD] sm:self-auto sm:text-[10px]"
              >
                {active.badge}
              </span>
            </div>

            <div key={active.id} className="hardware-switch mt-5 flex flex-1 flex-col">
              <h3 className="text-[26px] font-medium leading-[1.15] tracking-[-0.03em] sm:text-[30px] lg:text-[34px]">
                {active.title}
              </h3>
              <p className="mt-2.5 max-w-[460px] text-[14px] leading-[1.55] text-white/75 sm:text-[15px]">
                {active.description}
              </p>

              <ul className="mt-5 space-y-2.5">
                {active.specs.map((spec) => (
                  <li key={spec} className="flex items-start gap-2.5 text-[13px] leading-[1.45] text-white/90 sm:text-[14px]">
                    <Check size={15} className="mt-0.5 shrink-0 text-[#14B8A6]" />
                    {spec}
                  </li>
                ))}
              </ul>

              <div className="mt-auto flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <a
                  href={brandContent.contacts.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center justify-center rounded-full bg-white px-5 text-[14px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
                >
                  Lihat Perangkat
                </a>
                <span className="font-mono text-[10px] font-medium text-white/70 sm:text-[11px]">
                  {active.priceTag}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
