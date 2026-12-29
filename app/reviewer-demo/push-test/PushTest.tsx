'use client';
import {useState} from 'react';
export default function PushTest(){
 const [code,setCode]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function issue(){
  if(busy)return;setBusy(true);setCode('');setMessage('');
  try{
   const response=await fetch('/api/reviewer-demo/push',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action:'issue'})});
   const data=await response.json();
   if(!response.ok||!data.success||!(/^[a-f0-9]{96}$/.test(data.code)))throw Error('Kode belum tersedia. Coba lagi setelah 30 detik.');
   setCode(data.code);setMessage('Kode berlaku selama tiga menit dan hanya dapat dipakai satu kali.');
  }catch{setMessage('Kode belum tersedia. Coba lagi setelah 30 detik.');}
  finally{setBusy(false);}
 }
 return <main className="mx-auto max-w-xl space-y-4 p-4">
  <a className="text-sm text-emerald-800 underline" href="/reviewer-demo">Kembali ke demo</a>
  <h1 className="text-2xl font-bold">Uji FCM dan suara — DEMO</h1>
  <p>Uji satu notifikasi Rp1.000 fiktif ke perangkat Android yang Anda pilih. Tidak ada transaksi, pencairan, atau pendaftaran Mitra asli.</p>
  <ol className="list-decimal space-y-2 pl-6"><li>Buat dan salin kode sekali pakai ini.</li><li>Buka aplikasi Android BMA → Beranda → Akun dan privasi → Uji FCM demo.</li><li>Tempel kode, konfirmasi, lalu kunci layar. Notifikasi demo akan dicoba setelah beberapa detik.</li></ol>
  <button type="button" disabled={busy} className="rounded-lg bg-emerald-800 p-3 font-semibold text-white disabled:opacity-50" onClick={issue}>{busy?'Menyiapkan…':'Buat kode uji'}</button>
  {code&&<div className="space-y-2"><label htmlFor="demo-code">Kode sekali pakai</label><input id="demo-code" className="w-full rounded border p-2 font-mono text-sm" readOnly value={code}/><button type="button" className="rounded border p-2" onClick={async()=>{try{await navigator.clipboard.writeText(code);setMessage('Kode disalin. Buka aplikasi BMA.');}catch{setMessage('Salin kode secara manual.');}}}>Salin kode</button></div>}
  <p role="status">{message}</p>
 </main>;
}
