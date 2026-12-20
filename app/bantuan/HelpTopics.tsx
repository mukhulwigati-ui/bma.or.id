'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Search, X } from 'lucide-react';

const topics = [
  ['Pembayaran','Sudah bayar, kenapa status masih menunggu?',
    'Cek status terbaru di Donasi Saya. Jika saldo sudah terpotong, jangan bayar lagi. Simpan bukti pembayaran dan minta tim BMA memeriksa transaksi Anda.',
    '/donasi-saya','Cek status donasi','pending belum lunas transfer verifikasi konfirmasi'],
  ['Donasi','Bagaimana cara berdonasi?',
    'Pilih program yang ingin Anda bantu, lalu tekan tombol donasi. Isi nominal dan data donatur, pilih metode pembayaran, lalu ikuti petunjuk yang muncul.',
    '/program','Pilih program','cara donasi sedekah infak'],
  ['Donasi','Di mana saya bisa melihat kuitansi?',
    'Masuk ke akun yang Anda gunakan saat berdonasi. Buka Kuitansi dan pilih transaksi yang sudah berhasil.',
    '/kuitansi','Buka kuitansi','kwitansi bukti bayar invoice struk'],
  ['Akun','Bagaimana jika saya lupa kata sandi?',
    'Masukkan alamat email akun BMA di halaman pemulihan. Buka tautan terbaru dari email di browser yang sama, lalu buat kata sandi baru. Periksa folder spam jika email belum terlihat.',
    '/login?mode=forgot','Atur ulang kata sandi','password reset login'],
  ['Pembayaran','Apa saja pilihan pembayaran yang tersedia?',
    'Setelah mengisi nominal donasi, lihat pilihan pada langkah pembayaran. Jika memilih QRIS, pindai kode dari halaman pembayaran. Untuk transfer, ikuti nomor tujuan dan nominal yang tertera.',
    '/program','Lihat program','bank virtual account metode'],
  ['Pembayaran','Bagaimana jika saya salah transfer atau membayar dua kali?',
    'Simpan bukti transaksi. Baca ketentuan pengembalian dana dan hubungi tim BMA untuk pemeriksaan.',
    '/refund-policy','Baca kebijakan pengembalian dana','refund dobel ganda'],
  ['Donasi','Mengapa donasi saya tidak muncul di riwayat?',
    'Periksa akun yang sedang digunakan dan hapus filter riwayat di Donasi Saya. Jika transaksi masih belum terlihat, hubungi layanan donatur.',
    '#hubungi','Hubungi layanan donatur','hilang tidak ada'],
  ['Akun','Bagaimana cara membuat akun BMA?',
    'Pilih Daftar dengan Google atau masukkan nama lengkap, email, dan kata sandi. Jika diminta verifikasi, buka tautan di email menggunakan browser yang sama.',
    '/register','Daftar sekarang','registrasi pendaftaran login'],
  ['Program','Bagaimana cara melihat laporan penyaluran?',
    'Buka BMA Amanah untuk membaca laporan yang sudah diterbitkan. Jika laporan program Anda belum tersedia, tanyakan perkembangannya kepada tim BMA.',
    '/amanah','Lihat laporan penyaluran','transparansi dana kabar'],
  ['Program','Bagaimana cara menghitung zakat?',
    'Buka kalkulator zakat dan pilih jenis zakat yang ingin dihitung. Isi data sesuai petunjuk untuk melihat perkiraan jumlahnya.',
    '/kalkulator','Buka kalkulator zakat','penghasilan mal maal'],
  ['Akun','Di mana saya bisa melihat notifikasi?',
    'Buka menu Notifikasi untuk melihat pemberitahuan yang tersedia. Masuk ke akun Anda untuk memeriksa informasi donasi pribadi.',
    '/notifikasi','Lihat notifikasi','pesan pemberitahuan'],
  ['Program','Bagaimana cara membagikan program?',
    'Buka halaman program yang Anda pilih. Gunakan tombol bagikan atau salin alamat halaman untuk dikirim ke keluarga dan teman.',
    '/program','Jelajahi program','share link'],
];

export default function HelpTopics() {
  const [query,setQuery] = useState('');
  const [category,setCategory] = useState('Semua');
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = topics.filter(([group,question,answer,,,aliases]) =>
    (category==='Semua' || group===category) &&
    words.every(word => [group,question,answer,aliases].join(' ').toLowerCase().includes(word)));
  return <>
    <section className="bg-gradient-to-b from-[#e3f6ef] to-white px-5 pb-3 pt-6">
      <h1 className="text-[23px] font-bold leading-tight tracking-tight">Ada yang bisa kami bantu?</h1>
      <div role="search" className="mt-4 flex items-center gap-2 rounded-xl border border-[#cfe4da] bg-white px-3 shadow-sm focus-within:border-[#087b65]">
        <Search size={20} className="shrink-0 text-[#087b65]"/>
        <input type="search" aria-label="Cari pertanyaan" placeholder="Cari pertanyaan…" maxLength={100} value={query}
          onChange={e=>setQuery(e.target.value)} className="h-12 min-w-0 flex-1 bg-transparent text-slate-900 [&::-webkit-search-cancel-button]:hidden"/>
        {query && <button aria-label="Hapus pencarian" className="grid size-11 place-items-center" onClick={()=>setQuery('')}><X size={18}/></button>}
      </div>
      <Link href="#hubungi" prefetch={false} className="mt-3 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-[#076852]">Hubungi tim BMA <ArrowRight size={16}/></Link>
      <div role="group" aria-label="Topik bantuan" className="flex flex-wrap gap-2">
        {['Semua','Donasi','Pembayaran','Akun','Program'].map(item=>
          <button key={item} aria-pressed={category===item} onClick={()=>setCategory(item)}
            className="min-h-11 rounded-full bg-[#f1f5f3] px-3 text-[14px] font-semibold aria-pressed:bg-[#087b65] aria-pressed:text-white">{item}</button>)}
      </div>
    </section>
    <section className="px-5 pb-6 pt-3">
      <h2 aria-live="polite" className="text-lg font-bold">{category==='Semua'&&!query.trim()?'Pertanyaan yang sering diajukan':results.length+' pertanyaan ditemukan'}</h2>
      {results.length===0 && <div className="mt-3 text-slate-600">
        <p>Coba kata lain atau lihat semua topik bantuan.</p>
        <button onClick={()=>{setQuery('');setCategory('Semua')}} className="py-3 font-semibold text-[#087b65]">Tampilkan semua pertanyaan</button>
      </div>}
      {results.map(([,question,answer,href,label])=>
        <details key={question} className="group border-b border-stone-100">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-semibold group-open:text-[#087b65] [&::-webkit-details-marker]:hidden">
            {question}<ChevronDown size={19} className="shrink-0 transition-transform group-open:rotate-180"/>
          </summary>
          <p className="text-[15px] leading-relaxed text-slate-600">{answer}</p>
          <Link prefetch={false} href={href} className="inline-flex items-center gap-1 py-3 text-[15px] font-semibold text-[#087b65]">{label}<ArrowRight size={16}/></Link>
        </details>)}
    </section>
  </>;
}
