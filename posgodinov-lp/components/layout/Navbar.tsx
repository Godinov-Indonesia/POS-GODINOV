"use client";

import * as React from "react";
import Image from "next/image";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { brandContent } from "@/lib/content/brand";
import { cn } from "@/lib/utils";

const TOP_MENU = [
  { label: "Tipe Bisnis", href: "#sesuaikan", hasDropdown: true },
  { label: "Fitur", href: "#fitur", hasDropdown: false },
  { label: "Perangkat", href: "#perangkat", hasDropdown: false },
  { label: "Harga", href: "#harga", hasDropdown: false },
] as const;

const PILL_LINKS = [
  { label: "Highlights", href: "#highlights" },
  { label: "Fitur", href: "#fitur" },
  { label: "Perangkat", href: "#perangkat" },
  { label: "Harga", href: "#harga" },
] as const;

const loginHref = `${brandContent.appUrl}/login`;
const registerHref = `${brandContent.appUrl}/register`;

function Lockup({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/godinov-pos-lockup-light.svg"
      alt="Godinov POS"
      width={930}
      height={200}
      unoptimized
      priority
      className={cn("h-7 w-auto", className)}
    />
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY >= 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  return (
    <>
      {/* State A — initial topbar, sits above the hero */}
      <header className="relative z-40 w-full bg-[#F7F9FB]">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-5 sm:px-8 lg:h-[72px] lg:px-[72px]">
          <div className="flex min-w-0 items-center gap-8 lg:gap-10">
            <a href="#beranda" aria-label="Godinov POS — kembali ke atas" className="shrink-0">
              <Lockup />
            </a>

            <nav aria-label="Navigasi utama" className="hidden items-center gap-7 text-[15px] text-[#0F172A] lg:flex">
              {TOP_MENU.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-[#004AC6]"
                >
                  {item.label}
                  {item.hasDropdown && <ChevronDown size={14} className="text-[#64748B]" />}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-4 sm:gap-5">
            <a
              href={loginHref}
              className="hidden text-[15px] font-medium text-[#0F172A] transition-colors hover:text-[#004AC6] sm:inline-flex"
            >
              Masuk
            </a>
            <a
              href={registerHref}
              className="hidden h-9 items-center justify-center rounded-full bg-[#004AC6] px-4 text-[14px] font-medium text-white transition-colors hover:bg-[#003EA8] sm:inline-flex"
            >
              Daftar Gratis
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] lg:hidden"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* State B — floating scrolled pill */}
      <div
        className={cn(
          "fixed left-1/2 top-4 z-50 w-[calc(100%-1.5rem)] max-w-[1180px] -translate-x-1/2 transition-[opacity,translate] duration-[250ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]",
          scrolled
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-3 opacity-0"
        )}
        aria-hidden={!scrolled}
        inert={!scrolled}
      >
        <div className="flex h-14 items-center justify-between gap-3 rounded-full border border-[#CBD5E1] bg-[#E5E7EB]/90 pl-3 pr-2 shadow-[0_8px_24px_rgb(15_23_42/0.18)] backdrop-blur-md lg:h-16 lg:pl-5">
          <a href="#beranda" aria-label="Godinov POS — kembali ke atas" className="flex shrink-0 items-center">
            <Lockup className="h-7" />
          </a>

          <nav
            aria-label="Navigasi floating"
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-7 text-[14px] text-[#475569] lg:flex xl:gap-9 xl:text-[15px]"
          >
            {PILL_LINKS.map((link, index) => (
              <a
                key={link.label}
                href={link.href}
                className={cn(
                  "whitespace-nowrap transition-colors hover:text-[#0F172A]",
                  index === 0 && "font-medium text-[#0F172A]"
                )}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={brandContent.contacts.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-9 items-center justify-center rounded-full bg-[#0F172A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1E293B] sm:inline-flex lg:h-10 lg:px-5 lg:text-[14px]"
            >
              Hubungi Sales
            </a>
            <a
              href={registerHref}
              className="hidden h-9 items-center justify-center rounded-full bg-[#004AC6] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#003EA8] sm:inline-flex lg:h-10 lg:px-5 lg:text-[14px]"
            >
              Mulai Gratis
            </a>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0F172A] lg:hidden"
            >
              <Menu size={19} />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      <div
        className={cn(
          "fixed inset-0 z-[60] lg:hidden",
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        )}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <div
          onClick={closeMobile}
          className={cn(
            "absolute inset-0 bg-[#0F172A]/45 backdrop-blur-sm transition-opacity duration-300",
            mobileOpen ? "opacity-100" : "opacity-0"
          )}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi Godinov POS"
          className={cn(
            "absolute right-0 top-0 flex h-full w-[min(88vw,380px)] flex-col bg-[#F7F9FB] shadow-2xl transition-[translate] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
            mobileOpen ? "translate-x-0" : "translate-x-full"
          )}
        >
          <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-5">
            <Lockup className="h-7" />
            <button
              type="button"
              onClick={closeMobile}
              aria-label="Tutup menu navigasi"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A]"
            >
              <X size={20} />
            </button>
          </div>

          <nav aria-label="Navigasi mobile" className="flex flex-1 flex-col gap-1 px-5 py-6">
            {TOP_MENU.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={closeMobile}
                className="flex items-center justify-between rounded-2xl px-3 py-3.5 text-[17px] font-medium text-[#0F172A] transition-colors hover:bg-white"
              >
                {item.label}
                {item.hasDropdown ? <ChevronDown size={16} className="text-[#64748B]" /> : null}
              </a>
            ))}
            <a
              href="#highlights"
              onClick={closeMobile}
              className="flex items-center justify-between rounded-2xl px-3 py-3.5 text-[17px] font-medium text-[#0F172A] transition-colors hover:bg-white"
            >
              Highlights
            </a>
          </nav>

          <div className="space-y-3 border-t border-[#E2E8F0] px-5 py-5">
            <a
              href={registerHref}
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#004AC6] text-[15px] font-medium text-white"
            >
              Mulai Gratis <ArrowRight size={16} />
            </a>
            <a
              href={brandContent.contacts.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 items-center justify-center rounded-full bg-[#0F172A] text-[15px] font-medium text-white"
            >
              Hubungi Sales
            </a>
            <a
              href={loginHref}
              className="flex h-11 items-center justify-center text-[15px] font-medium text-[#475569]"
            >
              Masuk ke akun
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
