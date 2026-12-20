import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, ChevronRight, Clock3, MapPin, MessagesSquare } from 'lucide-react';
import ContactOptions from './ContactOptions';

export const metadata: Metadata = {
  title: 'Hubungi Kami | Baitul Maal Al Muttaqin',
  description:
    'Hubungi tim resmi Baitul Maal Al Muttaqin di Jepara untuk informasi zakat, infak, sedekah, program sosial, pembayaran, dan layanan donatur melalui bma.or.id.',
  keywords: [
    'kontak bma',
    'Baitul Maal Al Muttaqin',
    'bma.or.id',
    'baitul maal jepara',
    'whatsapp bma',
    'kontak donasi jepara',
    'layanan donatur',
    'zakat jepara',
    'sedekah jepara',
  ],
  alternates: {
    canonical: '/kontak',
  },
};

export default function KontakPage() {
  return <main className="bg-white pb-6 text-[#183e32]">
    <section className="bg-gradient-to-b from-[#e1f6ee] to-white px-5 pb-5 pt-6 text-center">
      <div className="relative mx-auto mb-4 grid size-16 place-items-center rounded-full bg-white text-[#087b65] shadow-sm">
        <MessagesSquare size={34} strokeWidth={1.7} aria-hidden="true"/>
        <span className="absolute right-0 top-0 size-4 rounded-full border-[3px] border-white bg-[#e7b755]"/>
      </div>
      <h1 className="text-[24px] font-bold tracking-tight">Hubungi tim BMA</h1>
      <p className="mx-auto mt-2 max-w-[350px] text-[15px] leading-relaxed text-slate-600">Ingin bertanya tentang donasi, berkonsultasi soal zakat, atau mengajak kami bekerja sama?</p>
    </section>
    <ContactOptions />
    <section className="mx-5 mt-6 divide-y divide-stone-100 rounded-2xl border border-stone-200 px-4">
      <div className="flex gap-3 py-4">
        <Clock3 aria-hidden="true" size={21} className="mt-1 shrink-0 text-[#087b65]"/>
        <div>
          <h2 className="font-bold">Jam layanan</h2>
          <p className="mt-1 text-[15px]">Senin – Sabtu · 08.00 – 16.00 WIB</p>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-600">Tim kami memeriksa transaksi dan menjawab pertanyaan sesuai jam layanan dan ketersediaan petugas.</p>
        </div>
      </div>
      <div className="flex gap-3 py-4">
        <MapPin aria-hidden="true" size={21} className="mt-1 shrink-0 text-[#087b65]"/>
        <div>
          <h2 className="font-bold">Kantor pusat</h2>
          <p className="mt-1 text-[15px]">Baitul Maal Al Muttaqin<br/>Jepara, Jawa Tengah, Indonesia</p>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-600">Sebelum berkunjung, pilih topik “Kunjungan kantor” untuk meminta alamat lengkap.</p>
          <a href="https://www.google.com/maps/search/?api=1&query=Jepara%2C%20Jawa%20Tengah" target="_blank" rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-[#076852]">Peta wilayah Jepara <ArrowUpRight size={16}/></a>
        </div>
      </div>
    </section>
    <nav aria-label="Layanan terkait" className="mt-4 divide-y divide-stone-100 px-5">
      <Link href="/bantuan" className="flex items-center justify-between py-4 font-semibold">Pusat Bantuan <ChevronRight size={18}/></Link>
      <Link href="/kebijakan-privasi" className="flex items-center justify-between py-4 font-semibold">Kebijakan Privasi <ChevronRight size={18}/></Link>
    </nav>
  </main>;
}
