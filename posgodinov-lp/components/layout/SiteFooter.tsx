import Image from "next/image";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { brandContent } from "@/lib/content/brand";
import { buildFooterColumns } from "@/lib/content/lp";

function InstagramIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="18" x="3" y="3" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function SiteFooter() {
  const contacts = brandContent.contacts;

  const columns = buildFooterColumns(contacts.whatsappUrl, contacts.email);
  const location = `${contacts.address.city}, ${contacts.address.country}`;

  return (
    <footer data-testid="site-footer" className="border-t border-white/10 bg-[#0F172A] px-5 pb-8 pt-12 text-white sm:px-8 lg:px-[72px] lg:pt-14">
      <div className="mx-auto max-w-[1440px]">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))] lg:gap-8">
          <div className="sm:col-span-2 lg:col-span-1">
            <a href="#beranda" aria-label="Godinov POS — kembali ke atas" className="inline-flex">
              <Image
                src="/brand/godinov-pos-lockup-dark.svg"
                alt="Godinov POS"
                width={930}
                height={200}
                unoptimized
                className="h-7 w-auto"
              />
            </a>
            <p className="mt-3 max-w-[260px] text-[13px] leading-[1.55] text-white/60 sm:text-[14px]">
              Kasir &amp; ERP offline-first untuk bisnis Indonesia.
            </p>
            <ul className="mt-4 space-y-2 text-[13px] text-white/60 sm:text-[14px]">
              <li>
                <a
                  href={contacts.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-white"
                >
                  <MessageCircle size={15} className="shrink-0" />
                  <span className="tnum">{contacts.whatsapp}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${contacts.email}`}
                  className="inline-flex items-center gap-2 transition-colors hover:text-white"
                >
                  <Mail size={15} className="shrink-0" />
                  {contacts.email}
                </a>
              </li>
              <li className="inline-flex items-center gap-2">
                <MapPin size={15} className="shrink-0" />
                {location}
              </li>
            </ul>
            <div className="mt-4 flex items-center gap-3 text-white/60">
              <a
                href={brandContent.contacts.socials.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Godinov"
                title="Instagram Godinov"
                className="transition-colors hover:text-white"
              >
                <InstagramIcon size={16} />
              </a>
            </div>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-[13px] font-semibold text-white sm:text-[14px]">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <a
                      href={link.href}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noopener noreferrer" : undefined}
                      className="text-[13px] leading-[1.45] text-white/60 transition-colors hover:text-white sm:text-[14px]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-white/15 pt-6 text-[12px] text-white/50 sm:flex-row sm:items-center sm:justify-between sm:text-[13px]">
          <p>© 2026 Godinov. Seluruh hak cipta dilindungi.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a
              href={`${brandContent.appUrl}/privacy-policy`}
              className="transition-colors hover:text-white"
            >
              Kebijakan Privasi
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={`${brandContent.appUrl}/terms-of-service`}
              className="transition-colors hover:text-white"
            >
              Syarat Layanan
            </a>
            <span aria-hidden="true">·</span>
            <a href="https://godinov.id" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-white">
              Godinov Indonesia
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
