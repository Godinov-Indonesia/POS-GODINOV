"use client";

import * as React from "react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { PlusMinusIcon } from "@/components/common/PlusMinusIcon";
import type { FaqItem } from "@/lib/content";
import { cn } from "@/lib/utils";

export function FaqSection({
  items,
  heading,
  subheading,
}: {
  items: FaqItem[];
  heading: string;
  subheading: string;
}) {
  const [openId, setOpenId] = React.useState<string | null>(items[0]?.id ?? null);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-24 bg-[#0F172A] px-5 pb-16 pt-16 text-white sm:px-8 sm:pb-20 sm:pt-20 lg:px-[72px] lg:pt-24"
    >
      <div className="mx-auto max-w-[1440px]">
        <Eyebrow dark>FAQ</Eyebrow>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2
            id="faq-heading"
            className="max-w-[760px] text-[30px] font-medium leading-[1.15] tracking-[-0.03em] sm:text-[36px] lg:text-[40px]"
          >
            {heading}
          </h2>
          <p className="max-w-[360px] text-[14px] leading-[1.55] text-white/60 sm:text-right sm:text-[15px]">
            {subheading}
          </p>
        </div>

        <div className="mt-8 border-b border-white/15">
          {items.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const buttonId = `faq-trigger-${item.id}`;

            return (
              <div key={item.id} className="border-t border-white/15">
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex w-full items-center justify-between gap-5 py-5 text-left"
                  >
                    <span className="text-[16px] font-medium leading-[1.4] sm:text-[18px]">{item.question}</span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/80 sm:h-9 sm:w-9">
                      <PlusMinusIcon open={isOpen} />
                    </span>
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={cn(
                    "grid transition-all duration-[240ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]",
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-[880px] pb-6 pr-10 text-[14px] leading-[1.65] text-white/75 sm:text-[16px]">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
