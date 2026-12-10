import Link from 'next/link';
import {clientPublik} from '@/lib/sanity';
export const revalidate=300;
export const metadata={title:'BMA Amanah — Laporan Penyaluran',alternates:{canonical:'/amanah'}};
type Report={_id:string;title:string;date:string;programTitle?:string;slug?:string;summary?:string};
export default async function Amanah(){
 let rows:Report[]=[];let failed=false;
 try{rows=await clientPublik.fetch<Report[]>(`*[_type=="laporan"]|order(_createdAt desc)[0...100]{_id,title,date,"programTitle":program->title,"slug":program->slug.current,"summary":pt::text(content)}`);}catch{failed=true;}
 return <main className="mx-auto max-w-md p-4 pb-28 space-y-4"><h1 className="text-xl font-bold text-emerald-900">BMA Amanah</h1><p>Laporan penyaluran yang diterbitkan BMA.</p>{failed?<p role="alert">Laporan belum dapat dimuat.</p>:!rows.length?<p>Belum ada laporan diterbitkan.</p>:rows.map(r=><article key={r._id} className="border p-4 bg-white"><h2 className="font-bold">{r.title}</h2><p>{r.date}</p>{r.summary&&<p className="whitespace-pre-line text-sm leading-relaxed">{r.summary}</p>}{r.slug&&<Link className="underline text-emerald-900" href={'/campaign/'+encodeURIComponent(r.slug)}>{r.programTitle||'Lihat program dan laporan'}</Link>}</article>)}<Link href="/tentang-kami">Profil lembaga</Link></main>;
}