"use client";

import * as React from "react";
import Image from "next/image";
import { Eyebrow } from "@/components/common/Eyebrow";
import { PlusMinusIcon } from "@/components/common/PlusMinusIcon";
import { featureCategories } from "@/lib/content/lp";
import { cn } from "@/lib/utils";

export function FeaturesAccordion() {
  const [openId, setOpenId] = React.useState<string | null>(featureCategories[0].id);

  return (
    <section
      id="fitur"
      aria-labelledby="features-heading"
      className="scroll-mt-24 bg-white px-5 pb-20 pt-4 sm:px-8 sm:pb-24 lg:px-[72px] lg:pb-28"
    >
      <div className="mx-auto max-w-[1440px]">
        <Eyebrow>Jelajahi Fitur</Eyebrow>
        <h2
          id="features-heading"
          className="mt-4 max-w-[900px] text-[32px] font-medium leading-[1.15] tracking-[-0.03em] text-[#0F172A] sm:text-[38px] lg:text-[40px]"
        >
          Semua yang dibutuhkan outlet Anda, dalam satu sistem.
        </h2>

        <div className="mt-10 border-b border-[#E2E8F0]">
          {featureCategories.map((category, index) => {
            const isOpen = openId === category.id;
            const panelId = `feature-panel-${category.id}`;
            const buttonId = `feature-trigger-${category.id}`;

            return (
              <div
                key={category.id}
                className={cn(
                  "border-t",
                  index === 0 ? "border-[#0F172A]" : "border-[#E2E8F0]"
                )}
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : category.id)}
                    className="flex min-h-[68px] w-full items-center justify-between gap-4 py-4 text-left sm:min-h-[72px]"
                  >
                    <span className="text-[22px] font-medium leading-[1.2] tracking-[-0.03em] text-[#0F172A] sm:text-[26px] lg:text-[30px]">
                      {category.title}
                      <sup className="tnum ml-1 font-mono text-[11px] font-bold text-[#64748B] sm:text-[14px]">
                        ({category.count})
                      </sup>
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] text-[#0F172A] sm:h-10 sm:w-10">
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
                    <div className="grid gap-6 pb-8 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-12 lg:pb-10">
                      <div className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-[#F7F9FB]">
                        <Image
                          src={category.image}
                          alt={category.imageAlt}
                          width={1040}
                          height={720}
                          sizes="(max-width: 1024px) 100vw, 480px"
                          className="h-auto w-full object-cover"
                        />
                      </div>

                      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 sm:content-center">
                        {category.items.map((item) => (
                          <div key={item.title}>
                            <p className="text-[16px] font-semibold tracking-[-0.01em] text-[#0F172A] sm:text-[17px]">
                              {item.title}
                            </p>
                            <p className="mt-1 text-[14px] leading-[1.5] text-[#64748B] sm:text-[15px]">
                              {item.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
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
