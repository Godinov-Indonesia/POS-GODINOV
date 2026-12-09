import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Navbar } from "@/components/layout/Navbar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://pos.godinov.id"),
  title: {
    default: "Godinov POS — Kasir & Stok Pintar Offline-First untuk Semua Bisnis",
    template: "%s | Godinov POS",
  },
  description:
    "Aplikasi kasir (POS) Android offline-first, dual-stock otomatis, stock opname mobile, dan QR menu meja untuk kafe, resto, & retail Indonesia. Mulai Rp 0, Pro 5 outlet Rp 79.000/bln.",
  keywords: [
    "aplikasi kasir",
    "POS offline first",
    "aplikasi kasir android",
    "kasir kafe restoran",
    "stock opname mobile",
    "QR menu meja",
    "POS UMKM Indonesia",
    "Godinov POS",
  ],
  authors: [{ name: "Godinov Indonesia", url: "https://godinov.id" }],
  creator: "Godinov Indonesia",
  publisher: "Godinov Indonesia",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "https://pos.godinov.id",
    siteName: "Godinov POS",
    title: "Godinov POS — Kasir & Stok Pintar Offline-First untuk Semua Bisnis",
    description:
      "Aplikasi kasir (POS) Android offline-first, dual-stock otomatis, stock opname mobile, dan QR menu meja untuk kafe, resto, & retail Indonesia. Mulai Rp 0, Pro 5 outlet Rp 79.000/bln.",
    images: [
      {
        url: "/og-godinov-pos.png",
        width: 1200,
        height: 630,
        alt: "Godinov POS — Kasir & Stok Pintar",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Godinov POS — Kasir & Stok Pintar Offline-First untuk Semua Bisnis",
    description:
      "Aplikasi kasir (POS) Android offline-first, dual-stock otomatis, stock opname mobile, dan QR menu meja untuk kafe, resto, & retail Indonesia. Mulai Rp 0, Pro 5 outlet Rp 79.000/bln.",
    images: ["/og-godinov-pos.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <body className="flex min-h-screen flex-col bg-white font-display text-[#0F172A] selection:bg-[#004AC6]/20 selection:text-[#0F172A]">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[#004AC6] focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
        >
          Lewati ke konten utama
        </a>
        <Navbar />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
