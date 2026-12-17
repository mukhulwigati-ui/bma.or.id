'use client';
import {useState,useRef} from 'react';
export default function AdminConfirmation({orderId,waLink}:{orderId:string;waLink:string}) {
 const [busy,setBusy]=useState(false),[done,setDone]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 async function send(){
  if(lock.current || done)return;
  lock.current=true;setBusy(true);
  try{
   const res=await fetch('/api/payments/notify-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId})});
   const data=await res.json();setMessage(data.message || 'Silakan hubungi admin.');if(res.ok)setDone(true);
  }catch{setMessage('Koneksi gagal. Silakan hubungi admin.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <div className="mt-4 border-t border-slate-100 pt-3 text-center">
 <button type="button" onClick={send} disabled={busy||done} className="rounded-md border border-emerald-700 px-3 py-2 text-xs font-semibold text-emerald-900 disabled:opacity-60">{busy?'Mengirim...':done?'Permintaan sudah dikirim':'Sudah bayar? Konfirmasi ke admin'}</button>
 <p className="mt-2 text-xs text-slate-600" role="status">{message || 'Gunakan jika sudah membayar tetapi status belum berubah.'}</p>
 {message&&!done&&<a href={waLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-emerald-800 underline">Hubungi admin lewat WhatsApp</a>}
 </div>;
}
