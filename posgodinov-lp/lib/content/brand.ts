import type { ContactInfo } from "./types";

export const brandContent = {
  name: "Godinov POS",
  tagline: "Bergerak Menuju Hasil Profesional · Sistem Pengamanan Kas & Operasional",
  appUrl: "https://dashboard-pos.godinov.id",
  contacts: {
    phone: "+62-896-7393-5314",
    whatsapp: "+62 896-7393-5314",
    whatsappUrl: "https://wa.me/6289673935314?text=Halo%20Godinov,%20saya%20ingin%20tanya%20tentang%20Godinov%20POS",
    email: "hello@godinov.id",
    address: {
      street: "Jl. KH Mursan",
      locality: "Kelurahan Belendung",
      district: "Kecamatan Benda",
      city: "Tangerang",
      province: "Banten",
      postalCode: "15123",
      country: "Indonesia",
    },
    socials: {
      instagram: "https://www.instagram.com/godinov.id",
      linkedin: "https://www.linkedin.com/company/godinov-indonesia/",
      tiktok: "https://www.tiktok.com/@godinovid",
    },
  } satisfies ContactInfo,
} as const;
