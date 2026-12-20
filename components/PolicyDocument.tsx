import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUp, ChevronRight, FileText, MessageCircle, ReceiptText } from 'lucide-react';
import PrintPolicy from '@/app/kebijakan-privasi/PrintPolicy';
import '@/app/kebijakan-privasi/policy.css';

type Props = {
  title: string;
  summary: string;
  introduction: ReactNode;
  sections: { id: string; title: string; content: ReactNode }[];
  contact: string;
  refund?: boolean;
};

export default function PolicyDocument({title,summary,introduction,sections,contact,refund=false}:Props) {
  const Icon = refund ? ReceiptText : FileText;
  const message = encodeURIComponent(refund
    ? 'Assalamualaikum, tim BMA. Saya ingin berkonsultasi tentang pengembalian dana.'
    : 'Assalamualaikum, tim BMA. Saya ingin bertanya tentang syarat dan ketentuan layanan.');
  return <main className="bma-privacy-document">
    <article className="bg-white pb-7 text-[#183e32]">
      <div className="bg-gradient-to-b from-[#e2f6ee] to-white px-5 pt-6">
        <Icon size={34} className="mb-3 text-[#087b65]" aria-hidden="true"/>
        <h1 className="text-[25px] font-bold leading-tight tracking-tight">{title}</h1>
        <p className="mt-2 text-[15px] text-slate-600">Diperbarui <time dateTime="2026-08">Agustus 2026</time></p>
        <p className="mt-3 text-[16px] leading-relaxed text-slate-700">{summary}</p>
        <PrintPolicy/>
      </div>
      <nav id="daftar-isi" aria-label="Daftar isi" className="mx-5 mt-3 scroll-mt-20 rounded-2xl border border-[#d8e9df] px-4 py-3 print:hidden">
        <h2 className="mb-1 text-lg font-bold">Daftar isi</h2>
        <ol className="divide-y divide-stone-100">
          {sections.map(({id,title},i)=><li key={id}>
            <Link href={'#'+id} replace prefetch={false} className="flex min-h-12 items-center gap-3 py-2 text-[15px] font-semibold text-[#076852]">
              <span aria-hidden="true" className="text-[14px]">0{i+1}</span>{title}<ChevronRight className="ml-auto shrink-0" size={17}/>
            </Link>
          </li>)}
        </ol>
      </nav>
      <div className="divide-y divide-stone-100 px-5 text-[16px] leading-7 text-slate-700">
        <div className="space-y-3 py-6">{introduction}</div>
        {sections.map(({id,title,content},i)=>
          <section key={id} id={id} tabIndex={-1} aria-labelledby={id+'-title'} className="scroll-mt-20 py-5">
            <h2 id={id+'-title'} className="mb-3 flex gap-2 text-[19px] font-bold leading-snug text-[#183e32]">
              <span className="text-[#087b65]" aria-hidden="true">0{i+1}.</span>{title}
            </h2>
            <div className="space-y-3">{content}</div>
            <Link href="#daftar-isi" replace prefetch={false} className="mt-2 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-[#076852] print:hidden">
              <ArrowUp size={16}/> Kembali ke daftar isi
            </Link>
          </section>)}
      </div>
      <section className="mx-5 rounded-2xl bg-[#edf8f3] p-4 print:break-inside-avoid">
        <h2 className="text-lg font-bold">{refund?'Mengalami kendala transaksi?':'Perlu penjelasan lebih lanjut?'}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{contact}</p>
        <a href={'https://api.whatsapp.com/send?phone=6281325182875&text='+message} target="_blank" rel="noopener noreferrer"
          className="mt-4 flex flex-wrap items-center justify-center gap-x-2 rounded-xl bg-[#087b65] px-2 py-3 text-[15px] font-bold text-white print:bg-white print:text-black">
          <MessageCircle size={18} aria-hidden="true"/> WhatsApp <span>+62 813-2518-2875</span>
        </a>
        <Link href="/kontak" className="mt-2 flex min-h-11 items-center justify-center font-semibold text-[#076852] print:hidden">Kontak dan jam layanan</Link>
      </section>
      <nav aria-label="Halaman terkait" className="mx-5 mt-4 divide-y divide-stone-100 print:hidden">
        <Link href={refund?'/syarat-ketentuan':'/refund-policy'} className="flex items-center justify-between gap-2 py-3 font-semibold">
          {refund?'Syarat dan Ketentuan':'Kebijakan Pengembalian Dana'}<ChevronRight size={18} className="shrink-0"/>
        </Link>
        <Link href="/kebijakan-privasi" className="flex items-center justify-between py-3 font-semibold">Kebijakan Privasi <ChevronRight size={18}/></Link>
        <Link href="/" className="flex items-center justify-between py-3 font-semibold">Kembali ke Beranda <ChevronRight size={18}/></Link>
      </nav>
    </article>
  </main>;
}
