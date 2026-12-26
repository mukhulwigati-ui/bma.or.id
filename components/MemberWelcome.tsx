import Link from 'next/link';
import { Bell, ChevronRight, CircleHelp, FileText, HeartHandshake, Info, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { loginUrl } from '@/lib/member';

const links = [
  {icon:Info,label:'Tentang kami',href:'/tentang-kami'},
  {icon:Mail,label:'Kontak kami',href:'/kontak'},
  {icon:FileText,label:'Syarat dan ketentuan',href:'/syarat-ketentuan'},
  {icon:ShieldCheck,label:'Kebijakan privasi',href:'/kebijakan-privasi'},
  {icon:ShieldCheck,label:'Hapus akun BMA',href:'/hapus-akun'},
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
  if(!account) return <main className="mx-auto max-w-[480px] space-y-2 bg-slate-50 pb-6 text-slate-900">
    <section className="bg-white px-4 pb-5 pt-4">
      <h1 className="text-xl font-bold">Donasi Saya</h1>
      <div className="mt-4 rounded-2xl bg-gradient-to-br from-[#074533] to-[#087763] p-5 text-white">
        <HeartHandshake size={32} aria-hidden/>
        <h2 className="mt-3 text-lg font-semibold">Riwayat kebaikan Anda</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-emerald-50">Masuk untuk melihat status donasi, melanjutkan pembayaran, dan mengunduh kuitansi.</p>
        <Link href={url} className="mt-4 block rounded-xl bg-white py-3 text-center font-bold text-emerald-800">Masuk sekarang</Link>
      </div>
      <p className="mt-4 text-center text-sm text-slate-600">Belum punya akun? <Link className="font-semibold text-emerald-800" href={url+'&mode=register'}>Daftar sekarang</Link></p>
    </section>
    <section className="bg-white p-4">
      <h2 className="font-bold">Donasi tanpa akun</h2>
      <p className="my-2 text-[15px] leading-relaxed text-slate-600">Buka kembali tautan pembayaran dari BMA untuk memeriksa status. Jika saldo sudah terpotong, jangan bayar lagi.</p>
      <details className="group border-y border-slate-100">
        <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-semibold">Status belum berubah?<ChevronRight size={18} className="group-open:rotate-90"/></summary>
        <p className="text-sm leading-relaxed text-slate-600">Siapkan nomor transaksi dan bukti pembayaran untuk diperiksa admin BMA.</p>
        <Link className="block py-3 font-semibold text-emerald-800" href="/kontak">Hubungi BMA</Link>
      </details>
      <Link className="flex min-h-13 items-center justify-between font-semibold text-emerald-800" href="/program">Jelajahi program<ChevronRight size={18}/></Link>
    </section>
  </main>;
  return <main className="mx-auto max-w-[480px] space-y-2 bg-slate-50 pb-6 text-slate-900">
    <section className="bg-white p-4">
      <h1 className="text-xl font-bold">Akun</h1>
      <div className="mt-4 rounded-2xl bg-gradient-to-br from-[#074533] to-[#087763] p-5 text-white">
        <UserRound size={30}/>
        <h2 className="mt-3 text-lg font-bold">Selamat datang di BMA</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-emerald-50">Kelola donasi, simpan program favorit, dan pantau donasi dari tautan referral Anda.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center font-bold">
          <Link href={url} className="rounded-xl bg-white py-3 text-emerald-800">Masuk</Link>
          <Link href={url+'&mode=register'} className="rounded-xl border border-white py-3">Daftar</Link>
        </div>
      </div>
      <Link href="/notifikasi#mitra" className="mt-4 flex items-center gap-3 py-2 text-emerald-800">
        <Bell size={21}/><span className="flex-1"><strong>Notifikasi fundraiser</strong><span className="block text-sm text-slate-600">Cara menghubungkan HP Android</span></span><ChevronRight size={18}/>
      </Link>
    </section>
    <AboutBma/>
  </main>;
}
