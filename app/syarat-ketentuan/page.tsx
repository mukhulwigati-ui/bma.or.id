import type { Metadata } from 'next';
import Link from 'next/link';
import PolicyDocument from '@/components/PolicyDocument';

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan | Baitul Maal Al Muttaqin',
  description:
    'Syarat dan ketentuan resmi penggunaan layanan digital Baitul Maal Al Muttaqin di bma.or.id. Pelajari hak, kewajiban pengguna, transaksi, pengelolaan program, dan perlindungan data.',
  keywords: [
    'syarat ketentuan bma',
    'syarat ketentuan bma.or.id',
    'Baitul Maal Al Muttaqin',
    'baitul maal jepara',
    'ketentuan donasi online',
    'regulasi donasi',
    'kebijakan layanan donatur',
  ],
  alternates: {
    canonical: '/syarat-ketentuan',
  },
};

const sections = [
  { id: 'pengguna', title: 'Ketentuan Pengguna', content: <>
    <ul className="list-disc space-y-2 pl-5 marker:text-[#087b65]">
      <li>Pengguna wajib menggunakan layanan sesuai tujuan yang sah dan tidak bertentangan dengan ketentuan yang berlaku.</li>
      <li>Informasi yang diberikan melalui platform harus benar, wajar, dan tidak digunakan untuk tindakan yang merugikan pihak lain.</li>
      <li>Pengguna bertanggung jawab menjaga keamanan akun, email, kata sandi, dan akses autentikasi miliknya.</li>
      <li>Nomor WhatsApp dan informasi kontak dapat digunakan untuk kebutuhan komunikasi layanan, verifikasi, dan pencatatan aktivitas.</li>
    </ul>
  </> },
  { id: 'transaksi', title: 'Layanan & Transaksi', content: <>
    <ul className="list-disc space-y-2 pl-5 marker:text-[#087b65]">
      <li>Transaksi dapat diproses melalui metode pembayaran yang tersedia pada sistem.</li>
      <li>Status pembayaran mengikuti hasil verifikasi sistem dan penyedia layanan pembayaran yang digunakan.</li>
      <li>Nominal minimal, metode pembayaran, dan ketentuan teknis lainnya dapat disesuaikan berdasarkan kebutuhan operasional.</li>
      <li>Transaksi yang telah dinyatakan berhasil akan tercatat sebagai transaksi pada program yang dipilih pengguna.</li>
    </ul>
    <aside className="rounded-xl bg-[#edf8f3] p-4"><h3 className="font-bold">Ketentuan Transaksi</h3><p>Untuk ketentuan mengenai pembatalan atau pengembalian transaksi, silakan membaca Kebijakan Pengembalian Dana.</p><Link href="/refund-policy" className="inline-block py-2 font-semibold text-[#076852] print:hidden">Lihat kebijakan refund</Link></aside>
  </> },
  { id: 'platform', title: 'Pengelolaan Platform', content: <>
    <p>Baitul Maal Al Muttaqin berhak mengelola, memperbarui, menambah, mengurangi, atau menyesuaikan fitur layanan, program, tampilan, maupun mekanisme teknis berdasarkan kebutuhan operasional dan pengembangan platform.</p>
    <p>Pengelolaan program dilakukan dengan mempertimbangkan tujuan program, kebutuhan penerima manfaat, ketersediaan dana, kemampuan operasional, dan prioritas kemaslahatan.</p>
  </> },
  { id: 'data', title: 'Perlindungan Data', content: <>
    <p>Kami berupaya menjaga data pribadi pengguna, termasuk nama, email, nomor kontak, serta informasi aktivitas dan transaksi yang tersimpan dalam sistem.</p>
    <p>Data tidak diperjualbelikan untuk kepentingan komersial pihak lain. Namun, data tertentu dapat diproses oleh penyedia layanan teknologi yang diperlukan untuk menjalankan autentikasi, pembayaran, penyimpanan, keamanan, atau fungsi operasional platform.</p>
    <Link href="/kebijakan-privasi" className="block py-2 font-semibold text-[#076852] print:hidden">Baca Kebijakan Privasi</Link>
  </> },
  { id: 'perubahan', title: 'Perubahan Ketentuan', content: <>
    <p>Syarat dan Ketentuan ini dapat diperbarui dari waktu ke waktu untuk menyesuaikan perkembangan layanan, operasional, teknologi, maupun kebutuhan organisasi.</p>
    <p>Versi terbaru yang ditampilkan pada halaman ini menjadi rujukan ketentuan penggunaan layanan bma.or.id.</p>
  </> },
];

export default function SyaratKetentuanPage() {
  return <PolicyDocument
    title="Syarat dan Ketentuan"
    summary="Ketentuan penggunaan layanan digital Baitul Maal Al Muttaqin untuk menjaga transparansi, keamanan, dan kenyamanan seluruh pengguna."
    introduction={<>
      <p>Selamat datang di platform digital resmi Baitul Maal Al Muttaqin. Dengan mengakses, menggunakan, atau melakukan transaksi melalui bma.or.id, Anda dianggap telah membaca dan memahami ketentuan yang berlaku.</p>
      <p>Ketentuan ini dibuat untuk membantu menjaga penggunaan layanan secara tertib, aman, transparan, dan sesuai dengan tujuan sosial serta kemaslahatan yang dijalankan oleh Baitul Maal Al Muttaqin.</p>
    </>}
    sections={sections}
    contact="Hubungi tim Baitul Maal Al Muttaqin apabila Anda membutuhkan informasi mengenai ketentuan penggunaan, transaksi, atau layanan digital kami."
  />;
}
