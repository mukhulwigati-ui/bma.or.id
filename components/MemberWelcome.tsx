import Link from 'next/link';
import { ChevronRight, CircleHelp, FileText, HeartHandshake, Info, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { loginUrl } from '@/lib/member';

const links = [
  {icon:Info,label:'Tentang kami',href:'/tentang-kami'},
  {icon:Mail,label:'Kontak kami',href:'/kontak'},
  {icon:FileText,label:'Syarat dan ketentuan',href:'/syarat-ketentuan'},
  {icon:ShieldCheck,label:'Kebijakan privasi',href:'/kebijakan-privasi'},
  {icon:CircleHelp,label:'Bantuan dan tanya jawab',href:'/bantuan'},
];

export function AboutBma() {
  return <section className="bg-white px-4 py-4">
    <h2 className="mb-1 font-bold text-[#173e32]">Seputar BMA</h2>
    {links.map(({icon:Icon,label,href})=><Link key={href} href={href} prefetch={false}
      className="flex min-h-13 items-center gap-3 border-b border-stone-100 text-[15px] text-slate-800 last:border-none">
      <Icon size={19} className="text-[#087b65]"/><span className="flex-1">{label}</span><ChevronRight size={17} className="text-slate-400"/>
    </Link>)}
  </section>;
}

export default function MemberWelcome({account=false}:{account?:boolean}) {
  const url = loginUrl(account ? '/akun' : '/donasi-saya');
  const Icon = account ? UserRound : HeartHandshake;
  return <main className="space-y-2 bg-[#f3f6f4] text-[#163e32]">
    <section className="bg-white px-4 pb-6 pt-4">
      <h1 className="text-xl font-bold">{account?'Akun':'Donasi Saya'}</h1>
      <div className="my-5 flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#e6f6ee] text-[#087b65]"><Icon size={32}/></span>
        <p className="text-[15px] leading-relaxed text-slate-600">{account
          ? 'Masuk untuk mengelola profil, program favorit, dan rencana sedekah rutin.'
          : 'Masuk untuk melihat riwayat donasi, melanjutkan pembayaran, dan mengunduh kuitansi.'}</p>
      </div>
      <Link className="block rounded-xl bg-[#087b65] py-3 text-center font-semibold text-white" href={url}>Masuk sekarang</Link>
      <p className="mt-4 text-center text-[14px] text-slate-600">Belum punya akun? <Link className="font-bold text-[#087b65]" href={url+'&mode=register'}>Daftar sekarang</Link></p>
    </section>
    {account ? <AboutBma/> : <section className="space-y-3 bg-white p-4">
      <h2 className="font-bold">Sudah berdonasi tanpa akun?</h2>
      <p className="text-[15px] text-slate-600">Periksa pesan WhatsApp dari BMA. Jika perlu bantuan, siapkan nomor transaksi atau bukti transfer.</p>
      <Link className="flex items-center justify-between py-2 font-semibold text-[#087b65]" href="/kontak">Hubungi BMA <ChevronRight size={18}/></Link>
      <Link className="flex items-center justify-between border-t border-stone-100 pt-4 font-semibold text-[#087b65]" href="/program">Jelajahi program <ChevronRight size={18}/></Link>
    </section>}
  </main>;
}
