'use client';

import { useState } from 'react';

export default function Preparation({items}:{items:{title:string;description:string}[]}) {
  const [checked,setChecked] = useState<string[]>([]);
  return <fieldset className="min-w-0 rounded-xl border border-[#d8e9df] px-4">
    <legend className="px-1 font-bold text-[#183e32]">Daftar persiapan</legend>
    <p className="my-2 text-[14px] leading-relaxed print:hidden">Tandai yang sudah Anda siapkan. Centang hanya berlaku di halaman ini. Untuk mengajukan permohonan, hubungi tim BMA.</p>
    <div className="divide-y divide-stone-100">
      {items.map(({title,description})=>
        <label key={title} className="flex cursor-pointer items-start gap-3 py-3 print:break-inside-avoid">
          <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[#087b65]" checked={checked.includes(title)}
            onChange={event=>setChecked(event.target.checked?[...checked,title]:checked.filter(item=>item!==title))}/>
          <span><strong className="block text-[#183e32]">{title}</strong>{description}</span>
        </label>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 py-2 print:hidden">
      <span role="status" className="text-[15px] font-semibold text-[#076852]">{checked.length} dari {items.length} siap</span>
      <button type="button" disabled={!checked.length} onClick={()=>setChecked([])}
        className="min-h-11 text-[14px] font-semibold text-[#076852] disabled:text-slate-500">Hapus centang</button>
    </div>
  </fieldset>;
}
