import type { PricingPlan } from "./types";
import { brandContent } from "./brand";

const registerUrl = `${brandContent.appUrl}/register`;

export const pricingContent = {
  heading: "Pilih paket sesuai skala bisnis",
  subheading: "Mulai gratis, upgrade kapan saja. Tanpa biaya setup.",
  yearlyDiscountNote: "Hemat 20% dengan langganan tahunan",
  plans: [
    {
      id: "starter",
      name: "Gratis",
      description:
        "Untuk usaha pemula yang ingin mencoba kasir digital dasar dengan kuota harian.",
      monthlyPrice: 0,
      yearlyPricePerMonth: 0,
      outletLimit: "1 Cabang",
      deviceLimit: "1 Perangkat",
      ctaText: "Mulai Gratis",
      ctaHref: registerUrl,
      features: [
        { name: "1 Cabang & 1 Perangkat", included: true },
        { name: "Maksimal 50 Transaksi / Hari", included: true },
        { name: "Pencatatan Transaksi Kasir Dasar", included: true },
        { name: "Cetak Struk Transaksi", included: true },
        { name: "Tanpa Pengaman Selisih Laci", included: false },
        { name: "Tanpa Manajemen Bahan Baku", included: false },
      ],
    },
    {
      id: "growth",
      name: "Warung",
      description:
        "Untuk 1 toko yang butuh transaksi lancar tanpa batas kuota dan bebas selisih laci.",
      monthlyPrice: 99000,
      yearlyPricePerMonth: 79200,
      outletLimit: "1 Cabang",
      deviceLimit: "Maks. 2 Perangkat",
      ctaText: "Coba 14 Hari",
      ctaHref: registerUrl,
      features: [
        { name: "1 Cabang · Maks. 2 Perangkat", included: true },
        { name: "Transaksi Bebas Tanpa Kuota", included: true },
        { name: "Blind Closing (Hitung Laci Tertutup Tiap Shift)", included: true },
        { name: "Cetak Struk & Laporan Kasir", included: true },
        { name: "Izin Pembatalan Pesanan", included: true },
        { name: "Belum termasuk Dasbor Multi-Cabang", included: false },
      ],
    },
    {
      id: "pro",
      name: "Bisnis",
      description:
        "Solusi lengkap bisnis berkembang dengan banyak cabang, staf, dan kontrol stok.",
      monthlyPrice: 149000,
      yearlyPricePerMonth: 119200,
      highlighted: true,
      outletLimit: "Hingga 5 Cabang",
      deviceLimit: "Perangkat Tak Terbatas",
      ctaText: "Coba 14 Hari",
      ctaHref: registerUrl,
      features: [
        { name: "Hingga 5 Cabang · Perangkat Tak Terbatas", included: true },
        { name: "Semua fitur Paket Warung", included: true },
        { name: "Izin Pembatalan + PIN Manajer", included: true },
        { name: "Mode Kiosk / Kunci Aplikasi di Layar Kasir", included: true },
        { name: "Manajemen Bahan Baku, Resep BOM & Waste Log", included: true },
        { name: "Dasbor Konsolidasi Semua Cabang", included: true },
      ],
    },
    {
      id: "enterprise",
      name: "Enterprise",
      description:
        "Untuk jaringan cabang besar yang butuh modul kustom dan pendampingan khusus.",
      monthlyPrice: null,
      yearlyPricePerMonth: null,
      customPrice: true,
      outletLimit: "Cabang Tak Terbatas",
      deviceLimit: "Perangkat Tak Terbatas",
      ctaText: "Hubungi Sales",
      ctaHref: brandContent.contacts.whatsappUrl,
      features: [
        { name: "Cabang & Perangkat Tak Terbatas", included: true },
        { name: "Semua fitur Paket Bisnis", included: true },
        { name: "Pengembangan Modul Kustom Sesuai SOP", included: true },
        { name: "Integrasi API & Ekspor Pembukuan Toko", included: true },
        { name: "Server Dedicated & Dukungan Prioritas", included: true },
        { name: "Pendampingan Khusus & Training Staf", included: true },
      ],
    },
  ] satisfies PricingPlan[],
} as const;
