import Image from "next/image";
import { Globe } from "lucide-react";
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

function LinkedInIcon({ size = 16 }: { size?: number }) {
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
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

function GitHubIcon({ size = 16 }: { size?: number }) {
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
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

const socialProfiles = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/godinov.id/",
    ariaLabel: "Instagram resmi Godinov Indonesia",
    icon: InstagramIcon,
  },
  {
    label: "LinkedIn",
    href: "https://id.linkedin.com/company/godinov-indonesia",
    ariaLabel: "LinkedIn resmi Godinov Indonesia",
    icon: LinkedInIcon,
  },
  {
    label: "GitHub",
    href: "https://github.com/Godinov-Indonesia",
    ariaLabel: "GitHub resmi Godinov Indonesia",
    icon: GitHubIcon,
  },
  {
    label: "godinov.id",
    href: "https://godinov.id",
    ariaLabel: "Website resmi Godinov Indonesia (godinov.id)",
    icon: Globe,
  },
] as const;

export function SiteFooter() {
  const contacts = brandContent.contacts;

  const columns = buildFooterColumns(contacts.whatsappUrl, contacts.email);

  return (
    <footer data-testid="site-footer" className="border-t border-white/10 bg-[#0F172A] px-5 pb-8 pt-12 text-white sm:px-8 lg:px-[72px] lg:pt-14">
      <div className="mx-auto max-w-[1440px]">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))] lg:gap-8">
          <div className="sm:col-span-2 lg:col-span-1">
            <a href="#beranda" aria-label="Godinov POS — kembali ke atas" className="inline-flex">
              <Image
                src="/brand/godinov-pos-lockup-dark.svg"
                alt="Logo Godinov POS"
                width={930}
                height={200}
                unoptimized
                className="h-7 w-auto"
              />
            </a>
            <p className="mt-3 max-w-[260px] text-[13px] leading-[1.55] text-white/60 sm:text-[14px]">
              Kasir &amp; ERP offline-first untuk bisnis Indonesia.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Profil resmi Godinov Indonesia">
              {socialProfiles.map(({ label, href, ariaLabel, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={ariaLabel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[12px] text-white/75 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{label}</span>
                </a>
              ))}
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
