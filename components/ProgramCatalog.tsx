'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowDownUp, Check, ChevronDown, Clock3, LayoutGrid, Users, X } from 'lucide-react';
import { matchesCategory, normalizeCategory } from '@/lib/program-category';

export type CatalogItem = {
  id:string; title:string; slug:string; image:string; category?:string;
  collectedRaw?:number; targetAmount?:number; daysLeft?:number|null; donorsCount?:number;
};

const orders = [
  ['baru','Terbaru'], ['segera','Segera berakhir'], ['donatur','Donatur terbanyak'], ['dana','Dana terbanyak']
];
const number = (value?:number) => Math.max(0,Number(value)||0);
const days = (item:CatalogItem) => item.daysLeft && item.daysLeft>0 ? item.daysLeft : Infinity;

export default function ProgramCatalog({items}: {items:CatalogItem[]}) {
  const params = useSearchParams();
  const selected = normalizeCategory((params.get('cat') || '').slice(0,120));
  const sort = orders.find(([key])=>key===params.get('urut'))?.[0] || 'baru';
  const dialog = useRef<HTMLDialogElement>(null);
  const categories = new Map<string,string>([['','Semua kategori']]);
  for (const item of items) {
    const label = item.category?.trim();
    if (label && normalizeCategory(label)) categories.set(normalizeCategory(label),label);
  }
  if (selected && !categories.has(selected)) categories.set(selected,selected.replaceAll('-',' '));
  const filtered = items.filter(item=>matchesCategory(item,selected));
  if (sort==='segera') filtered.sort((a,b)=>days(a)-days(b));
  if (sort==='donatur') filtered.sort((a,b)=>number(b.donorsCount)-number(a.donorsCount));
  if (sort==='dana') filtered.sort((a,b)=>number(b.collectedRaw)-number(a.collectedRaw));

  function update(cat:string,order:string) {
    const url = new URL(window.location.href);
    if (cat) url.searchParams.set('cat',cat); else url.searchParams.delete('cat');
    if (order!=='baru') url.searchParams.set('urut',order); else url.searchParams.delete('urut');
    window.history.replaceState(null,'',url);
    dialog.current?.close();
    window.scrollTo(0,0);
  }

  return <>
    <div className="sticky top-[60px] z-20 grid grid-cols-2 gap-2 border-b border-stone-100 bg-white px-4 py-3">
      <button type="button" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}
        className="flex min-h-11 items-center gap-2 rounded-xl border border-[#dbe7e1] px-3 text-[14px] font-semibold">
        <LayoutGrid size={16} className="shrink-0 text-[#087b65]"/><span className="flex-1 truncate text-left">{categories.get(selected)}</span><ChevronDown size={15}/>
      </button>
      <label className="relative flex min-w-0 items-center">
        <ArrowDownUp size={16} className="pointer-events-none absolute left-3 text-[#087b65]"/>
        <select aria-label="Urutan program" value={sort} onChange={e=>update(selected,e.target.value)}
          className="h-11 w-full min-w-0 appearance-none truncate rounded-xl border border-[#dbe7e1] bg-white pl-9 pr-6 text-[14px] font-semibold">
          {orders.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <ChevronDown size={15} className="pointer-events-none absolute right-2"/>
      </label>
    </div>
    <dialog ref={dialog} aria-labelledby="category-title" className="fixed inset-x-0 bottom-0 top-auto mx-auto max-h-[80dvh] w-full max-w-[480px] overscroll-contain rounded-t-2xl bg-white px-4 pb-6 text-[#183e32] backdrop:bg-black/40">
      <div className="sticky top-0 flex items-center justify-between bg-white py-3">
        <h2 id="category-title" className="text-lg font-bold">Pilih kategori program</h2>
        <button aria-label="Tutup kategori" onClick={()=>dialog.current?.close()} className="p-2"><X size={20}/></button>
      </div>
      {Array.from(categories,([key,label])=><button key={key} aria-pressed={selected===key} onClick={()=>update(key,sort)}
        className="flex min-h-13 w-full items-center justify-between gap-2 border-t border-stone-100 text-left aria-pressed:font-bold aria-pressed:text-[#087b65]">
        {label}{key===selected && <Check size={18}/>}
      </button>)}
    </dialog>
    <div className="flex items-center justify-between px-4 pt-3 text-[13px] text-slate-600">
      <p role="status">{filtered.length} program</p>
      {(selected || sort!=='baru') && <button onClick={()=>update('','baru')} className="font-semibold text-[#087b65]">Atur ulang</button>}
    </div>
    <div className="divide-y divide-stone-100 px-4">
      {filtered.map(item=>{
        const amount=number(item.collectedRaw), target=number(item.targetAmount);
        return <Link key={item.id} prefetch={false} href={'/campaign/'+item.slug}
          className="flex items-start gap-3 py-5 hover:bg-[#f8fbf9]">
          <div className="w-[36%] shrink-0">
            <img src={item.image || '/images/banner.png'} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-xl bg-stone-100 object-cover"/>
            {Number.isFinite(days(item)) && <span className="mt-2 flex items-center gap-1 text-[12px] text-slate-600"><Clock3 size={13}/>{item.daysLeft} hari lagi</span>}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-3 text-[15px] font-bold leading-snug text-slate-900">{item.title}</h2>
            <p className="mt-1 truncate text-[12px] text-slate-600">BMA · {item.category || 'Program'}</p>
            {target>0 && <progress className="mt-3 block h-1.5 w-full overflow-hidden rounded-full accent-[#087b65]" aria-label="Progres donasi" value={Math.min(amount,target)} max={target}/>}
            <div className="mt-2 flex flex-wrap items-end justify-between gap-1">
              <span><span className="block text-[12px] text-slate-600">Terkumpul</span><strong className="text-[14px] text-[#087b65]">Rp {amount.toLocaleString('id-ID')}</strong></span>
              <span className="flex items-center gap-1 text-[12px] text-slate-600"><Users size={13}/>{number(item.donorsCount).toLocaleString('id-ID')} donatur</span>
            </div>
          </div>
        </Link>;
      })}
      {!filtered.length && <div className="py-10 text-center">
        <p className="mb-3">Belum ada program yang cocok.</p>
        <Link href="/program" className="font-semibold text-[#087b65] underline">Lihat semua program</Link>
      </div>}
    </div>
  </>;
}
