import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, BookOpen, ChevronDown, ChevronRight, HandHeart, HeartHandshake, MapPin, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Tentang Kami | Baitul Maal Al Muttaqin Jepara',
  description:
    'Mengenal lebih dekat Baitul Maal Al Muttaqin (bma.or.id), lembaga yang berkhidmat dalam penghimpunan dan penyaluran zakat, infak, sedekah, wakaf, pendidikan, dakwah, serta program sosial kemanusiaan di Jepara.',
  keywords: [
    'Baitul Maal Al Muttaqin',
    'BMA Jepara',
    'bma.or.id',
    'baitul maal jepara',
    'lembaga sosial jepara',
    'zakat jepara',
    'sedekah jepara',
    'infak jepara',
    'wakaf jepara',
    'donasi online jepara',
  ],
  alternates: {
    canonical: '/tentang-kami',
  },
};

const focus = [
  {icon:HandHeart, title:'Zakat, infak, sedekah, dan wakaf', text:'Memudahkan Anda menunaikan zakat dan memilih program yang ingin didukung.'},
  {icon:BookOpen, title:'Pendidikan dan dakwah', text:'Mendukung kegiatan belajar santri dan pendidikan masyarakat.'},
  {icon:HeartHandshake, title:'Sosial dan kemanusiaan', text:'Menggalang bantuan bagi keluarga dan masyarakat yang membutuhkan.'},
];

function Landscape() {
  return <svg viewBox="0 0 480 125" aria-hidden="true" className="block w-full">
    <circle cx="344" cy="68" r="55" fill="#ffdb89"/>
    <path d="M0 75Q90 15 205 71T480 52V125H0" fill="#a9daca"/>
    <path d="M0 102Q120 45 269 96Q372 56 480 68V125H0" fill="#61b09c"/>
    <g fill="#207f6d">
      <path d="M257 110V70H337V110ZM259 70C244 48 283 42 298 21C310 42 351 48 335 70Z"/>
      <path d="M224 102V40H239V102ZM221 40Q220 32 232 18Q244 32 242 40ZM356 100V52H370V100ZM353 52Q352 44 363 30Q375 44 373 52Z"/>
      <path d="M124 106V84L157 62L190 84V106ZM386 99V77L418 56L450 77V99Z"/>
    </g>
    <path d="M284 106V91Q284 81 297 77Q310 81 310 91V106ZM266 96V81H274V96ZM320 96V81H328V96Z" fill="#ffe7ad"/>
    <path d="M0 74Q104 78 169 97T363 93Q432 73 480 89V125H0" fill="#105644"/>
    <path d="M88 38q8-3 14 5q2-9 13-10M165 24q6-2 10 4q3-7 10-8" fill="none" stroke="#207f6d" strokeWidth="2.5" strokeLinecap="round"/>
  </svg>;
}

export default function TentangKamiPage() {
  return <main className="bg-white pb-6 text-[#183e32]">
    <section className="bg-[#e6f7ef]">
      <div className="px-5 pt-6">
        <p className="flex items-center gap-1 text-[14px] font-semibold text-[#076852]"><MapPin size={16}/> Jepara, Jawa Tengah</p>
        <h1 className="mt-3 text-[26px] font-bold leading-tight tracking-tight">Baitul Maal Al Muttaqin</h1>
        <p className="mt-3 text-[16px] leading-relaxed">Dari ruang belajar santri hingga rumah keluarga yang membutuhkan, BMA menyalurkan zakat, infak, sedekah, dan wakaf yang Anda titipkan.</p>
      </div>
      <Landscape/>
      <Link href="/program" className="flex min-h-12 items-center justify-between bg-[#105644] px-5 pb-3 font-semibold text-white">
        Jelajahi program BMA <ArrowRight size={20}/>
      </Link>
    </section>
    <section className="px-5 py-6">
      <h2 className="text-xl font-bold">Bidang yang kami dukung</h2>
      <ul className="mt-5 space-y-5">
        {focus.map(({icon:Icon,title,text})=><li key={title} className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#edf8f3] text-[#087b65]"><Icon size={23}/></span>
          <div><h3 className="font-bold">{title}</h3><p className="mt-1 text-[15px] leading-relaxed text-slate-600">{text}</p></div>
        </li>)}
      </ul>
    </section>
    <section className="mx-4 rounded-2xl bg-[#fff7e4] p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck size={23} className="shrink-0 text-[#946315]"/>Transparansi dana</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-700">Ke mana donasi Anda disalurkan? Baca laporan yang sudah diterbitkan di BMA Amanah untuk mengikuti pelaksanaan program.</p>
      <Link href="/amanah" prefetch={false} className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#087b65] py-3 text-[15px] font-bold text-white">Lihat laporan penyaluran <ArrowRight size={17}/></Link>
    </section>
    <section className="px-5 pt-6">
      <h2 className="mb-2 text-xl font-bold">Mengenal BMA</h2>
      <details className="group border-b border-stone-100">
        <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-semibold [&::-webkit-details-marker]:hidden">Visi dan misi <ChevronDown size={19} className="group-open:rotate-180"/></summary>
        <p className="text-[15px] leading-relaxed text-slate-600">Visi kami adalah menjadi lembaga yang amanah dan profesional dalam mengelola dana umat agar manfaatnya terus dirasakan masyarakat.</p>
        <ul className="my-4 list-disc space-y-2 pl-5 text-[15px] text-slate-600">
          <li>Memudahkan masyarakat berdonasi melalui layanan digital.</li>
          <li>Mengembangkan program sesuai kebutuhan penerima manfaat.</li>
          <li>Mencatat transaksi dan menyampaikan informasi penyaluran secara terbuka.</li>
          <li>Menumbuhkan budaya gotong royong dan kepedulian.</li>
        </ul>
      </details>
      <details className="group border-b border-stone-100">
        <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-semibold [&::-webkit-details-marker]:hidden">Tata kelola dan legalitas <ChevronDown size={19} className="group-open:rotate-180"/></summary>
        <p className="text-[15px] leading-relaxed text-slate-600">BMA berupaya menjaga setiap titipan melalui pencatatan donasi dan pelaporan kegiatan. Untuk informasi tentang pengelola atau dokumen legalitas lembaga, silakan hubungi tim BMA.</p>
        <Link href="/kontak" className="inline-flex items-center gap-1 py-3 font-semibold text-[#087b65]">Hubungi BMA <ArrowRight size={16}/></Link>
      </details>
      <nav aria-label="Tautan BMA" className="divide-y divide-stone-100">
        {[['/news','Berita BMA'],['/bantuan','Pusat Bantuan'],['/kontak','Kontak BMA'],['/kebijakan-privasi','Kebijakan Privasi'],['/syarat-ketentuan','Syarat dan Ketentuan']].map(([href,label])=>
          <Link key={href} href={href} prefetch={false} className="flex items-center justify-between py-4 font-semibold">{label}<ChevronRight size={18}/></Link>)}
      </nav>
    </section>
  </main>;
}
