'use client';
import { useEffect,useState } from 'react';
import Link from 'next/link';
import { readFavorites,writeFavorites,type Favorite } from '@/lib/favorites';
export default function FavoritPage(){
 const [rows,setRows]=useState<Favorite[]>([]);const [ready,setReady]=useState(false);const [error,setError]=useState('');
 useEffect(()=>{const sync=()=>{setRows(readFavorites());setReady(true);};sync();window.addEventListener('storage',sync);window.addEventListener('bma-favorites-change',sync);return()=>{window.removeEventListener('storage',sync);window.removeEventListener('bma-favorites-change',sync);};},[]);
 return <main className="bma-service-screen mx-auto max-w-md min-h-screen p-4 pb-28 space-y-4"><h1 className="text-xl font-bold text-emerald-900">Program Favorit</h1><p className="text-sm text-slate-600">Disimpan pada browser ini, bukan akun. Jangan gunakan perangkat bersama untuk menyimpan pilihan pribadi.</p>{!ready?<p role="status">Memuat…</p>:rows.length===0?<p>Belum ada program favorit.</p>:rows.map(r=><article key={r.slug} className="border bg-white p-4"><Link className="font-semibold text-emerald-900" href={'/campaign/'+encodeURIComponent(r.slug)}>{r.title}</Link><button type="button" className="block mt-3 text-sm underline" onClick={()=>{try{writeFavorites(readFavorites().filter(x=>x.slug!==r.slug));setError('');}catch{setError('Tidak dapat menghapus favorit.');}}}>Hapus</button></article>)}{error&&<p role="alert">{error}</p>}<Link href="/program" className="inline-block bg-emerald-900 text-white p-3">Jelajahi program</Link></main>;
}
