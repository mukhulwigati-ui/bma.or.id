import Link from 'next/link';
import { Suspense } from 'react';
import ProgramCatalog, {type CatalogItem} from '@/components/ProgramCatalog';
import { loadProgramsResponse } from '@/lib/public-programs';

type Section = 'mendesak' | 'unggulan' | 'pilihan';
const labels = {mendesak:'Program mendesak',unggulan:'Program unggulan',pilihan:'Program pilihan'};

export default async function ProgramDirectory({section}:{section?:Section}) {
  const title = section ? labels[section] : 'Jelajahi program';
  const path = section ? '/campaign/' + section : '/program';
  let items: CatalogItem[] | null = null;
  try {
    const response = await loadProgramsResponse();
    if (!response.ok) throw new Error('Program data unavailable');
    const payload = await response.json();
    if (!Array.isArray(payload.data)) throw new Error('Invalid program response');
    // Only send the fields needed by the list to the browser.
    items = payload.data.filter((item:{sectionType?:string}) => !section || item.sectionType === section)
      .map(({id,title,slug,image,category,collectedRaw,targetAmount,daysLeft,donorsCount}:CatalogItem) =>
        ({id,title,slug,image,category,collectedRaw,targetAmount,daysLeft,donorsCount}));
  } catch { items=null; }

  return (
    <main className="min-h-screen bg-white pb-6 text-[#183e32]">
      <h1 className="px-4 pb-3 pt-5 text-xl font-bold">{title}</h1>
      <nav aria-label="Kelompok program" className="flex justify-between gap-3 overflow-x-auto border-b border-stone-100 px-4">
        {([['/program','Semua'],['/campaign/mendesak','Mendesak'],['/campaign/unggulan','Unggulan'],['/campaign/pilihan','Pilihan']]).map(([href,label]) =>
          <Link prefetch={false} key={href} href={href} aria-current={path===href?'page':undefined}
            className="shrink-0 border-b-[3px] border-transparent py-3 text-[14px] font-semibold text-slate-500 aria-[current=page]:border-[#087b65] aria-[current=page]:text-[#087b65]">{label}</Link>
        )}
      </nav>
      {items===null ? <div role="status" className="p-5">Program belum dapat dimuat. <a href={path} className="font-semibold underline">Coba lagi</a></div> :
        <Suspense fallback={<p role="status" className="p-4">Memuat program…</p>}><ProgramCatalog items={items}/></Suspense>}
    </main>
  );
}
