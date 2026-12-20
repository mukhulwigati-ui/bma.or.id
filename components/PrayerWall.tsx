'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Heart, MessageCircle } from 'lucide-react';

type Prayer={key:string;text:string;total:number};
function ResponseButton({prayer,slug}:{prayer:Prayer;slug:string}) {
  const [total,setTotal]=useState(prayer.total);
  const [state,setState]=useState<'idle'|'sending'|'done'|'login'|'error'>('idle');
  async function respond(){
    setState('sending');
    try{
      const response=await fetch('/api/prayers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:prayer.key})});
      if(response.status===401){setState('login');return}
      if(!response.ok) throw new Error();
      setTotal((await response.json()).total);
      setState('done');
    }catch{setState('error')}
  }
  return <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[14px]">
    <button type="button" disabled={state==='done'||state==='sending'} onClick={respond} aria-pressed={state==='done'}
      className="flex min-h-11 items-center gap-2 font-semibold text-[#087b65]">
      <Heart size={16} fill={state==='done'?'currentColor':'none'}/>{state==='sending'?'Menyimpan…':'Aamiin'} · {total}
    </button>
    {state==='login'&&<Link className="font-semibold underline" href={'/login?redirect='+encodeURIComponent('/campaign/'+encodeURIComponent(slug)+'#doa')}>Masuk untuk mengamini</Link>}
    {state==='error'&&<span role="alert">Belum tersimpan. Coba lagi.</span>}
  </div>;
}

export default function PrayerWall({slug}:{slug:string}){
  const [rows,setRows]=useState<Prayer[]|null>(null);
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setError(false);setRows(null);
    fetch('/api/prayers?slug='+encodeURIComponent(slug),{signal:controller.signal})
      .then(async r=>{if(!r.ok)throw new Error();const data=await r.json();if(!controller.signal.aborted)setRows(data.prayers)})
      .catch(()=>{if(!controller.signal.aborted)setError(true)});
    return ()=>controller.abort();
  },[slug,attempt]);
  return <section className="py-3 text-[#183e32]">
    <h2 className="flex items-center gap-2 text-lg font-bold"><MessageCircle size={20}/> Doa donatur</h2>
    <p className="my-2 text-[15px] leading-relaxed text-slate-600">Titipkan doa saat berdonasi atau amini doa donatur lain.</p>
    {error?<button onClick={()=>retry(attempt+1)} className="py-3 font-semibold text-[#087b65]">Muat ulang doa</button>
      :rows===null?<p role="status">Memuat doa…</p>
      :!rows.length?<p className="rounded-xl bg-[#edf8f3] p-4">Belum ada doa yang dibagikan untuk program ini.</p>
      :<ul className="divide-y divide-stone-100">{rows.map(p=><li key={p.key} className="pt-4">
        <strong className="text-[15px]">Hamba Allah</strong>
        <p className="mt-1 break-words leading-relaxed text-slate-800">{p.text}</p>
        <ResponseButton prayer={p} slug={slug}/>
      </li>)}</ul>}
  </section>;
}
