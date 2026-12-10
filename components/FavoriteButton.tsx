'use client';
import { useEffect, useState } from 'react';
import { readFavorites, writeFavorites } from '@/lib/favorites';
export default function FavoriteButton({slug,title}:{slug:string;title:string}) {
  const [saved,setSaved]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const sync=()=>setSaved(readFavorites().some(r=>r.slug===slug));
    sync(); window.addEventListener('storage',sync); window.addEventListener('bma-favorites-change',sync);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('bma-favorites-change',sync);};
  },[slug]);
  return <div className="mt-3"><button type="button" aria-pressed={saved} className="border border-emerald-800 px-3 py-2 text-sm text-emerald-900" onClick={()=>{
    try { const rows=readFavorites(); const exists=rows.some(r=>r.slug===slug);
      if(!exists && rows.length>=200){setError('Batas 200 favorit tercapai.');return;}
      writeFavorites(exists?rows.filter(r=>r.slug!==slug):[{slug,title},...rows]);setError('');
    } catch {setError('Favorit tidak dapat disimpan pada browser ini.');}
  }}>{saved?'Hapus dari favorit':'Simpan program'}</button>{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}</div>;
}
