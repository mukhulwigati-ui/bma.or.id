import type { Metadata } from 'next';
import Link from 'next/link';
import PolicyDocument from '@/components/PolicyDocument';
import Preparation from './Preparation';

export const metadata: Metadata = {
  title: 'Kebijakan Pengembalian Dana | Baitul Maal Al Muttaqin',
  description:
    'Pelajari kebijakan pengembalian dana untuk transaksi donasi, infak, zakat, sedekah, wakaf, dan program sosial melalui Baitul Maal Al Muttaqin di bma.or.id.',
  keywords: [
    'kebijakan refund bma',
    'refund bma.or.id',
    'Baitul Maal Al Muttaqin',
    'pengembalian dana donasi',
    'refund donasi',
    'syarat refund',
    'bantuan transaksi',
    'baitul maal jepara',
  ],
  alternates: {
    canonical: '/refund-policy',
  },
};

const preparation = [
  { title: 'Bukti Pembayaran', description: 'Screenshot, bukti transfer, atau bukti pembayaran dari bank maupun aplikasi pembayaran.' },
  { title: 'Informasi Transaksi', description: 'Nomor transaksi atau invoice, nominal, tanggal pembayaran, serta program yang dituju.' },
  { title: 'Identitas Kontak', description: 'Nama dan nomor WhatsApp yang dapat dihubungi untuk proses verifikasi.' },
];

const sections = [
  { id: 'sifat-transaksi', title: 'Sifat Transaksi Donasi', content: <>
    <p>Transaksi yang telah berhasil diproses dan dikonfirmasi oleh sistem pembayaran pada umumnya bersifat final, terutama apabila dana telah masuk dalam proses penghimpunan atau penyaluran program.</p>
    <p>Hal ini berlaku untuk transaksi melalui QRIS, Virtual Account, transfer bank, maupun metode pembayaran digital lainnya yang tersedia pada platform.</p>
  </> },
  { id: 'kondisi', title: 'Kondisi Pengajuan Refund', content: <>
    <p>Pengembalian dana dapat dipertimbangkan apabila ditemukan kondisi tertentu yang dapat diverifikasi, antara lain:</p>
    <ul className="list-disc space-y-2 pl-5 marker:text-[#087b65]">
      <li>Terjadi transaksi atau pendebetan ganda akibat gangguan teknis sistem.</li>
      <li>Terjadi kesalahan nominal pembayaran yang dapat dibuktikan melalui data transaksi.</li>
      <li>Transaksi dinyatakan bermasalah oleh penyedia layanan pembayaran.</li>
      <li>Kondisi khusus lain yang berdasarkan hasil pemeriksaan dinilai layak untuk diproses.</li>
    </ul>
  </> },
  { id: 'prosedur', title: 'Prosedur Pengajuan', content: <>
    <p>Donatur yang mengalami kendala transaksi disarankan segera menghubungi tim Baitul Maal Al Muttaqin dengan menyertakan informasi yang diperlukan untuk proses pemeriksaan.</p>
    <Preparation items={preparation}/>
    <Link href="/donasi-saya" prefetch={false} className="block py-2 font-semibold text-[#076852] print:hidden">Lihat riwayat donasi</Link>
  </> },
  { id: 'waktu', title: 'Proses & Waktu Pengembalian', content: <>
    <p>Setiap permohonan akan diperiksa berdasarkan data transaksi yang tersedia. Apabila pengembalian dana disetujui, proses akan disesuaikan dengan mekanisme penyedia layanan pembayaran dan sistem perbankan yang digunakan.</p>
    <p>Waktu pengembalian dapat berbeda tergantung metode pembayaran, bank tujuan, penyedia payment gateway, serta proses verifikasi terkait.</p>
    <p className="rounded-xl bg-[#fff7e4] p-4 font-semibold text-[#684d18]">Persetujuan pengembalian dana tidak bersifat otomatis dan tetap bergantung pada hasil pemeriksaan transaksi oleh tim BMA.</p>
  </> },
];

export default function RefundPolicyPage() {
  return <PolicyDocument refund
    title="Kebijakan Pengembalian Dana"
    summary="Ketentuan pengajuan dan proses pengembalian dana atas transaksi melalui layanan digital Baitul Maal Al Muttaqin."
    introduction={<>
      <p>Terima kasih telah menyalurkan kebaikan melalui Baitul Maal Al Muttaqin. Kami berupaya menjaga prinsip amanah, transparansi, dan akuntabilitas dalam pengelolaan setiap transaksi melalui bma.or.id.</p>
      <p>Karena transaksi pada platform dapat berupa zakat, infak, sedekah, wakaf, maupun donasi program sosial, pengembalian dana hanya dapat dipertimbangkan pada kondisi tertentu setelah melalui proses verifikasi.</p>
    </>}
    sections={sections}
    contact="Jika terdapat pembayaran ganda, kesalahan nominal, atau masalah transaksi lainnya, silakan segera hubungi tim Baitul Maal Al Muttaqin."
  />;
}
