import type { Metadata } from 'next'

import { LegalDocumentShell, type LegalSection } from '@/features/legal/LegalDocumentShell'

export const metadata: Metadata = {
  title: 'Kebijakan Privasi',
  description:
    'Kebijakan Privasi Godinov POS mengenai pengumpulan, penggunaan, penyimpanan, dan perlindungan data akun serta operasional bisnis.',
}

const SECTIONS: LegalSection[] = [
  {
    id: 'ruang-lingkup',
    title: 'Identitas Pengelola & Ruang Lingkup',
    content: (
      <>
        <p>
          Kebijakan Privasi ini menjelaskan bagaimana <strong>Godinov Indonesia</strong>{' '}
          (pengelola layanan <strong>Godinov POS</strong>) mengumpulkan, menggunakan, menyimpan,
          dan melindungi data pribadi serta data operasional usaha saat Anda menggunakan portal
          dashboard web (<code>dashboard-pos.godinov.id</code>), aplikasi kasir POS Android,
          aplikasi Stock Opname, serta layanan menu self-order QR.
        </p>
        <p>
          Dengan mendaftar atau menggunakan layanan Godinov POS, Anda menyatakan telah membaca dan
          memahami kebijakan ini.
        </p>
      </>
    ),
  },
  {
    id: 'data-dikumpulkan',
    title: 'Data yang Kami Kumpulkan',
    content: (
      <>
        <p>Kami hanya mengumpulkan data yang dibutuhkan untuk mengoperasikan layanan kasir dan manajemen bisnis Anda:</p>
        <ul>
          <li>
            <strong>Data Akun &amp; Profil Bisnis:</strong> nama pemilik, alamat email bisnis,
            nomor telepon/WhatsApp, nama usaha, alamat dan informasi outlet, serta akun staff
            (nama, peran, dan PIN kasir terenkripsi).
          </li>
          <li>
            <strong>Data Autentikasi Google (Google OAuth):</strong> apabila Anda memilih masuk
            atau mendaftar menggunakan akun Google, kami hanya menerima data profil dasar berupa
            alamat email, nama tampilan, foto profil (jika tersedia), dan pengenal akun Google
            untuk autentikasi dan penautan akun. Kami <strong>tidak</strong> mengakses email
            Gmail, kontak, kalender, maupun berkas Google Drive pribadi Anda.
          </li>
          <li>
            <strong>Data Operasional POS &amp; Inventori:</strong> katalog produk, kategori,
            resep/BOM, stok bahan baku, riwayat restock &amp; waste, transaksi penjualan,
            pembayaran, retur, pembatalan (void), rekonsiliasi shift, dan sesi stock opname.
          </li>
          <li>
            <strong>Data Media &amp; Dokumen:</strong> gambar produk atau logo bisnis yang Anda
            unggah secara sukarela ke dalam sistem.
          </li>
          <li>
            <strong>Data Teknis &amp; Log Keamanan:</strong> alamat IP, jenis perangkat/browser,
            identifikasi perangkat kasir, log audit aktivitas, serta token sesi untuk mencegah
            akses tidak sah.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'penggunaan-data',
    title: 'Tujuan Penggunaan Data',
    content: (
      <ul>
        <li>
          Menyediakan fungsi autentikasi, isolasi akses antar-bisnis dan antar-outlet, serta
          sinkronisasi transaksi antara dashboard web dan perangkat kasir (termasuk mode offline).
        </li>
        <li>
          Menyusun laporan penjualan, stok, rekonsiliasi shift kasir, dan jejak audit operasional
          khusus untuk akun bisnis Anda.
        </li>
        <li>
          Memproses langganan paket layanan, penagihan, pencadangan basis data (backup), serta
          dukungan teknis saat Anda menghubungi kami.
        </li>
        <li>
          Mendeteksi, mencegah, dan menangani gangguan teknis, penyalahgunaan akun, atau insiden
          keamanan sistem.
        </li>
      </ul>
    ),
  },
  {
    id: 'google-api-limited-use',
    title: 'Kepatuhan Kebijakan Data Google API',
    content: (
      <p>
        Penggunaan dan pemindahan informasi yang diterima Godinov POS dari Google API ke aplikasi
        lain sepenuhnya mematuhi{' '}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline underline-offset-2 hover:text-accent-hover"
        >
          Google API Services User Data Policy
        </a>
        , termasuk persyaratan <em>Limited Use</em>. Data login Google hanya digunakan untuk
        autentikasi akun pada layanan Godinov POS dan tidak pernah digunakan untuk periklanan atau
        pelatihan model AI pihak ketiga.
      </p>
    ),
  },
  {
    id: 'penyimpanan-keamanan',
    title: 'Penyimpanan, Isolasi & Keamanan Data',
    content: (
      <>
        <p>Kami menerapkan perlindungan teknis dan prosedural untuk menjaga keamanan data Anda:</p>
        <ul>
          <li>
            <strong>Isolasi Basis Data Tenant:</strong> data operasional setiap bisnis disimpan
            pada basis data terpisah dengan pembatasan akses per outlet.
          </li>
          <li>
            <strong>Enkripsi:</strong> seluruh komunikasi jaringan menggunakan HTTPS/TLS, kata
            sandi disimpan menggunakan hash kriptografis (bcrypt), dan sesi autentikasi dilindungi
            token terenkripsi (PASETO).
          </li>
          <li>
            <strong>Pencadangan Berkala:</strong> basis data dicadangkan secara berkala untuk
            pemulihan bencana (disaster recovery).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'berbagi-pihak-ketiga',
    title: 'Berbagi Data dengan Pihak Ketiga',
    content: (
      <>
        <p>
          Kami <strong>tidak menjual, menyewakan, atau memperdagangkan</strong> data pribadi maupun
          data transaksi bisnis Anda kepada pihak ketiga. Data hanya diproses melalui penyedia
          infrastruktur tepercaya sebatas kebutuhan operasional layanan:
        </p>
        <ul>
          <li>
            <strong>Google OAuth:</strong> verifikasi login akun Google bila dipilih pengguna.
          </li>
          <li>
            <strong>Cloudinary:</strong> penyimpanan dan pengiriman gambar produk yang Anda unggah.
          </li>
          <li>
            <strong>Penyedia Pembayaran (Payment Gateway):</strong> pemrosesan pembayaran
            langganan dan transaksi digital.
          </li>
          <li>
            <strong>Infrastruktur Server &amp; Hosting:</strong> menjalankan aplikasi, basis data,
            dan pencadangan terenkripsi.
          </li>
        </ul>
        <p>
          Kami juga dapat mengungkapkan informasi apabila diwajibkan secara sah oleh hukum atau
          perintah resmi otoritas yang berwenang di Indonesia.
        </p>
      </>
    ),
  },
  {
    id: 'retensi-penghapusan',
    title: 'Retensi Data & Hak Pengguna',
    content: (
      <>
        <p>
          Data bisnis dan akun disimpan selama akun Anda aktif atau sepanjang diperlukan untuk
          memenuhi kewajiban layanan, pajak, dan hukum yang berlaku. Sesuai Undang-Undang
          Perlindungan Data Pribadi (UU PDP) Republik Indonesia, Anda berhak untuk:
        </p>
        <ul>
          <li>Mengakses dan memperbarui informasi profil bisnis, outlet, dan pengguna di dashboard.</li>
          <li>Meminta ekspor data operasional bisnis Anda.</li>
          <li>
            Mencabut izin masuk Google kapan saja melalui halaman{' '}
            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline underline-offset-2 hover:text-accent-hover"
            >
              Keamanan Akun Google
            </a>
            .
          </li>
          <li>
            Mengajukan permintaan penutupan akun dan penghapusan data pribadi dengan menghubungi{' '}
            <a
              href="mailto:hello@godinov.id"
              className="text-accent underline underline-offset-2 hover:text-accent-hover"
            >
              hello@godinov.id
            </a>
            . Permintaan akan diverifikasi kepemilikannya sebelum diproses.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'cookie-storage',
    title: 'Cookie & Penyimpanan Lokal Browser',
    content: (
      <p>
        Dashboard Godinov POS menggunakan <code>localStorage</code> dan <code>sessionStorage</code>{' '}
        browser semata-mata untuk menyimpan sesi masuk, pilihan outlet aktif, serta status panduan
        antarmuka (onboarding &amp; tur fitur). Kami tidak menggunakan cookie pelacakan iklan
        pihak ketiga di dalam dashboard.
      </p>
    ),
  },
  {
    id: 'perubahan-kebijakan',
    title: 'Perubahan Kebijakan Privasi',
    content: (
      <p>
        Kebijakan Privasi ini dapat diperbarui sewaktu-waktu menyesuaikan perkembangan fitur atau
        ketentuan hukum. Tanggal pembaruan terbaru selalu tercantum pada bagian atas halaman ini.
        Penggunaan layanan secara berkelanjutan setelah pembaruan berlaku menunjukkan persetujuan
        Anda terhadap versi terbaru.
      </p>
    ),
  },
]

export default function PrivacyPolicyPage() {
  return (
    <LegalDocumentShell
      active="privacy"
      title="Kebijakan Privasi"
      subtitle="Penjelasan transparan mengenai data apa yang dikumpulkan Godinov POS, bagaimana data dipakai, dan bagaimana Anda mengendalikannya."
      effectiveDate="30 November 2026"
      sections={SECTIONS}
    />
  )
}
