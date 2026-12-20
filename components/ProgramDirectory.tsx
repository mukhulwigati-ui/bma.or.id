import Link from 'next/link';
import { Suspense } from 'react';
import ProgramCatalog from '@/components/ProgramCatalog';
import { loadProgramsResponse } from '@/lib/public-programs';

type Section = 'mendesak' | 'unggulan' | 'pilihan';
type Item = {id:string;title:string;slug:string;image:string;category?:string;collectedRaw?:number;targetRaw?:number;daysLeft?:number;donorsCount?:number;sectionType?:string};
export default async function ProgramDirectory({section}:{section?:Section}){
  const title = section === 'mendesak' ? 'Program mendesak' : section === 'unggulan' ? 'Program unggulan' : section === 'pilihan' ? 'Program pilihan' : 'Jelajahi program';
  const path = section ? '/campaign/' + section : '/program';
  let items: Item[] = []; let failed = false;
  try {
    const response = await loadProgramsResponse();
    if (!response.ok) throw new Error('Program data unavailable');
    const payload = await response.json();
    if (!Array.isArray(payload.data)) throw new Error('Invalid program response');
    items = payload.data.filter((item: Item) => !section || item.sectionType === section);
  } catch { failed = true; }
  return (
    <main className="min-h-screen bg-white">
      <div className="w-full space-y-4 px-4 pt-5 pb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#183e32]">{title}</h1>
        <nav aria-label="Kelompok program" className="bma-program-filter flex gap-2 overflow-x-auto pb-1 border-b border-[#e5ebe7]">
          {([['/program','Semua'],['/campaign/mendesak','Mendesak'],['/campaign/unggulan','Unggulan'],['/campaign/pilihan','Pilihan']]).map(([href,label]) =>
            <Link key={href} href={href} aria-current={path===href?'page':undefined} className="rounded-md border border-transparent px-3 py-2 text-sm font-medium">{label}</Link>
          )}
        </nav>
        {failed ? <p role="status">Program belum dapat dimuat. Silakan coba kembali.</p> :
          <Suspense fallback={<p role="status">Memuat program...</p>}><ProgramCatalog items={items} path={path}/></Suspense>}
      </div>
    </main>
  );
}
