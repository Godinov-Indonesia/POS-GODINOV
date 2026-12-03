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
  metadataBase: new URL("https://posgodinov.com"),
  title: {
    default: "Godinov POS | Sistem Kasir Handal dan Aman",
    template: "%s | Godinov POS",
  },
  description:
    "Godinov POS terus melayani transaksi walau internet mati total, menjaga uang kas tetap aman dari kebocoran dan manipulasi.",
  keywords: [
    "POS",
    "Aplikasi Kasir",
    "Kasir Toko",
    "Kasir Restoran",
    "Kasir Multi Outlet",
    "Anti Kebocoran Kas",
    "F&B",
    "Retail",
  ],
  authors: [{ name: "Godinov POS" }],
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "https://posgodinov.com",
    siteName: "Godinov POS",
    title: "Godinov POS | Kasir Tetap Jalan, Uang Tetap Aman",
    description:
      "Sistem kasir handal dengan perlindungan anti-kebocoran kas untuk bisnis multi-outlet retail dan F&B.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Godinov POS | Kasir Tetap Jalan, Uang Tetap Aman",
    description:
      "Sistem kasir handal dengan perlindungan anti-kebocoran kas untuk bisnis multi-outlet retail dan F&B.",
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
