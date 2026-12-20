'use client';

import { useState } from 'react';
import { ArrowUpRight, Mail, MessageCircle } from 'lucide-react';

const topics = [
  ['Informasi umum', 'Saya ingin bertanya tentang layanan BMA.'],
  ['Donasi dan pembayaran', 'Saya ingin meminta bantuan terkait transaksi donasi.'],
  ['Konsultasi zakat', 'Saya ingin berkonsultasi tentang zakat.'],
  ['Program dan kerja sama', 'Saya ingin berdiskusi tentang program dan kerja sama dengan BMA.'],
  ['Kunjungan kantor', 'Bolehkah saya meminta alamat lengkap dan petunjuk menuju kantor BMA?'],
  ['Privasi data', 'Saya ingin bertanya tentang pengelolaan data pribadi.'],
];

export default function ContactOptions() {
  const [selected, setSelected] = useState(0);
  const [topic, message] = topics[selected];
  const body = encodeURIComponent('Assalamualaikum, tim BMA. ' + message);
  return <section aria-label="Pilihan kontak" className="px-5">
    <label htmlFor="topic" className="font-bold">Topik pesan</label>
    <select id="topic" value={selected} onChange={event=>setSelected(Number(event.target.value))}
      className="mt-2 block min-h-12 w-full rounded-xl border border-[#cdded6] bg-white px-3">
      {topics.map(([title],i)=><option key={title} value={i}>{title}</option>)}
    </select>
    <p className="my-3 text-[14px] leading-relaxed text-slate-600">Pilih WhatsApp atau email untuk membuka draf pesan. Anda bisa mengubahnya sebelum mengirim.</p>
    <a href={'https://api.whatsapp.com/send?phone=6281325182875&text='+body}
      target="_blank" rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-2xl bg-[#087b65] p-4 text-white hover:bg-[#066951]">
      <MessageCircle size={25} className="shrink-0" aria-hidden="true"/>
      <span><strong className="block">Chat via WhatsApp</strong><span className="text-[15px]">+62 813-2518-2875</span></span>
      <ArrowUpRight className="ml-auto shrink-0" size={19}/>
    </a>
    <a href={'mailto:support@bma.or.id?subject='+encodeURIComponent('BMA — '+topic)+'&body='+body}
      className="mt-3 flex items-center gap-3 rounded-2xl bg-[#edf8f3] p-4 text-[#076852] hover:bg-[#e1f4eb]">
      <Mail size={25} className="shrink-0" aria-hidden="true"/>
      <span className="min-w-0 break-words"><strong className="block">Kirim email</strong><span className="text-[15px]">support@bma.or.id</span></span>
      <ArrowUpRight className="ml-auto shrink-0" size={19}/>
    </a>
    <p className="mt-3 text-[14px] leading-relaxed text-slate-600">Jangan bagikan PIN, kode OTP, atau kata sandi.</p>
  </section>;
}
