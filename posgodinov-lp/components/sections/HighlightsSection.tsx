import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Reveal } from "@/components/common/Reveal";
import { highlights } from "@/lib/content/lp";

export function HighlightsSection() {
  return (
    <section
      id="highlights"
      aria-labelledby="highlights-heading"
      className="scroll-mt-24 bg-white px-5 pb-20 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:px-[72px] lg:pb-28 lg:pt-24"
    >
      <Reveal className="mx-auto max-w-[1440px]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Eyebrow>Highlights</Eyebrow>
            <h2
              id="highlights-heading"
              className="mt-4 max-w-[720px] text-[32px] font-medium leading-[1.15] tracking-[-0.03em] text-[#0F172A] sm:text-[38px] lg:text-[40px]"
            >
              Tiga hal yang bikin operasional lebih tenang.
            </h2>
          </div>
          <p className="max-w-[360px] text-[15px] leading-[1.55] text-[#64748B] sm:text-right">
            Fitur yang benar-benar dipakai di lapangan, bukan sekadar daftar centang.
          </p>
        </div>

        <div className="mt-12 flex flex-col gap-14 lg:gap-20">
          {highlights.map((item, index) => (
            <article
              key={item.id}
              className="grid items-center gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16"
            >
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                  0{index + 1}
                </p>
                <h3 className="mt-3 text-[26px] font-medium leading-[1.2] tracking-[-0.02em] text-[#0F172A] sm:text-[28px]">
                  {item.title}
                </h3>
                <p className="mt-3 max-w-[460px] text-[16px] leading-[1.6] tracking-[-0.01em] text-[#64748B] sm:text-[18px]">
                  {item.description}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[#E2E8F0] px-2.5 py-1 font-mono text-[10px] font-medium text-[#475569] sm:text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <a
                  href="#fitur"
                  className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-medium text-[#004AC6] transition-colors hover:text-[#003EA8]"
                >
                  Pelajari selengkapnya <ArrowRight size={15} />
                </a>
              </div>

              <div
                className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] shadow-[0_16px_40px_rgb(15_23_42/0.10)]"
              >
                <Image
                  src={item.image}
                  alt={item.alt}
                  width={1680}
                  height={1120}
                  sizes="(max-width: 1024px) 100vw, 780px"
                  className="h-auto w-full object-cover"
                />
              </div>
            </article>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
