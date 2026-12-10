'use client';
import {useState} from 'react';
export default function ReferralQR({url}:{url:string}){
 const [result,setResult]=useState<{url:string;image:string}|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function generate(){setBusy(true);setError('');try{const QR=await import('qrcode');const image=await QR.toDataURL(url,{width:320,margin:4,errorCorrectionLevel:'M'});setResult({url,image});}catch{setError('QR belum dapat dibuat. Coba lagi.');}finally{setBusy(false);}}
 return <div className="p-3 border-t space-y-2"><button type="button" disabled={busy} onClick={generate} className="border px-3 py-2 text-sm text-emerald-900">{busy?'Memuat…':'Buat QR referral'}</button>{result?.url===url&&<div className="space-y-2"><img src={result.image} alt="QR tautan referral program" width={160} height={160}/><a href={result.image} download="bma-referral.png" className="underline text-sm">Unduh QR</a></div>}{error&&<p role="alert">{error}</p>}</div>;
}
