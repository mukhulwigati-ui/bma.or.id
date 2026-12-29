import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUp, ChevronRight, Mail, ShieldCheck } from 'lucide-react';
import PrintPolicy from './PrintPolicy';
import './policy.css';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi | Baitul Maal Al Muttaqin',
  description:
    'Kebijakan Privasi resmi Baitul Maal Al Muttaqin. Pelajari bagaimana bma.or.id mengumpulkan, menggunakan, menyimpan, dan melindungi data pribadi serta informasi transaksi pengguna.',
  keywords: [
    'kebijakan privasi bma',
    'Baitul Maal Al Muttaqin',
    'bma.or.id',
    'baitul maal jepara',
    'keamanan data donatur',
    'perlindungan data donatur',
    'privasi donasi online',
    'kebijakan privasi donasi',
  ],
  alternates: {
    canonical: '/kebijakan-privasi',
  },
};

const sections = [
  { id: 'informasi', title: 'Informasi yang Kami Kumpulkan', content: <>
    <p>Saat Anda menggunakan atau melakukan transaksi melalui platform BMA, kami dapat mengumpulkan informasi yang Anda berikan secara sukarela, antara lain:</p>
    <dl className="space-y-3">
      <div><dt className="font-semibold text-[#183e32]">Identitas Pengguna</dt><dd>Nama lengkap, nama tampilan, atau pilihan identitas anonim seperti Hamba Allah.</dd></div>
      <div><dt className="font-semibold text-[#183e32]">Informasi Kontak</dt><dd>Nomor WhatsApp, alamat email, atau data kontak lain yang digunakan untuk komunikasi dan kebutuhan layanan.</dd></div>
      <div><dt className="font-semibold text-[#183e32]">Titipan doa</dt><dd>Anda dapat memilih mengirim teks doa kepada BMA saat berdonasi. Doa baru yang dititipkan disimpan pada dokumen dengan akses terbatas dan tidak ditampilkan kepada publik melalui aplikasi atau situs. Penayangan publik doa lama untuk sementara dihentikan. Hindari mencantumkan informasi pribadi atau kontak pada doa.</dd></div>
      <div><dt className="font-semibold text-[#183e32]">Data Aktivitas & Transaksi</dt><dd>Detail transaksi, waktu transaksi, status pembayaran, program yang didukung, serta aktivitas terkait layanan digital. Bagi mitra yang mengisi data pencairan, informasi rekening yang dimasukkan juga diproses untuk pelayanan pencairan.</dd></div>
      <div><dt className="font-semibold text-[#183e32]">Perangkat dan Preferensi BMA Mobile</dt><dd>Firebase Cloud Messaging menggunakan pengenal instalasi aplikasi dan token notifikasi untuk layanan pemberitahuan. Saat mitra menghubungkan perangkat, data perangkat dikaitkan dengan akun mitra untuk pemberitahuan donasi. Pengaturan adzan, tasbih, dan preferensi penggunaan native tersimpan di perangkat; kota dan tanggal yang dipilih dikirim saat meminta jadwal sholat.</dd></div>
      <div><dt className="font-semibold text-[#183e32]">Analitik layanan web</dt><dd>BMA tidak memuat tag Google Analytics pada layanan web. Penghitungan kunjungan halaman dan tautan rujukan secara operasional tetap dapat dicatat oleh sistem BMA untuk statistik penggunaan dan pengelolaan layanan, bukan untuk pelacakan iklan melalui Google Analytics.</dd></div>
    </dl>
  </> },
  { id: 'penggunaan', title: 'Penggunaan Informasi', content: <>
    <p>Informasi yang dikumpulkan dapat digunakan untuk:</p>
    <ul className="list-disc space-y-2 pl-5 marker:text-[#087b65]">
      <li>Memproses dan mencatat transaksi donasi secara tertib.</li>
      <li>Menyediakan riwayat aktivitas dan layanan akun pengguna.</li>
      <li>Mengirimkan konfirmasi, pemberitahuan, atau informasi penting terkait transaksi.</li>
      <li>Membantu pelayanan dan penanganan kendala pengguna.</li>
      <li>Meningkatkan keamanan, kualitas, dan kinerja layanan bma.or.id.</li>
      <li>Menghasilkan statistik internal untuk evaluasi layanan dan program.</li>
    </ul>
  </> },
  { id: 'keamanan', title: 'Keamanan & Penyimpanan Data', content: <>
    <p>Kami menerapkan langkah-langkah keamanan yang wajar untuk membantu melindungi data pengguna dari akses tidak sah, perubahan, penyalahgunaan, pengungkapan, atau kehilangan.</p>
    <p>Akses terhadap data dibatasi sesuai kebutuhan operasional dan hanya diberikan kepada pihak yang memiliki kewenangan dalam pengelolaan layanan.</p>
    <p>Meskipun kami berupaya menerapkan perlindungan yang memadai, tidak ada sistem digital yang dapat menjamin keamanan absolut terhadap seluruh risiko teknologi.</p>
  </> },
  { id: 'pihak-ketiga', title: 'Pihak Ketiga', content: <>
    <p>Kami tidak menjual atau memperdagangkan data pribadi pengguna untuk kepentingan komersial pihak lain.</p>
    <p>Dalam menjalankan layanan, data tertentu dapat diproses oleh penyedia layanan teknologi yang diperlukan, seperti sistem pembayaran, penyimpanan data, autentikasi, atau layanan infrastruktur digital, sepanjang diperlukan untuk penyelenggaraan layanan.</p>
  </> },
  { id: 'hak-pengguna', title: 'Hak Pengguna', content: <>
    <p>Pengguna dapat menghubungi kami untuk meminta informasi, memperbarui data, atau memperbaiki informasi yang tidak tepat. Pemilik akun dapat mengajukan penutupan akun BMA Mobile dan penghapusan data pribadi terkait melalui <Link href="/hapus-akun" className="font-semibold text-[#076852] underline">halaman Hapus Akun BMA</Link>. Admin memproses permintaan terverifikasi paling lambat 30 hari kalender setelah verifikasi dan mengirim konfirmasi. Catatan transaksi yang wajib disimpan menurut hukum dipertahankan hanya selama diwajibkan oleh hukum.</p>
  </> },
];

export default function KebijakanPrivasiPage() {
  return <main className="bma-privacy-document">
    <article className="bg-white pb-7 text-[#183e32]">
      <div className="bg-gradient-to-b from-[#e2f6ee] to-white px-5 pt-6">
        <ShieldCheck size={34} className="mb-3 text-[#087b65]" aria-hidden="true"/>
        <h1 className="text-[25px] font-bold tracking-tight">Kebijakan Privasi</h1>
        <p className="mt-1 text-[15px] text-slate-600">Diperbarui <time dateTime="2026-12">Desember 2026</time></p>
        <PrintPolicy/>
      </div>
      <nav id="daftar-isi" aria-label="Daftar isi" className="mx-5 mt-4 scroll-mt-20 rounded-2xl border border-[#d8e9df] px-4 py-3 print:hidden">
        <h2 className="mb-1 text-lg font-bold">Daftar isi</h2>
        <ol className="divide-y divide-stone-100">
          {sections.map(({id,title},i)=><li key={id}>
            <Link href={'#'+id} prefetch={false} className="flex min-h-12 items-center gap-3 py-2 text-[15px] font-semibold text-[#076852]">
              <span aria-hidden="true" className="text-[14px]">0{i+1}</span>{title}<ChevronRight className="ml-auto shrink-0" size={17}/>
            </Link>
          </li>)}
        </ol>
      </nav>
      <div className="divide-y divide-stone-100 px-5 text-[16px] leading-7 text-slate-700">
        <div className="space-y-3 py-6">
          <p>Baitul Maal Al Muttaqin melalui aplikasi BMA Mobile dan bma.or.id berkomitmen menjaga setiap informasi pribadi yang dipercayakan kepada kami. Kebijakan ini menjelaskan cara kami mengumpulkan, menggunakan, menyimpan, dan melindungi data saat Anda menggunakan layanan digital kami.</p>
          <p>Pengelolaan data dilakukan untuk menunjang pelayanan, pencatatan transaksi, komunikasi, keamanan sistem, dan peningkatan kualitas layanan kepada para donatur serta pengguna.</p>
        </div>
        {sections.map(({id,title,content},i)=>
          <section key={id} id={id} tabIndex={-1} aria-labelledby={id+'-title'} className="scroll-mt-20 py-5">
            <h2 id={id+'-title'} className="mb-3 flex gap-2 text-[19px] font-bold leading-snug text-[#183e32]">
              <span className="text-[#087b65]" aria-hidden="true">0{i+1}.</span>{title}
            </h2>
            <div className="space-y-3">{content}</div>
            <Link href="#daftar-isi" prefetch={false} replace className="mt-2 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-[#076852] print:hidden">
              <ArrowUp size={16}/> Kembali ke daftar isi
            </Link>
          </section>)}
      </div>
      <section className="mx-5 rounded-2xl bg-[#edf8f3] p-4 print:break-inside-avoid">
        <h2 className="text-lg font-bold">Pertanyaan tentang privasi?</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-700">Jika Anda memiliki pertanyaan mengenai pengelolaan data pribadi atau layanan digital Baitul Maal Al Muttaqin, silakan hubungi tim kami.</p>
        <a href="mailto:arissuharyanto0@gmail.com?subject=Privasi%20data%20BMA" className="mt-2 flex min-h-11 items-center gap-2 font-semibold text-[#076852]">
          <Mail size={18}/> arissuharyanto0@gmail.com
        </a>
        <Link href="/kontak" className="mt-2 flex justify-center rounded-xl bg-[#087b65] py-3 font-bold text-white print:hidden">Hubungi tim BMA</Link>
      </section>
      <Link href="/syarat-ketentuan" className="mx-5 mt-4 flex items-center justify-between py-3 font-semibold print:hidden">Syarat dan Ketentuan <ChevronRight size={18}/></Link>
    </article>
  </main>;
}
