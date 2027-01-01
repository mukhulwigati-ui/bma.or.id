'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, HeartHandshake, Newspaper, Search } from 'lucide-react';

type Result = {id:string; type:'program'|'news'; title:string; slug:string; category?:string};
const tabs = {all:'Semua', program:'Program', news:'Berita'} as const;
const suggestions = ['Zakat', 'Infak', 'Sedekah', 'Wakaf', 'Masjid', 'Santri'];

function Results({q}: {q:string}) {
  const [items,setItems] = useState<Result[] | null>(null);
  const [failed,setFailed] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [filter,setFilter] = useState<keyof typeof tabs>('all');
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/search?q=' + encodeURIComponent(q), {signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!data.success || !Array.isArray(data.data)) throw new Error();
        if (!controller.signal.aborted) setItems(data.data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  },[q,attempt]);

  const visible = items?.filter(item => filter === 'all' || item.type === filter);
  return (
    <main className="px-4 py-5 text-[#173f33]">
      <h1 className="break-words text-lg font-bold">{q ? 'Hasil untuk “' + q + '”' : 'Mau berbagi untuk apa?'}</h1>
      {q && (failed ? <div role="alert" className="py-5">
        Pencarian belum berhasil. <button className="font-semibold underline" onClick={() => {
          setFailed(false); setAttempt(n => n+1);
        }}>Coba lagi</button>
      </div> : !items ? <p role="status" className="py-5">Mencari…</p> : <>
        <div className="my-4 flex gap-2 overflow-x-auto" role="group" aria-label="Jenis hasil">
          {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key =>
            <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}
              className="rounded-full bg-[#edf5f0] px-4 py-2 text-[14px] font-medium aria-pressed:bg-[#087b65] aria-pressed:text-white">{tabs[key]}</button>
          )}
        </div>
        <p role="status" className="text-[14px] text-stone-600">{visible?.length ? visible.length + ' hasil ditemukan' : 'Tidak ada hasil. Coba kata kunci atau filter lain.'}</p>
        {visible?.map(item => {
          const Icon = item.type === 'news' ? Newspaper : HeartHandshake;
          return <Link key={item.id} prefetch={false} href={item.type === 'news' ? 'https://info.bma.or.id/news/' + encodeURIComponent(item.slug) : '/campaign/' + item.slug}
            className="flex items-center gap-3 border-b border-stone-100 py-4 hover:bg-[#f7faf8]">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf5f0] text-[#087b65]"><Icon size={21}/></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-stone-600">{tabs[item.type]}{typeof item.category === 'string' && item.category ? ' · '+item.category : ''}</span>
              <span className="block break-words font-semibold">{item.title}</span>
            </span>
            <ChevronRight size={18} className="shrink-0"/>
          </Link>;
        })}
      </>)}
      {(!q || failed || visible?.length === 0) && <section className="mt-4">
        <h2 className="mb-3 font-semibold">Saran pencarian</h2>
        <div className="flex flex-wrap gap-2">{suggestions.map(word =>
          <Link key={word} replace href={'/search?q='+encodeURIComponent(word)}
            className="flex items-center gap-2 rounded-full border border-[#d6e6df] px-3 py-2 text-[14px] hover:bg-[#edf5f0]">
            <Search size={14}/>{word}
          </Link>
        )}</div>
      </section>}
      <Link href="/program" className="mt-6 flex items-center justify-between rounded-xl bg-[#edf5f0] p-4 font-semibold">Jelajahi semua program<ChevronRight size={18}/></Link>
    </main>
  );
}

function SearchPage() {
  const q = (useSearchParams().get('q') || '').trim().slice(0,120);
  return <Results key={q} q={q}/>;
}

export default function Page() {
  return <Suspense fallback={<p className="p-4">Memuat pencarian…</p>}><SearchPage /></Suspense>;
}
