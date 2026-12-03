export interface BusinessType {
  id: string;
  label: string;
  summary: string;
  bullets: readonly string[];
}

export const businessTypes: readonly BusinessType[] = [
  {
    id: "kafe",
    label: "Kafe & Resto",
    summary:
      "Alur dine-in yang cepat: kasir, QR menu per meja, dan resep otomatis yang langsung memotong bahan baku.",
    bullets: ["QR Menu per meja", "Resep & bahan baku", "Split bill & hold order"],
  },
  {
    id: "retail",
    label: "Retail & Minimarket",
    summary:
      "Stok dual-layer, barcode scanner, dan laporan shift untuk toko yang ramai dengan ribuan SKU.",
    bullets: ["Barcode 1D/2D", "Dual-stock kemasan", "Rekonsiliasi shift"],
  },
  {
    id: "franchise",
    label: "Franchise Multi-Outlet",
    summary:
      "Konsolidasi omzet seluruh cabang, peran staf granular, dan blind closing di setiap outlet dari satu dasbor.",
    bullets: ["Konsolidasi cabang", "Peran staf granular", "Blind closing"],
  },
] as const;

export interface HighlightItem {
  id: string;
  title: string;
  description: string;
  tags: readonly string[];
  image: string;
  alt: string;
}

export const highlights: readonly HighlightItem[] = [
  {
    id: "offline",
    title: "Transaksi tetap jalan tanpa internet",
    description:
      "Kasir terus menjual saat Wi-Fi putus. Semua transaksi tersimpan aman lalu tersinkron otomatis.",
    tags: ["SQLCipher", "Auto-Sync"],
    image: "/images/lp/lp-highlight-offline.png",
    alt: "Kasir outlet tetap melayani transaksi tanpa internet",
  },
  {
    id: "stock",
    title: "Stok & resep otomatis terpotong",
    description:
      "Setiap penjualan memotong bahan baku sesuai resep. Opname buta menutup celah selisih stok.",
    tags: ["Dual-Stock", "Blind Opname"],
    image: "/images/lp/lp-highlight-stock.png",
    alt: "Area bar dan persediaan bahan baku kafe",
  },
  {
    id: "qrmenu",
    title: "Pelanggan pesan mandiri via QR",
    description:
      "Pesanan dari meja langsung masuk antrean kasir tanpa input ulang. Lebih cepat, lebih sedikit salah.",
    tags: ["posgodinov-menu", "Realtime"],
    image: "/images/lp/lp-highlight-qrmenu.jpg",
    alt: "Pelanggan memesan menu melalui smartphone di meja kafe",
  },
] as const;

export interface FeatureCategory {
  id: string;
  title: string;
  count: number;
  image: string;
  imageAlt: string;
  items: readonly { title: string; description: string }[];
}

export const featureCategories: readonly FeatureCategory[] = [
  {
    id: "kasir",
    title: "Kasir & Pembayaran",
    count: 6,
    image: "/images/lp/lp-feature-kasir.png",
    imageAlt: "Mini UI card Shift & Blind Closing",
    items: [
      { title: "Shift & Blind Closing", description: "Kasir hitung kas tanpa melihat angka sistem, selisih tercatat otomatis." },
      { title: "Multi-Printer ESC/POS", description: "Struk kasir, dapur, dan bar tercetak ke printer 58/80mm berbeda." },
      { title: "Hold Order", description: "Simpan pesanan meja dan lanjutkan kapan saja tanpa kehilangan data." },
      { title: "Return & Void", description: "Retur dan pembatalan dengan PIN supervisor serta jejak audit lengkap." },
    ],
  },
  {
    id: "inventori",
    title: "Inventori & Stock Opname",
    count: 5,
    image: "/images/lp/lp-feature-inventori.png",
    imageAlt: "Mini UI card Stock Opname & rekomendasi restock",
    items: [
      { title: "Dual-Stock", description: "Pisahkan stok kemasan utuh dan eceran yang siap pakai di bar." },
      { title: "Blind Stock Opname", description: "Hitung fisik aktual tanpa melihat stok sistem agar selisih terungkap." },
      { title: "Auto-Unpack", description: "Satu karton otomatis dipecah menjadi satuan eceran saat dibutuhkan." },
      { title: "Waste Log", description: "Catat bahan terbuang per staf dan per shift dengan alasan yang jelas." },
    ],
  },
  {
    id: "qrmenu",
    title: "QR Menu Online",
    count: 4,
    image: "/images/lp/lp-feature-qrmenu.png",
    imageAlt: "Mini UI card QR Meja & status pesanan",
    items: [
      { title: "QR per Meja", description: "Setiap meja punya tautan menu dan nomor pesanan yang unik." },
      { title: "Pesan Mandiri", description: "Pelanggan memesan langsung dari smartphone tanpa menunggu kasir." },
      { title: "KDS & Kasir Realtime", description: "Pesanan langsung masuk ke dapur dan antrean kasir secara realtime." },
      { title: "QRIS Terverifikasi", description: "Pembayaran QRIS otomatis cocok dengan pesanan dan struk." },
    ],
  },
  {
    id: "laporan",
    title: "Laporan & Pembukuan",
    count: 4,
    image: "/images/lp/lp-feature-laporan.png",
    imageAlt: "Mini UI card Bookkeeping 30 hari dengan sparkline",
    items: [
      { title: "Laba Rugi 30 Hari", description: "Lihat laba bersih, HPP, dan tren penjualan dalam satu layar." },
      { title: "Rekap Pajak & HPP", description: "Pajak dan harga pokok dihitung otomatis dari transaksi harian." },
      { title: "Export XLSX", description: "Unduh seluruh data penjualan dan stok ke spreadsheet kapan saja." },
      { title: "Audit Trail", description: "Telusuri siapa mengubah data, kapan, dan di cabang mana." },
    ],
  },
  {
    id: "multi-outlet",
    title: "Multi-Outlet & Peran Staf",
    count: 4,
    image: "/images/lp/lp-feature-multi-outlet.png",
    imageAlt: "Mini UI card konsolidasi multi-outlet dan peran staf",
    items: [
      { title: "Konsolidasi Omzet", description: "Pantau omzet semua cabang dari satu dasbor yang ringkas." },
      { title: "Peran Staf Granular", description: "Atur izin kasir, supervisor, dan gudang sesuai tanggung jawab." },
      { title: "Kunci Perangkat", description: "Ikat perangkat ke outlet dan serial agar hanya dipakai sesuai peran." },
      { title: "Onboarding Cabang", description: "Tambah outlet baru dengan resep, harga, dan staf yang tersalin rapi." },
    ],
  },
] as const;

export interface HardwareItem {
  id: "tablet" | "handheld" | "printer";
  label: string;
  badge: string;
  title: string;
  description: string;
  specs: readonly string[];
  priceTag: string;
  image: string;
  imageAlt: string;
}

export const hardwareItems: readonly HardwareItem[] = [
  {
    id: "tablet",
    label: "Tablet POS",
    badge: 'ANDROID 10" LANDSCAPE',
    title: "Godinov Tablet POS",
    description:
      'Kasir utama layar 10" landscape. Offline-first SQLCipher, multi-printer, & hold order.',
    specs: [
      'Kompatibel Android Tablet 10" ke atas',
      "Sunmi & iMin all-in-one desktop",
      "Kunci PIN staf & shift blind closing",
    ],
    priceTag: "Termasuk Paket Growth & Pro",
    image: "/images/lp/lp-hardware-tablet.png",
    imageAlt: 'Tablet Android POS 10" landscape dengan katalog produk',
  },
  {
    id: "handheld",
    label: "Handheld SO",
    badge: "STOCK OPNAME APP",
    title: "Godinov SO Handheld",
    description:
      "Hitung fisik stok di gudang tanpa lihat stok sistem. Scan barcode 1D/2D instan.",
    specs: [
      "Kamera scan barcode 1D/2D cepat",
      "Dual-stock: kemasan utuh & eceran",
      "Sinkronisasi langsung ke ERP pusat",
    ],
    priceTag: "Gratis untuk Staf Gudang",
    image: "/images/lp/lp-hardware-handheld.png",
    imageAlt: "Handheld stock opname dengan scanner barcode",
  },
  {
    id: "printer",
    label: "Thermal Printer",
    badge: "ESC/POS 58 / 80MM",
    title: "Thermal Printer 58/80mm",
    description:
      "Cetak struk tajam via Bluetooth SPP/BLE, USB, atau LAN dengan template custom.",
    specs: [
      "Mendukung kertas 58mm & 80mm",
      "Auto-cut & koneksi laci kasir RJ11",
      "Cetak logo 1-bit & pisah struk dapur",
    ],
    priceTag: "Siap Pakai · Plug & Print",
    image: "/images/lp/lp-hardware-printer.png",
    imageAlt: "Thermal printer 80mm dengan struk belanja",
  },
] as const;

export interface FooterColumn {
  title: string;
  links: readonly { label: string; href: string; external?: boolean }[];
}

export function buildFooterColumns(whatsappUrl: string, email: string): readonly FooterColumn[] {
  return [
    {
      title: "Produk",
      links: [
        { label: "Kasir POS", href: "#fitur" },
        { label: "Stock Opname", href: "#fitur" },
        { label: "QR Menu", href: "#fitur" },
        { label: "ERP & Pembukuan", href: "#fitur" },
      ],
    },
    {
      title: "Tipe Bisnis",
      links: [
        { label: "Kafe & Resto", href: "#sesuaikan" },
        { label: "Retail", href: "#sesuaikan" },
        { label: "Barbershop & Salon", href: "#sesuaikan" },
        { label: "Franchise", href: "#sesuaikan" },
      ],
    },
    {
      title: "Sumber Daya",
      links: [
        { label: "Pusat Bantuan", href: whatsappUrl, external: true },
        { label: "Panduan Setup", href: "#fitur" },
        { label: "Blog", href: "https://godinov.id", external: true },
        { label: "Status Sistem", href: "#faq" },
      ],
    },
    {
      title: "Kontak",
      links: [
        { label: "WhatsApp Sales", href: whatsappUrl, external: true },
        { label: email, href: `mailto:${email}` },
        {
          label: "Tangerang, Indonesia",
          href: "https://www.google.com/maps/search/?api=1&query=Tangerang%2C+Indonesia",
          external: true,
        },
        { label: "Karier", href: "https://godinov.id", external: true },
      ],
    },
  ] as const;
}
