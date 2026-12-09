import Image from "next/image";
import { ArrowRight, MessageCircle } from "lucide-react";
import { brandContent } from "@/lib/content/brand";

const registerHref = `${brandContent.appUrl}/register`;

export function HeroSection() {
  return (
    <section
      id="beranda"
      aria-labelledby="hero-heading"
      className="scroll-mt-24 bg-[#F7F9FB] pb-16 pt-10 sm:pb-20 sm:pt-14 lg:pb-24 lg:pt-16"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-[72px]">
        <h1 id="hero-heading" className="sr-only">
          Kasir &amp; stok pintar untuk semua bisnis
        </h1>

        <div className="grid items-center gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)_minmax(0,1fr)] xl:gap-0 min-[1400px]:grid-cols-[minmax(0,1fr)_minmax(0,680px)_minmax(0,1fr)]">
          <p
            aria-hidden="true"
            className="order-1 text-center text-[44px] font-medium leading-[0.98] tracking-[-0.03em] text-[#0F172A] sm:text-[56px] xl:order-none xl:pr-6 xl:text-right xl:text-[57px] min-[1400px]:text-[68px]"
          >
            Kasir 
            <br className="hidden xl:block" /> &amp; stok
            <br className="hidden xl:block" />  pintar
          </p>

          <div className="relative order-2 mx-auto w-full max-w-[680px] overflow-hidden rounded-2xl xl:order-none xl:rounded-none">
            <Image
              src="/images/lp/lp-hero-collage.png"
              alt="Barista melayani pelanggan dengan Godinov POS, struk thermal, dan kartu omzet"
              width={1840}
              height={1280}
              priority
              sizes="(max-width: 1279px) 100vw, (max-width: 1399px) 560px, 680px"
              className="h-auto w-full object-contain"
            />
          </div>

          <p
            aria-hidden="true"
            className="order-3 text-center text-[44px] font-medium leading-[0.98] tracking-[-0.03em] text-[#0F172A] sm:text-[56px] xl:order-none xl:pl-6 xl:text-left xl:text-[57px] min-[1400px]:text-[68px]"
          >
            untuk semua
            <br className="hidden xl:block" /> bisnis
          </p>
        </div>

        <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <a
            href={brandContent.contacts.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0F172A] px-6 text-[15px] font-medium text-white transition-colors hover:bg-[#1E293B]"
          >
            <MessageCircle size={17} />
            Hubungi Sales
          </a>
          <a
            href={registerHref}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#004AC6] px-6 text-[15px] font-medium text-white transition-colors hover:bg-[#003EA8]"
          >
            Mulai Gratis
            <ArrowRight size={17} />
          </a>
        </div>

        <p className="mt-5 text-center text-[13px] font-medium text-[#64748B] sm:text-[14px]">
          Tanpa biaya setup · Siap pakai 15 menit · Data toko milik Anda 100%
        </p>
      </div>
    </section>
  );
}
