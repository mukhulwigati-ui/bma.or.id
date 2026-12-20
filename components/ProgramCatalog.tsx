'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Campaign from '@/components/Campaign';
import { matchesCategory, normalizeCategory } from '@/lib/program-category';

type Item = {id:string;title:string;slug:string;image:string;category?:string;collectedRaw?:number;targetRaw?:number;daysLeft?:number;donorsCount?:number};
export default function ProgramCatalog({items, path}: {items: Item[]; path: string}) {
  const selected = normalizeCategory((useSearchParams().get('cat') || '').slice(0, 120));
  const categories = new Map<string, string>();
  for (const item of items) {
    const label = item.category?.trim();
    if (label) categories.set(normalizeCategory(label), label);
  }
  if (selected && !categories.has(selected)) categories.set(selected, selected.replaceAll('-', ' '));
  const filtered = items.filter(item => matchesCategory(item, selected));
  return (
    <>
      <nav aria-label="Jenis program" className="bma-program-filter flex gap-2 overflow-x-auto pb-2">
        <Link aria-current={!selected ? 'page' : undefined} href={path} className="rounded-md border border-[#dce4df] bg-white px-3 py-2 text-sm">Semua kategori</Link>
        {Array.from(categories, ([key, label]) => (
          <Link key={key} aria-current={selected === key ? 'page' : undefined} href={path + '?cat=' + encodeURIComponent(key)} className="rounded-md border border-[#dce4df] bg-white px-3 py-2 text-sm capitalize">{label}</Link>
        ))}
      </nav>
      <p role="status" className="text-sm text-slate-600">{filtered.length} program</p>
      {filtered.length ? <Campaign initialData={filtered}/> : <p className="py-6 text-center text-slate-600">Belum ada program untuk kategori ini. <Link href={path} className="block mt-2 font-semibold text-emerald-800 underline">Lihat semua kategori</Link></p>}
    </>
  );
}
