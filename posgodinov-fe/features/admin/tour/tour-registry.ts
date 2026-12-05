import type { TourStep } from '@/components/ui/spotlight-tour'

export const ADMIN_SHELL_TOUR_STEPS: TourStep[] = [
  {
    id: 'outlet-switcher',
    target: 'outlet-switcher',
    area: 'header',
    title: 'Pemilih Outlet Aktif',
    description:
      'Gunakan dropdown ini untuk berpindah cabang outlet. Seluruh data produk, staf, stok, dan laporan mengikuti outlet aktif.',
  },
  {
    id: 'sidebar-collapse',
    target: 'sidebar-collapse',
    area: 'sidebar',
    title: 'Perkecil / Perluas Sidebar',
    description:
      'Ubah tampilan sidebar menjadi rail ikon ringkas atau panel penuh agar ruang kerja tabel lebih lega.',
  },
  {
    id: 'nav-dashboard',
    target: 'nav-dashboard',
    area: 'sidebar',
    title: 'Dashboard Ringkasan',
    description:
      'Pantau omzet harian, grafik pembayaran, produk terlaris, selisih shift kasir, dan peringatan stok kritis.',
  },
  {
    id: 'nav-outlets',
    target: 'nav-outlets',
    area: 'sidebar',
    title: 'Outlet, QR Meja & Info Pemasangan',
    description:
      'Kelola cabang, domain menu self-order, generator QR meja, serta unduh APK POS Android beserta kredensial penautan.',
  },
  {
    id: 'nav-staff',
    target: 'nav-staff',
    area: 'sidebar',
    title: 'Staf & PIN Kasir',
    description:
      'Daftarkan kasir/supervisor beserta PIN 4–6 digit, atur hak otorisasi, arsipkan, atau pindahkan antar-outlet.',
  },
  {
    id: 'nav-categories',
    target: 'nav-categories',
    area: 'sidebar',
    title: 'Kategori Menu',
    description:
      'Kelompokkan produk per tab di layar kasir Android & menu self-order (mendukung tambah satuan maupun massal).',
  },
  {
    id: 'nav-products',
    target: 'nav-products',
    area: 'sidebar',
    title: 'Katalog Produk & Resep (BOM)',
    description:
      'Kelola harga jual, foto menu, dan penyusun resep bahan baku agar stok gudang otomatis terpotong setiap transaksi.',
  },
  {
    id: 'nav-products-import',
    target: 'nav-products-import',
    area: 'sidebar',
    title: 'Impor Produk Massal',
    description:
      'Salin dan tempel daftar menu dari CSV/spreadsheet untuk memasukkan puluhan produk sekaligus.',
  },
  {
    id: 'nav-promos',
    target: 'nav-promos',
    area: 'sidebar',
    title: 'Mesin Promo & Kupon',
    description:
      'Buat kode voucher, diskon otomatis produk/kategori, promo beli X gratis Y, dan combo (paket Pro & Enterprise).',
  },
  {
    id: 'nav-promo-packages',
    target: 'nav-promo-packages',
    area: 'sidebar',
    title: 'Paket Bundling Menu',
    description:
      'Rangkai beberapa menu menjadi satu harga paket dengan pemotongan stok bahan baku komponen otomatis.',
  },
  {
    id: 'nav-inventory',
    target: 'nav-inventory',
    area: 'sidebar',
    title: 'Inventaris Bahan Baku',
    description:
      'Pantau stok kemasan utuh vs eceran, konversi satuan dual-stock, dan HPP rata-rata tiap bahan.',
  },
  {
    id: 'nav-restock',
    target: 'nav-restock',
    area: 'sidebar',
    title: 'Catat Pembelian (Restock)',
    description:
      'Input pembelian stok baru dari pemasok; sistem otomatis memperbarui stok dan moving-average HPP.',
  },
  {
    id: 'nav-waste',
    target: 'nav-waste',
    area: 'sidebar',
    title: 'Catat Bahan Terbuang (Waste)',
    description:
      'Catat bahan rusak/kedaluwarsa agar selisih pemakaian tetap tercatat rapi tanpa mengacaukan laporan kasir.',
  },
  {
    id: 'nav-opname',
    target: 'nav-opname',
    area: 'sidebar',
    title: 'Stock Opname Kolaboratif (Blind SO)',
    description:
      'Terbitkan form audit fisik ke staf outlet, tinjau perbandingan hitungan per staf, dan setujui penyesuaian stok.',
  },
  {
    id: 'nav-reports',
    target: 'nav-reports',
    area: 'sidebar',
    title: 'Laporan Transaksi Penjualan',
    description:
      'Telusuri riwayat struk, rincian item, promo terpakai, serta catatan pembatalan per rentang tanggal.',
  },
  {
    id: 'nav-reports-shift',
    target: 'nav-reports-shift',
    area: 'sidebar',
    title: 'Rekonsiliasi Shift Kasir',
    description:
      'Bandingkan setoran kas/EDC/QRIS kasir vs ekspektasi sistem dan review kejadian void/retur/override.',
  },
  {
    id: 'nav-reports-bookkeeping',
    target: 'nav-reports-bookkeeping',
    area: 'sidebar',
    title: 'Pembukuan & Laba Rugi',
    description:
      'Rekap penjualan kotor, diskon, estimasi HPP, belanja restock, waste, dan ekspor jurnal harian ke Excel.',
  },
  {
    id: 'nav-reports-restock',
    target: 'nav-reports-restock',
    area: 'sidebar',
    title: 'Laporan Riwayat Restock',
    description:
      'Audit riwayat pembelian stok bahan baku beserta pemasok dan total nilai belanjanya.',
  },
  {
    id: 'nav-reports-waste',
    target: 'nav-reports-waste',
    area: 'sidebar',
    title: 'Laporan Riwayat Waste',
    description:
      'Tinjau histori pencatatan bahan baku terbuang beserta alasan kerusakannya.',
  },
  {
    id: 'nav-settings-receipt',
    target: 'nav-settings-receipt',
    area: 'sidebar',
    title: 'Pengaturan Desain Struk',
    description:
      'Atur prefix kode transaksi, logo, header/footer, dan tampilan struk thermal per outlet.',
  },
  {
    id: 'nav-app-download',
    target: 'nav-app-download',
    area: 'sidebar',
    title: 'Unduh Aplikasi Android',
    description:
      'Buka halaman unduhan APK godinov [POS] untuk kasir dan godinov [SO] untuk stock opname.',
  },
  {
    id: 'header-tour',
    target: 'header-tour',
    area: 'header',
    title: 'Panduan Interaktif Kapan Saja',
    description:
      'Klik ikon kompas ini di halaman mana pun untuk mengulang panduan spotlight halaman atau navigasi utama.',
  },
  {
    id: 'header-subscription',
    target: 'header-subscription',
    area: 'header',
    title: 'Paket Langganan & Kuota',
    description:
      'Cek sisa kuota outlet/produk atau upgrade ke paket Pro/Enterprise dengan aktivasi instan.',
  },
  {
    id: 'header-logout',
    target: 'header-logout',
    area: 'header',
    title: 'Keluar dari Akun',
    description:
      'Gunakan tombol ini untuk mengakhiri sesi admin dengan aman saat berganti perangkat atau akun.',
  },
  {
    id: 'cs-widget',
    target: 'cs-widget',
    area: 'main',
    title: 'Bantuan & Layanan Pelanggan',
    description:
      'Butuh bantuan kendala teknis? Klik tombol mengambang ini untuk langsung menghubungi tim dukungan Godinov.',
  },
]

export type RouteTourEntry = {
  tourKey: string
  steps: TourStep[]
}

const ROUTE_TOURS: { match: (pathname: string) => boolean; entry: RouteTourEntry }[] = [
  {
    match: (p) => p === '/admin',
    entry: {
      tourKey: 'page:dashboard',
      steps: [
        {
          id: 'dashboard-metrics',
          target: 'dashboard-metrics',
          area: 'main',
          title: 'Ringkasan KPI Bisnis',
          description:
            'Menampilkan total omzet, jumlah transaksi, nilai aset bahan baku, dan pengingat selisih opname negatif.',
        },
        {
          id: 'dashboard-date-range',
          target: 'dashboard-date-range',
          area: 'main',
          title: 'Filter Rentang Tanggal',
          description:
            'Pilih preset cepat (Hari Ini, 7 Hari, 30 Hari) atau rentang kustom (hingga 30 hari di Gratis, tanpa batas di Pro).',
        },
        {
          id: 'dashboard-charts',
          target: 'dashboard-charts',
          area: 'main',
          title: 'Visualisasi Metode Bayar & Stok',
          description:
            'Analisis porsi Cash/QRIS/EDC, penjualan per kategori menu, serta kondisi kesehatan stok gudang.',
        },
        {
          id: 'dashboard-top-products',
          target: 'dashboard-top-products',
          area: 'main',
          title: 'Produk Terlaris',
          description: 'Daftar menu dengan jumlah penjualan tertinggi pada periode yang dipilih.',
        },
        {
          id: 'dashboard-cashier-discrepancy',
          target: 'dashboard-cashier-discrepancy',
          area: 'main',
          title: 'Deteksi Selisih Kasir',
          description:
            'Memantau kasir dengan selisih laci tutup shift untuk segera ditindaklanjuti di Rekonsiliasi Shift.',
        },
        {
          id: 'dashboard-critical-items',
          target: 'dashboard-critical-items',
          area: 'main',
          title: 'Pemeriksaan Inventori & Selisih',
          description:
            'Sorotan bahan baku dengan stok menipis/minus, hasil opname minus, dan waste terbaru.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/outlets',
    entry: {
      tourKey: 'page:outlets',
      steps: [
        {
          id: 'outlets-add-btn',
          target: 'outlets-add-btn',
          area: 'main',
          title: 'Tambah Cabang Outlet Baru',
          description: 'Klik di sini untuk mendaftarkan cabang tambahan sesuai kuota paket langganan.',
        },
        {
          id: 'outlets-subdomain-banner',
          target: 'outlets-subdomain-banner',
          area: 'main',
          title: 'Domain Menu Self-Order Pelanggan',
          description:
            'Tetapkan subdomain unik toko Anda (mis. kopinusantara.menu.pos.godinov.id) agar QR meja aktif.',
        },
        {
          id: 'outlets-table',
          target: 'outlets-table',
          area: 'main',
          title: 'Daftar Outlet & Serial Tenant',
          description:
            'Berisi ID Outlet dan Serial Tenant untuk verifikasi perangkat kasir serta akses menu cepat di kolom Aksi.',
        },
        {
          id: 'outlet-row-tables-btn',
          target: 'outlet-row-tables-btn',
          area: 'main',
          title: 'Kelola QR Meja & Takeaway',
          description:
            'Buat nomor meja massal, unduh PNG QR Code, cetak kartu QR meja, dan atur opsi Bayar di Kasir.',
        },
        {
          id: 'outlet-row-provisioning-btn',
          target: 'outlet-row-provisioning-btn',
          area: 'main',
          title: 'Info Pemasangan Android POS & SO',
          description:
            'Buka halaman ini untuk mengunduh APK kasir/opname dan menyalin kredensial penautan tablet Android.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/outlets/new',
    entry: {
      tourKey: 'page:outlets-new',
      steps: [
        {
          id: 'outlet-form-card',
          target: 'outlet-form-card',
          area: 'main',
          title: 'Formulir Cabang Baru',
          description:
            'Isi nama dan alamat outlet baru. Setelah disimpan, Anda akan diarahkan ke info pemasangan tabletnya.',
        },
      ],
    },
  },
  {
    match: (p) => /^\/admin\/outlets\/[^/]+\/provisioning$/.test(p),
    entry: {
      tourKey: 'page:outlet-provisioning',
      steps: [
        {
          id: 'provisioning-credentials',
          target: 'provisioning-credentials',
          area: 'main',
          title: 'Salin Kredensial Perangkat',
          description:
            'Salin Serial Business dan Serial Outlet ini saat menautkan tablet Android POS atau Stock Opname.',
        },
        {
          id: 'provisioning-apk-downloads',
          target: 'provisioning-apk-downloads',
          area: 'main',
          title: 'Unduh APK Kasir & Stock Opname',
          description:
            'Unduh installer aplikasi Android POS Kasir dan aplikasi Stock Opname langsung ke perangkat Android 7.0+.',
        },
      ],
    },
  },
  {
    match: (p) => /^\/admin\/outlets\/[^/]+\/tables$/.test(p),
    entry: {
      tourKey: 'page:outlet-tables',
      steps: [
        {
          id: 'tables-print-all-btn',
          target: 'tables-print-all-btn',
          area: 'main',
          title: 'Cetak Semua Kartu QR Meja',
          description: 'Mencetak seluruh kartu QR meja dan takeaway dengan tata letak siap potong.',
        },
        {
          id: 'tables-subdomain-banner',
          target: 'tables-subdomain-banner',
          area: 'main',
          title: 'Pastikan Subdomain Menu Aktif',
          description: 'Tautan QR meja menggunakan subdomain menu ini sebagai alamat web pemesanan pelanggan.',
        },
        {
          id: 'tables-pay-cashier-switch',
          target: 'tables-pay-cashier-switch',
          area: 'main',
          title: 'Opsi Bayar di Kasir',
          description:
            'Jika aktif, pelanggan QR bisa memilih bayar tunai di kasir selain pembayaran QRIS instan.',
        },
        {
          id: 'tables-bulk-generator',
          target: 'tables-bulk-generator',
          area: 'main',
          title: 'Generator Meja Massal',
          description:
            'Buat puluhan meja sekaligus (mis. M01–M20) lengkap dengan kode verifikasi anti-manipulasi nomor meja.',
        },
        {
          id: 'tables-single-form',
          target: 'tables-single-form',
          area: 'main',
          title: 'Tambah Meja Satuan / VIP',
          description: 'Gunakan form ini untuk menambahkan kode meja khusus seperti VIP1 atau OUTDOOR.',
        },
        {
          id: 'tables-takeaway-qr',
          target: 'tables-takeaway-qr',
          area: 'main',
          title: 'QR Takeaway Umum',
          description: 'Tempel QR ini di meja kasir/dinding untuk pelanggan yang memesan bawa pulang (tanpa meja).',
        },
        {
          id: 'tables-grid-card',
          target: 'tables-grid-card',
          area: 'main',
          title: 'Kartu QR Tiap Meja',
          description:
            'Nonaktifkan sementara meja lewat switch, salin URL, unduh PNG resolusi tinggi, atau hapus meja.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/staff',
    entry: {
      tourKey: 'page:staff',
      steps: [
        {
          id: 'staff-add-btn',
          target: 'staff-add-btn',
          area: 'main',
          title: 'Daftarkan Staff Baru',
          description: 'Tambahkan akun kasir, supervisor, atau admin gudang lengkap dengan PIN login POS.',
        },
        {
          id: 'staff-archived-btn',
          target: 'staff-archived-btn',
          area: 'main',
          title: 'Arsip Staff Non-Aktif',
          description: 'Lihat staff yang dinonaktifkan dan aktifkan kembali sewaktu-waktu tanpa daftar ulang.',
        },
        {
          id: 'staff-table',
          target: 'staff-table',
          area: 'main',
          title: 'Daftar Staff Outlet Aktif',
          description: 'Menampilkan ID login kasir, peran, izin otorisasi khusus, status aktif, dan aksi cepat.',
        },
        {
          id: 'staff-row-status-switch',
          target: 'staff-row-status-switch',
          area: 'main',
          title: 'Toggle Aktif / Arsipkan Cepat',
          description: 'Matikan switch ini untuk mencabut akses login POS staff dan memindahkannya ke arsip.',
        },
        {
          id: 'staff-row-transfer-btn',
          target: 'staff-row-transfer-btn',
          area: 'main',
          title: 'Mutasi Antar Outlet',
          description: 'Pindahkan penugasan staff ke cabang outlet lain (fitur paket Pro & Enterprise).',
        },
        {
          id: 'staff-row-edit-btn',
          target: 'staff-row-edit-btn',
          area: 'main',
          title: 'Ubah Peran & Izin Staff',
          description: 'Perbarui nama, email, role, atau hak akses otorisasi void/retur/tutup paksa shift.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/staff/new',
    entry: {
      tourKey: 'page:staff-new',
      steps: [
        {
          id: 'staff-pin-warning',
          target: 'staff-pin-warning',
          area: 'main',
          title: 'Perhatian Soal PIN Kasir',
          description: 'PIN 4–6 digit tidak dapat dilihat atau direset ulang setelah disimpan — catat sebelum simpan.',
        },
        {
          id: 'staff-role-permissions',
          target: 'staff-role-permissions',
          area: 'main',
          title: 'Peran & Hak Otorisasi POS',
          description:
            'Pilih role staf lalu sesuaikan izin otorisasi (void transaksi, retur, tutup shift paksa), atau reset ke standar role.',
        },
      ],
    },
  },
  {
    match: (p) => /^\/admin\/staff\/[^/]+\/edit$/.test(p),
    entry: {
      tourKey: 'page:staff-edit',
      steps: [
        {
          id: 'staff-edit-transfer-btn',
          target: 'staff-edit-transfer-btn',
          area: 'main',
          title: 'Pindahkan Staff ke Cabang Lain',
          description: 'Klik tombol ini untuk memindahkan akun staff ke outlet tujuan dalam bisnis Anda.',
        },
        {
          id: 'staff-role-permissions',
          target: 'staff-role-permissions',
          area: 'main',
          title: 'Ubah Role & Izin Otorisasi',
          description: 'Sesuaikan peran, izin operasional kasir, serta status keaktifan akun.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/categories',
    entry: {
      tourKey: 'page:categories',
      steps: [
        {
          id: 'categories-list-area',
          target: 'categories-list-area',
          area: 'main',
          title: 'Daftar Kategori Outlet',
          description: 'Menampilkan seluruh kategori produk yang akan tampil sebagai tab di layar kasir & menu QR.',
        },
        {
          id: 'categories-single-form',
          target: 'categories-single-form',
          area: 'main',
          title: 'Tambah Kategori Satuan',
          description: 'Masukkan satu kategori baru beserta deskripsi singkatnya.',
        },
        {
          id: 'categories-bulk-form',
          target: 'categories-bulk-form',
          area: 'main',
          title: 'Tambah Banyak Kategori Sekaligus',
          description: 'Ketik satu nama kategori per baris untuk menambahkan banyak kategori dalam satu kali simpan.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/products',
    entry: {
      tourKey: 'page:products',
      steps: [
        {
          id: 'products-import-btn',
          target: 'products-import-btn',
          area: 'main',
          title: 'Impor Massal via CSV',
          description: 'Masukkan banyak menu sekaligus dari teks CSV atau spreadsheet tanpa input satu per satu.',
        },
        {
          id: 'products-add-btn',
          target: 'products-add-btn',
          area: 'main',
          title: 'Tambah Produk & Resep',
          description: 'Buat produk baru lengkap dengan foto, harga jual, kategori, dan resep bahan baku (BOM).',
        },
        {
          id: 'products-table',
          target: 'products-table',
          area: 'main',
          title: 'Katalog Produk, HPP & Margin',
          description:
            'Menampilkan harga jual vs HPP resep. Jika harga jual lebih rendah dari HPP, sistem memberi tanda peringatan.',
        },
        {
          id: 'product-row-edit-btn',
          target: 'product-row-edit-btn',
          area: 'main',
          title: 'Ubah Produk & Resep',
          description: 'Perbarui harga jual, gambar, kategori, atau komposisi bahan baku menu ini.',
        },
        {
          id: 'product-row-delete-btn',
          target: 'product-row-delete-btn',
          area: 'main',
          title: 'Hapus Produk',
          description: 'Hapus menu dari daftar jual outlet (dengan konfirmasi terlebih dahulu).',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/products/new' || /^\/admin\/products\/[^/]+\/edit$/.test(p),
    entry: {
      tourKey: 'page:product-form',
      steps: [
        {
          id: 'product-info-card',
          target: 'product-info-card',
          area: 'main',
          title: 'Informasi Dasar & Foto Menu',
          description: 'Isi nama menu, SKU, kategori, harga jual, dan unggah foto menu (tampil di kasir & QR menu).',
        },
        {
          id: 'product-bom-builder',
          target: 'product-bom-builder',
          area: 'main',
          title: 'Penyusun Resep (BOM)',
          description:
            'Tautkan bahan baku dan takarannya agar stok otomatis terpotong saat kasir menjual menu ini.',
        },
        {
          id: 'product-bom-add-btn',
          target: 'product-bom-add-btn',
          area: 'main',
          title: 'Tambah Baris Bahan Baku',
          description: 'Klik untuk menambahkan lebih banyak komponen bahan ke dalam resep satu menu.',
        },
        {
          id: 'product-hpp-summary',
          target: 'product-hpp-summary',
          area: 'main',
          title: 'Kalkulator HPP & Margin Otomatis',
          description:
            'Menghitung total modal resep dan estimasi margin keuntungan secara langsung sebelum Anda menyimpan.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/products/import',
    entry: {
      tourKey: 'page:products-import',
      steps: [
        {
          id: 'import-template-card',
          target: 'import-template-card',
          area: 'main',
          title: 'Unduh Template Excel',
          description:
            'Pilih Produk, Kategori, atau Bahan Baku, lalu unduh template .xlsx berisi header dan dua baris contoh.',
        },
        {
          id: 'import-upload-card',
          target: 'import-upload-card',
          area: 'main',
          title: 'Upload & Preview',
          description:
            'Tarik file Excel/CSV atau tempel data. Sistem memvalidasi setiap baris sebelum impor.',
        },
        {
          id: 'import-preview-card',
          target: 'import-preview-card',
          area: 'main',
          title: 'Periksa Hasil Validasi',
          description:
            'Baris hijau siap diimpor; baris merah menampilkan alasan yang harus diperbaiki.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/promos',
    entry: {
      tourKey: 'page:promos',
      steps: [
        {
          id: 'promos-plan-banner',
          target: 'promos-plan-banner',
          area: 'main',
          title: 'Akses Paket Mesin Promo',
          description: 'Mesin Promo otomatis tersedia mulai paket Pro & Enterprise. Upgrade kapan saja dari banner ini.',
        },
        {
          id: 'promos-create-btn',
          target: 'promos-create-btn',
          area: 'main',
          title: 'Buat Promo atau Voucher Baru',
          description: 'Buka formulir untuk membuat kode kupon, diskon kategori/produk, beli X gratis Y, atau combo.',
        },
        {
          id: 'promos-filters',
          target: 'promos-filters',
          area: 'main',
          title: 'Filter Pencarian, Outlet, Tipe & Status',
          description: 'Saring daftar promo aktif, nonaktif, atau kuota habis dengan cepat.',
        },
        {
          id: 'promos-table',
          target: 'promos-table',
          area: 'main',
          title: 'Daftar Promo & Kontrol Cepat',
          description: 'Aktifkan/nonaktifkan promo lewat switch, tinjau riwayat revisi, ubah aturan, atau hapus promo.',
        },
        {
          id: 'promo-row-revisions-btn',
          target: 'promo-row-revisions-btn',
          area: 'main',
          title: 'Riwayat Revisi Aturan Promo',
          description: 'Audit setiap perubahan nilai diskon, kuota, dan jadwal promo oleh tim Anda.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/promo-packages',
    entry: {
      tourKey: 'page:promo-packages',
      steps: [
        {
          id: 'packages-plan-banner',
          target: 'packages-plan-banner',
          area: 'main',
          title: 'Fitur Paket Bundling (Pro/Enterprise)',
          description: 'Bundling menu tersedia untuk paket Pro & Enterprise.',
        },
        {
          id: 'packages-create-btn',
          target: 'packages-create-btn',
          area: 'main',
          title: 'Buat Paket Bundling Baru',
          description: 'Gabungkan beberapa produk dengan harga paket khusus dan jadwal berlaku tertentu.',
        },
        {
          id: 'packages-filters',
          target: 'packages-filters',
          area: 'main',
          title: 'Filter Paket Bundling',
          description: 'Cari nama paket dan saring berdasarkan cabang outlet maupun status keaktifan.',
        },
        {
          id: 'packages-table',
          target: 'packages-table',
          area: 'main',
          title: 'Daftar Paket & Switch Aktivasi',
          description: 'Kelola status aktif paket, lihat riwayat revisi, ubah komposisi menu, atau hapus paket.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory',
    entry: {
      tourKey: 'page:inventory',
      steps: [
        {
          id: 'inventory-add-btn',
          target: 'inventory-add-btn',
          area: 'main',
          title: 'Tambah Bahan Baku Baru',
          description: 'Daftarkan bahan baku baru beserta rasio kemasan (mis. 1 dus = 1.000 gram) dan HPP awal.',
        },
        {
          id: 'inventory-table',
          target: 'inventory-table',
          area: 'main',
          title: 'Pemantauan Stok Kemasan vs Eceran',
          description:
            'Pantau jumlah kemasan utuh, eceran terbuka, total stok (dengan peringatan stok minus), dan HPP/unit.',
        },
        {
          id: 'inventory-row-edit-btn',
          target: 'inventory-row-edit-btn',
          area: 'main',
          title: 'Ubah Master Bahan Baku',
          description: 'Perbarui nama, SKU, atau konversi kemasan bahan baku (penyesuaian jumlah stok via Restock/SO).',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory/new' || /^\/admin\/inventory\/[^/]+\/edit$/.test(p),
    entry: {
      tourKey: 'page:inventory-form',
      steps: [
        {
          id: 'material-basic-info',
          target: 'material-basic-info',
          area: 'main',
          title: 'Identitas & Konversi Kemasan',
          description: 'Atur satuan dasar (gram/ml/pcs) serta opsional satuan kemasan beli agar input stok lebih cepat.',
        },
        {
          id: 'material-stock-tabs',
          target: 'material-stock-tabs',
          area: 'main',
          title: 'Tab Mode Input Stok Awal',
          description:
            'Pilih mengisi stok awal berdasarkan jumlah kemasan utuh + eceran, atau langsung total satuan dasar.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory/restock',
    entry: {
      tourKey: 'page:inventory-restock',
      steps: [
        {
          id: 'restock-recommendations-panel',
          target: 'restock-recommendations-panel',
          area: 'main',
          title: 'Rekomendasi Restock & Daftar Belanja PDF',
          description:
            'Lihat saran jumlah kemasan restock dari shift tertutup, cetak Daftar Belanja PDF A4, atau masukkan langsung ke form.',
        },
        {
          id: 'restock-add-row-btn',
          target: 'restock-add-row-btn',
          area: 'main',
          title: 'Tambah Baris Pembelian',
          description: 'Catat banyak item pembelian bahan baku sekaligus dalam satu nota pemasok.',
        },
        {
          id: 'restock-rows-area',
          target: 'restock-rows-area',
          area: 'main',
          title: 'Input Bahan, Satuan & Harga Beli',
          description:
            'Pilih satuan kemasan atau dasar; sistem otomatis menghitung ulang rata-rata HPP bahan baku.',
        },
        {
          id: 'restock-submit-btn',
          target: 'restock-submit-btn',
          area: 'main',
          title: 'Simpan Catatan Restock',
          description: 'Klik untuk menambahkan stok gudang dan mencatatnya ke Laporan Restock.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory/waste',
    entry: {
      tourKey: 'page:inventory-waste',
      steps: [
        {
          id: 'waste-add-row-btn',
          target: 'waste-add-row-btn',
          area: 'main',
          title: 'Tambah Baris Waste',
          description: 'Catat beberapa bahan baku terbuang atau kedaluwarsa dalam satu kali input.',
        },
        {
          id: 'waste-rows-area',
          target: 'waste-rows-area',
          area: 'main',
          title: 'Jumlah & Alasan Terbuang',
          description: 'Masukkan jumlah (tidak melebihi stok tersedia) dan alasan wajib untuk jejak audit.',
        },
        {
          id: 'waste-submit-btn',
          target: 'waste-submit-btn',
          area: 'main',
          title: 'Simpan Pencatatan Waste',
          description: 'Mengurangi stok bahan baku dan mencatatnya ke Laporan Waste.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory/opname',
    entry: {
      tourKey: 'page:opname',
      steps: [
        {
          id: 'opname-create-btn',
          target: 'opname-create-btn',
          area: 'main',
          title: 'Buat Form Stock Opname (SO)',
          description: 'Mulai jadwal audit stok baru (penuh semua bahan, per kategori, atau pilih manual).',
        },
        {
          id: 'opname-status-tabs',
          target: 'opname-status-tabs',
          area: 'main',
          title: 'Tab Filter Status Audit SO',
          description:
            'Pindah antar tab Semua, Draft, Sedang Dihitung, Menunggu Review Owner, dan Selesai.',
        },
        {
          id: 'opname-table',
          target: 'opname-table',
          area: 'main',
          title: 'Daftar Form & Progres Hitung Fisik',
          description: 'Pantau progres penghitungan staf outlet, terbitkan form Draft, atau buka rincian hasil SO.',
        },
        {
          id: 'opname-row-publish-btn',
          target: 'opname-row-publish-btn',
          area: 'main',
          title: 'Terbitkan Langsung Form Draft',
          description: 'Kirim form berstatus Draft ke aplikasi Stock Opname staf agar bisa mulai dihitung.',
        },
        {
          id: 'opname-row-detail-btn',
          target: 'opname-row-detail-btn',
          area: 'main',
          title: 'Tinjau Detail & Setujui Selisih',
          description: 'Buka rincian form untuk menutup penghitungan, melihat flag fraud, atau menyetujui stok.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/inventory/opname/new',
    entry: {
      tourKey: 'page:opname-new',
      steps: [
        {
          id: 'opname-new-scope-cards',
          target: 'opname-new-scope-cards',
          area: 'main',
          title: 'Pilih Cakupan Audit (Scope)',
          description:
            'Audit seluruh bahan baku sekaligus, saring otomatis berdasarkan kategori produk, atau centang manual.',
        },
        {
          id: 'opname-new-checklist',
          target: 'opname-new-checklist',
          area: 'main',
          title: 'Daftar Bahan Terpilih & Pencarian',
          description: 'Gunakan tombol Pilih Semua, Kosongkan, atau kolom cari untuk memverifikasi daftar bahan.',
        },
        {
          id: 'opname-new-actions',
          target: 'opname-new-actions',
          area: 'main',
          title: 'Simpan Draft atau Langsung Terbitkan',
          description:
            'Simpan sebagai Draft untuk disiapkan dulu, atau Langsung Terbitkan ke perangkat Stock Opname staf.',
        },
      ],
    },
  },
  {
    match: (p) => /^\/admin\/inventory\/opname\/[^/]+$/.test(p),
    entry: {
      tourKey: 'page:opname-detail',
      steps: [
        {
          id: 'opname-detail-header-action',
          target: 'opname-detail-header-action',
          area: 'main',
          title: 'Aksi Fase Form Opname',
          description:
            'Di fase Draft terbitkan form ke staf; di fase Aktif tutup form untuk menghitung selisih akhir.',
        },
        {
          id: 'opname-detail-progress',
          target: 'opname-detail-progress',
          area: 'main',
          title: 'Progres Hitung Staf Real-Time',
          description: 'Pantau berapa banyak bahan yang sudah dihitung fisik serta jumlah staf yang terlibat.',
        },
        {
          id: 'opname-detail-kpis',
          target: 'opname-detail-kpis',
          area: 'main',
          title: 'Ringkasan Selisih & Flag Fraud',
          description:
            'Sorotan bahan berselisih, flag kecurigaan (>10% atau >Rp 50.000), dan total nilai selisih.',
        },
        {
          id: 'opname-detail-tabs',
          target: 'opname-detail-tabs',
          area: 'main',
          title: 'Tab Lembar Final, Per Staf & Riwayat Recount',
          description:
            'Buka masing-masing tab untuk membandingkan hasil hitungan per kasir atau histori hitung ulang.',
        },
        {
          id: 'opname-detail-decision-actions',
          target: 'opname-detail-decision-actions',
          area: 'main',
          title: 'Keputusan Akhir Owner',
          description:
            'Setujui untuk menyesuaikan stok gudang, minta Hitung Ulang (Recount), atau Tolak tanpa ubah stok.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/transactions',
    entry: {
      tourKey: 'page:report-tx',
      steps: [
        {
          id: 'report-tx-date-picker',
          target: 'report-tx-date-picker',
          area: 'main',
          title: 'Pilih Rentang Tanggal Laporan',
          description:
            'Pilih periode transaksi (hingga 30 hari untuk Gratis, tanpa batas untuk Pro) menggunakan preset cepat atau kalender.',
        },
        {
          id: 'report-tx-table',
          target: 'report-tx-table',
          area: 'main',
          title: 'Klik Baris untuk Rincian Struk',
          description:
            'Klik baris transaksi mana pun untuk membuka detail item terjual, paket bundling, promo, dan catatan batal.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/shift-reconciliation',
    entry: {
      tourKey: 'page:report-shift',
      steps: [
        {
          id: 'report-shift-toolbar',
          target: 'report-shift-toolbar',
          area: 'main',
          title: 'Filter Selisih Ditandai & Tanggal',
          description: 'Saring cepat hanya shift dengan selisih kas mencurigakan serta atur rentang tanggal.',
        },
        {
          id: 'report-shift-table',
          target: 'report-shift-table',
          area: 'main',
          title: 'Buka Halaman Detail & Review Shift',
          description:
            'Lihat perbandingan deklarasi kasir vs ekspektasi sistem, lalu klik Rincian untuk membuka halaman detail shift dan menyetujui/menolak void & retur.',
        },
      ],
    },
  },
  {
    match: (p) => /^\/admin\/reports\/shift-reconciliation\/[^/]+$/.test(p),
    entry: {
      tourKey: 'page:report-shift-detail',
      steps: [
        {
          id: 'shift-detail-summary',
          target: 'shift-detail-summary',
          area: 'main',
          title: 'Ringkasan Kas, EDC, QRIS & Operasional',
          description:
            'Bandingkan deklarasi kasir dengan hitungan sistem per metode pembayaran beserta saldo awal dan penjualan bersih.',
        },
        {
          id: 'shift-detail-tabs',
          target: 'shift-detail-tabs',
          area: 'main',
          title: 'Tab Audit & Peninjauan Shift',
          description:
            'Telusuri Perlu Review (Setujui/Tolak void & retur), Transaksi, Void, Struk & Audit, Waste, dan Retur.',
        },
        {
          id: 'shift-emergency-close-btn',
          target: 'shift-emergency-close-btn',
          area: 'main',
          title: 'Tutup Shift Darurat',
          description:
            'Khusus shift berstatus Sedang Berjalan: tutup shift dari server bila tablet kasir bermasalah.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/bookkeeping',
    entry: {
      tourKey: 'page:report-bookkeeping',
      steps: [
        {
          id: 'bookkeeping-toolbar',
          target: 'bookkeeping-toolbar',
          area: 'main',
          title: 'Rentang Pembukuan & Ekspor Excel',
          description:
            'Pilih rentang 30 hari hingga 1 tahun (Pro/Enterprise) dan unduh laporan pembukuan dalam format Excel (.xlsx).',
        },
        {
          id: 'bookkeeping-summary',
          target: 'bookkeeping-summary',
          area: 'main',
          title: 'Ringkasan Penjualan, Est. HPP & Laba Kotor',
          description:
            'Tinjau penjualan kotor, diskon, retur, estimasi HPP moving-average, restock, waste, dan selisih kas.',
        },
        {
          id: 'bookkeeping-ledger',
          target: 'bookkeeping-ledger',
          area: 'main',
          title: 'Jurnal Harian Pembukuan',
          description: 'Rincian pergerakan transaksi dan biaya operasional per hari pada rentang terpilih.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/restock',
    entry: {
      tourKey: 'page:report-restock',
      steps: [
        {
          id: 'report-restock-table',
          target: 'report-restock-table',
          area: 'main',
          title: 'Riwayat Pembelian Stok',
          description: 'Menampilkan waktu pembelian, nama bahan, kuantitas, harga per unit, total, dan pemasok.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/waste',
    entry: {
      tourKey: 'page:report-waste',
      steps: [
        {
          id: 'report-waste-table',
          target: 'report-waste-table',
          area: 'main',
          title: 'Riwayat Waste Bahan Baku',
          description: 'Menampilkan log pembuangan bahan baku sisi admin beserta jumlah dan alasannya.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/reports/opname',
    entry: {
      tourKey: 'page:report-opname',
      steps: [
        {
          id: 'report-opname-filter',
          target: 'report-opname-filter',
          area: 'main',
          title: 'Filter Selisih Opname > 5%',
          description: 'Saring cepat hasil penyesuaian opname yang memiliki selisih signifikan (flag fraud).',
        },
        {
          id: 'report-opname-table',
          target: 'report-opname-table',
          area: 'main',
          title: 'Tabel Audit Hasil Opname',
          description: 'Membandingkan stok sistem vs stok fisik aktual beserta nominal selisih rupiahnya.',
        },
      ],
    },
  },
  {
    match: (p) => p === '/admin/subscription',
    entry: {
      tourKey: 'page:subscription',
      steps: [
        {
          id: 'sub-current-summary',
          target: 'sub-current-summary',
          area: 'main',
          title: 'Status Paket & Sisa Kuota',
          description: 'Lihat paket aktif, masa berlaku, saldo merchant, dan batas kuota outlet/produk.',
        },
        {
          id: 'sub-billing-cycle-toggle',
          target: 'sub-billing-cycle-toggle',
          area: 'main',
          title: 'Pilih Tagihan Bulanan vs Tahunan',
          description: 'Geser ke Tahunan untuk mendapatkan harga hemat 2 bulan pada paket Pro.',
        },
        {
          id: 'sub-plan-cards',
          target: 'sub-plan-cards',
          area: 'main',
          title: 'Bandingkan & Upgrade Paket',
          description: 'Tinjau fitur lengkap tiap paket lalu klik tombol Upgrade untuk pembayaran QRIS/VA/Wallet.',
        },
      ],
    },
  },
]

export const SUB_TOURS: Record<string, TourStep[]> = {
  'rm-stock-tab-unit': [
    {
      id: 'rm-stock-tab-unit',
      target: 'material-stock-tabs',
      area: 'main',
      title: 'Mode Input Satuan Dasar',
      description:
        'Masukkan total satuan dasar langsung; sistem otomatis mengonversinya menjadi stok kemasan utuh dan eceran.',
    },
  ],
  'opname-tab-STAFF': [
    {
      id: 'opname-tab-STAFF',
      target: 'opname-detail-staff-content',
      area: 'main',
      title: 'Lembar Hitungan Per Staf (Blind SO)',
      description:
        'Tinjau hitungan fisik masing-masing staf secara individual untuk mendeteksi selisih antar penghitung.',
    },
  ],
  'opname-tab-HISTORY': [
    {
      id: 'opname-tab-HISTORY',
      target: 'opname-detail-history-content',
      area: 'main',
      title: 'Riwayat Recount Form SO',
      description: 'Menampilkan jejak form opname sebelumnya dan alasan pembukaan hitung ulang.',
    },
  ],
  'staff-archived-dialog': [
    {
      id: 'staff-archived-dialog-body',
      target: 'staff-archived-dialog-body',
      area: 'main',
      title: 'Pulihkan Staff dari Arsip',
      description: 'Klik aktifkan pada baris staff non-aktif untuk memulihkan akses loginnya di perangkat POS.',
    },
  ],
  'staff-transfer-dialog': [
    {
      id: 'staff-transfer-dialog-body',
      target: 'staff-transfer-dialog-body',
      area: 'main',
      title: 'Pilih Outlet Tujuan Mutasi',
      description: 'Tentukan cabang tujuan dan opsional ubah ID kasir bila sudah dipakai di cabang baru.',
    },
  ],
}

export function resolveRouteTour(pathname: string): RouteTourEntry | null {
  for (const item of ROUTE_TOURS) {
    if (item.match(pathname)) return item.entry
  }
  return null
}
