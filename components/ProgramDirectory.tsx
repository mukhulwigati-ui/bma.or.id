import Link from 'next/link';
import Campaign from '@/components/Campaign';
import { loadProgramsResponse } from '@/lib/public-programs';
type Section = 'mendesak' | 'unggulan' | 'pilihan';
type Item = {id:string;title:string;slug:string;image:string;category?:string;collectedRaw?:number;targetRaw?:number;daysLeft?:number;donorsCount?:number};
export default async function ProgramDirectory({section}:{section?:Section}){
 const title=section==='mendesak'?'Penggalangan Dana Mendesak':section==='unggulan'?'Program Unggulan':section==='pilihan'?'Program Pilihan':'Semua Program Kebaikan';
 let items:Item[]=[];let failed=false;
 try {
 const response=await loadProgramsResponse();
 if(!response.ok)throw new Error('Program data unavailable');
 const payload=await response.json();
 if(!Array.isArray(payload.data))throw new Error('Invalid program response');
 items=payload.data.filter((item:Item & {sectionType?:string})=>!section||item.sectionType===section);

 }catch{failed=true;}
 return <main className="min-h-screen bg-stone-50 pt-6 pb-24"><div className="w-full max-w-md mx-auto px-3 space-y-4"><h1 className="text-xl font-bold text-center">{title}</h1><nav aria-label="Kategori program" className="flex flex-wrap gap-2 text-sm">{[['/program','Semua'],['/campaign/mendesak','Mendesak'],['/campaign/unggulan','Unggulan'],['/campaign/pilihan','Pilihan']].map(([href,label])=><Link key={href} href={href} className="border bg-white px-3 py-2">{label}</Link>)}</nav>{failed?<p role="status">Program belum dapat dimuat. Silakan coba kembali.</p>:items.length?<Campaign initialData={items}/>:<p role="status">Belum ada program yang diterbitkan untuk kategori ini.</p>}</div></main>;
}
