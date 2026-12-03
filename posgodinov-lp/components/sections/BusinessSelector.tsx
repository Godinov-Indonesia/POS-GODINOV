"use client";

import * as React from "react";
import { ArrowRight, Check, Search } from "lucide-react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { businessTypes } from "@/lib/content/lp";
import { cn } from "@/lib/utils";

export function BusinessSelector() {
  const [activeId, setActiveId] = React.useState(businessTypes[0].id);
  const active = businessTypes.find((item) => item.id === activeId) ?? businessTypes[0];

  return (
    <section
      id="sesuaikan"
      aria-labelledby="business-selector-heading"
      className="scroll-mt-24 border-b border-[#E2E8F0] bg-[#F7F9FB] py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-[72px]">
        <div className="flex flex-col items-center text-center">
          <Eyebrow>Sesuaikan</Eyebrow>
          <h2
            id="business-selector-heading"
            className="mt-4 max-w-[720px] text-[32px] font-medium leading-[1.15] tracking-[-0.03em] text-[#0F172A] sm:text-[38px] lg:text-[42px]"
          >
            Ceritakan bisnis Anda.
            <br />
            Kami sesuaikan POS-nya.
          </h2>
          <p className="mt-3 max-w-[560px] text-[15px] leading-[1.55] text-[#64748B] sm:text-[17px]">
            Pilih jenis bisnis untuk melihat rekomendasi modul yang paling relevan.
          </p>
        </div>

        <div className="mx-auto mt-8 w-full max-w-[860px] rounded-3xl border border-[#E2E8F0] bg-white p-3 shadow-[0_2px_8px_rgb(15_23_42/0.05)] sm:rounded-full sm:p-1.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:pl-5">
            <div className="flex items-center gap-2.5 pl-2 sm:pl-0">
              <Search size={19} className="shrink-0 text-[#0F172A]" />
              <span className="whitespace-nowrap text-[14px] text-[#0F172A] sm:text-[16px]">Godinov untuk:</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:ml-1 sm:flex sm:flex-1 sm:flex-wrap">
              {businessTypes.map((item) => {
                const isActive = item.id === active.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors sm:h-10 sm:px-3.5 sm:text-[14px]",
                      isActive
                        ? "bg-[#004AC6] text-white"
                        : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0F172A]"
                    )}
                  >
                    {isActive && <Check size={14} />}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          key={active.id}
          aria-live="polite"
          className="mx-auto mt-6 flex max-w-[860px] flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#004AC6]">
              Rekomendasi · {active.label}
            </p>
            <p className="mt-2 text-[15px] leading-[1.55] text-[#334155] sm:text-[16px]">{active.summary}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {active.bullets.map((bullet) => (
                <span
                  key={bullet}
                  className="rounded-full border border-[#E2E8F0] px-2.5 py-1 font-mono text-[10px] font-medium text-[#475569] sm:text-[11px]"
                >
                  {bullet}
                </span>
              ))}
            </div>
          </div>
          <a
            href="#fitur"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#0F172A] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#1E293B] sm:self-center"
          >
            Lihat modul <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </section>
  );
}
