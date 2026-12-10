import Link from 'next/link';
import Campaign from '@/components/Campaign';
import { readRealtime as clientServer } from '@/lib/sanity-read';
type Section = 'mendesak' | 'unggulan' | 'pilihan';
type Item = {id:string;title:string;slug:string;image:string;category?:string;collectedRaw?:number;targetRaw?:number;daysLeft?:number;donorsCount?:number};
export default async function ProgramDirectory({section}:{section?:Section}){
 const title=section==='mendesak'?'Penggalangan Dana Mendesak':section==='unggulan'?'Program Unggulan':section==='pilihan'?'Program Pilihan':'Semua Program Kebaikan';
 let items:Item[]=[];let failed=false;
 try {
 const data=await clientServer.fetch<Item[]>(`*[_type == "program" && defined(slug.current) && slug.current != "" && coalesce(active,true) != false && ($section == "" || sectionType == $section)] | order(order asc,_createdAt desc) {"id":_id,title,"slug":slug.current,"image":coalesce(image.asset->url,mainImage.asset->url,thumbnail.asset->url,banner.asset->url),"category":coalesce(category->title,category,"Program"),"collectedRaw":coalesce(collectedAmount,collectedRaw,collected,0),"targetRaw":coalesce(targetAmount,targetRaw,0),daysLeft,"donorsCount":coalesce(count(donors),0)}`,{section:section??''},{cache:'no-store'});
 if(!Array.isArray(data))throw new Error('Invalid program response');
 items=data;
 }catch{failed=true;}
 return <main className="min-h-screen bg-stone-50 pt-6 pb-24"><div className="w-full max-w-md mx-auto px-3 space-y-4"><h1 className="text-xl font-bold text-center">{title}</h1><nav aria-label="Kategori program" className="flex flex-wrap gap-2 text-sm">{[['/program','Semua'],['/campaign/mendesak','Mendesak'],['/campaign/unggulan','Unggulan'],['/campaign/pilihan','Pilihan']].map(([href,label])=><Link key={href} href={href} className="border bg-white px-3 py-2">{label}</Link>)}</nav>{failed?<p role="status">Program belum dapat dimuat. Silakan coba kembali.</p>:items.length?<Campaign initialData={items}/>:<p role="status">Belum ada program yang diterbitkan untuk kategori ini.</p>}</div></main>;
}
