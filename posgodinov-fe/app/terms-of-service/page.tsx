import type { Metadata } from 'next'

import { LegalDocumentShell, type LegalSection } from '@/features/legal/LegalDocumentShell'

export const metadata: Metadata = {
  title: 'Ketentuan Layanan',
  description:
    'Ketentuan Layanan penggunaan platform dashboard web, aplikasi kasir POS, dan menu QR Godinov POS.',
}

const SECTIONS: LegalSection[] = [
  {
    id: 'penerimaan',
    title: 'Penerimaan Ketentuan',
    content: (
      <p>
        Ketentuan Layanan ini mengatur penggunaan seluruh produk <strong>Godinov POS</strong> yang
        disediakan oleh <strong>Godinov Indonesia</strong>, mencakup dashboard admin web (
        <code>dashboard-pos.godinov.id</code>), aplikasi kasir POS Android, aplikasi Stock Opname,
        serta layanan menu pemesanan QR. Dengan membuat akun atau menggunakan layanan kami, Anda
        setuju untuk terikat pada ketentuan ini beserta{' '}
        <a
          href="/privacy-policy"
          className="text-accent underline underline-offset-2 hover:text-accent-hover"
        >
          Kebijakan Privasi
        </a>{' '}
        kami.
      </p>
    ),
  },
  {
    id: 'ruang-lingkup-layanan',
    title: 'Ruang Lingkup Layanan',
    content: (
      <ul>
        <li>
          Manajemen bisnis multi-outlet, produk, kategori, resep/BOM bahan baku, restock, waste,
          dan stock opname.
        </li>
        <li>
          Operasional transaksi kasir POS (termasuk pencatatan offline dan sinkronisasi saat
          koneksi internet kembali tersedia), rekonsiliasi shift, retur, promo, dan pelaporan.
        </li>
        <li>
          Menu self-order QR untuk pelanggan outlet sesuai paket layanan yang aktif.
        </li>
      </ul>
    ),
  },
  {
    id: 'akun-keamanan',
    title: 'Pendaftaran & Keamanan Akun',
    content: (
      <ul>
        <li>
          Anda wajib memberikan informasi bisnis yang benar dan mutakhir saat pendaftaran, baik
          menggunakan email &amp; kata sandi maupun autentikasi Google.
        </li>
        <li>
          Anda bertanggung jawab penuh menjaga kerahasiaan kata sandi dashboard, PIN kasir, kode
          perangkat outlet, serta seluruh aktivitas yang dilakukan oleh staff di bawah akun bisnis
          Anda.
        </li>
        <li>
          Segera beri tahu kami melalui{' '}
          <a
            href="mailto:hello@godinov.id"
            className="text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            hello@godinov.id
          </a>{' '}
          jika Anda mencurigai adanya akses tidak sah pada akun Anda.
        </li>
      </ul>
    ),
  },
  {
    id: 'langganan-pembayaran',
    title: 'Paket Langganan, Kuota & Penangguhan',
    content: (
      <ul>
        <li>
          Akses fitur dan kuota (jumlah outlet, staff, penyimpanan media, atau fitur lanjutan)
          mengikuti paket langganan yang aktif pada bisnis Anda.
        </li>
        <li>
          Biaya langganan ditagihkan sesuai periode paket yang dipilih. Perubahan harga paket
          akan diberitahukan terlebih dahulu sebelum periode perpanjangan berikutnya.
        </li>
        <li>
          Kami berhak membatasi atau menangguhkan sementara akses akun (<code>SUSPENDED</code>)
          apabila terjadi keterlambatan pembayaran melewati masa tenggang atau pelanggaran berat
          terhadap ketentuan ini.
        </li>
      </ul>
    ),
  },
  {
    id: 'kepemilikan-data',
    title: 'Kepemilikan Data & Tanggung Jawab Pengguna',
    content: (
      <>
        <p>
          Seluruh data transaksi penjualan, produk, harga, stok, dan data operasional yang Anda
          masukkan ke dalam Godinov POS sepenuhnya tetap menjadi <strong>milik bisnis Anda</strong>.
        </p>
        <p>
          Anda bertanggung jawab penuh atas keakuratan penetapan harga, perhitungan pajak,
          kepatuhan izin usaha, serta keabsahan barang/jasa yang dijual melalui outlet Anda.
        </p>
      </>
    ),
  },
  {
    id: 'larangan-penggunaan',
    title: 'Penggunaan yang Dilarang',
    content: (
      <>
        <p>Saat menggunakan Godinov POS, Anda dilarang untuk:</p>
        <ul>
          <li>Menggunakan layanan untuk aktivitas melanggar hukum atau penipuan.</li>
          <li>
            Mencoba mengakses, memindai, atau menembus isolasi data milik bisnis atau outlet lain.
          </li>
          <li>
            Melakukan rekayasa balik (reverse engineering), scraping otomatis berlebihan, atau
            tindakan yang membebani stabilitas server.
          </li>
          <li>
            Menyalin, menjual kembali, atau mendistribusikan ulang sistem Godinov POS tanpa izin
            tertulis dari Godinov Indonesia.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'ketersediaan-offline',
    title: 'Ketersediaan Layanan & Mode Offline',
    content: (
      <p>
        Kami berupaya menjaga keandalan sistem, ketersediaan server, dan pencadangan data secara
        berkala. Meski demikian, layanan disediakan sebagaimana adanya (<em>as is</em>) dan tidak
        dijamin bebas gangguan 100% akibat pemeliharaan terjadwal, gangguan jaringan internet
        pengguna, gangguan penyedia pihak ketiga, atau keadaan kahar (<em>force majeure</em>). Pada
        aplikasi kasir Android, transaksi yang tercatat saat offline akan disinkronkan ke server
        saat perangkat kembali terhubung ke internet.
      </p>
    ),
  },
  {
    id: 'hki',
    title: 'Hak Kekayaan Intelektual',
    content: (
      <p>
        Nama, logo, kode sumber, desain antarmuka, dan dokumentasi Godinov POS merupakan kekayaan
        intelektual milik Godinov Indonesia yang dilindungi hukum yang berlaku. Penggunaan layanan
        tidak mengalihkan hak kepemilikan perangkat lunak kepada pengguna.
      </p>
    ),
  },
  {
    id: 'batasan-tanggung-jawab',
    title: 'Batasan Tanggung Jawab & Penghentian',
    content: (
      <>
        <p>
          Sejauh diizinkan hukum yang berlaku, Godinov Indonesia tidak bertanggung jawab atas
          kerugian tidak langsung, kehilangan keuntungan, atau gangguan bisnis yang timbul akibat
          kesalahan input pengguna, perangkat kasir rusak, atau gangguan pihak ketiga di luar
          kendali wajar kami.
        </p>
        <p>
          Anda dapat berhenti menggunakan layanan kapan saja dan mengajukan penghapusan akun
          melalui kanal kontak resmi kami.
        </p>
      </>
    ),
  },
  {
    id: 'hukum-berlaku',
    title: 'Hukum yang Berlaku & Perubahan Ketentuan',
    content: (
      <p>
        Ketentuan Layanan ini diatur dan ditafsirkan berdasarkan hukum Republik Indonesia. Setiap
        perselisihan akan diupayakan penyelesaiannya secara musyawarah terlebih dahulu. Kami dapat
        memperbarui ketentuan ini sewaktu-waktu dan mencantumkan tanggal berlaku terbaru pada
        halaman ini.
      </p>
    ),
  },
]

export default function TermsOfServicePage() {
  return (
    <LegalDocumentShell
      active="terms"
      title="Ketentuan Layanan"
      subtitle="Aturan penggunaan dashboard web, aplikasi kasir POS, dan layanan operasional Godinov POS."
      effectiveDate="30 November 2026"
      sections={SECTIONS}
    />
  )
}
