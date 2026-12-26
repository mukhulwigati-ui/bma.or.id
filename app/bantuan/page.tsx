import Link from 'next/link';
import { Mail, MessageCircle, ChevronRight } from 'lucide-react';
import HelpTopics from './HelpTopics';

export const metadata = {
  title: 'Pusat Bantuan | Baitul Maal Al Muttaqin',
  description: 'Cari panduan donasi, cek pembayaran, temukan kuitansi, atau hubungi tim layanan BMA.',
  alternates: { canonical: '/bantuan' },
};

export default function BantuanPage() {
  const message = encodeURIComponent('Assalamualaikum, saya ingin bertanya tentang layanan BMA.');
  return <main className="bg-white pb-6 text-[#183e32]">
    <HelpTopics />
    <section id="hubungi" className="mx-4 scroll-mt-20 rounded-2xl bg-[#edf8f3] p-5">
      <h2 className="text-lg font-bold">Masih perlu bantuan?</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-slate-600">Hubungi tim layanan donatur BMA di +62 812-2514-7373. Jangan bagikan PIN, kode OTP, atau kata sandi.</p>
      <a href={'https://api.whatsapp.com/send?phone=6281225147373&text='+message} target="_blank" rel="noopener noreferrer"
        className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#087b65] px-2 py-3 font-bold text-white hover:bg-[#05624f]">
        <MessageCircle size={20}/> Chat via WhatsApp
      </a>
      <a href="mailto:arissuharyanto0@gmail.com" className="mt-2 flex min-h-11 items-center justify-center gap-2 text-[15px] font-semibold text-[#076852]">
        <Mail size={18}/> arissuharyanto0@gmail.com
      </a>
    </section>
    <nav aria-label="Informasi BMA" className="mt-3 divide-y divide-stone-100 px-5">
      <Link href="/tentang-kami" className="flex items-center justify-between py-3">Tentang BMA <ChevronRight size={18}/></Link>
      <Link href="/hapus-akun" className="flex items-center justify-between py-3">Hapus akun BMA <ChevronRight size={18}/></Link>
      <Link href="/akun" className="flex items-center justify-between py-3">Kembali ke Akun <ChevronRight size={18}/></Link>
    </nav>
  </main>;
}
