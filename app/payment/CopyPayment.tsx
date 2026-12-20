'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function CopyPayment({label,value}:{label:string; value:string}) {
  const [state,setState] = useState<'ready'|'copied'|'failed'>('ready');
  useEffect(()=>{
    if(state==='ready') return;
    const id = window.setTimeout(()=>setState('ready'),3500);
    return ()=>window.clearTimeout(id);
  },[state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  return (
    <button type="button" onClick={copy} aria-live="polite"
      className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold tracking-normal text-[#087b65]">
      {state==='copied' ? <Check size={16}/> : <Copy size={16}/>}
      {state==='copied' ? 'Tersalin' : state==='failed' ? 'Salin angka secara manual' : label}
    </button>
  );
}
