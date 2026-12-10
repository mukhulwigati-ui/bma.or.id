'use client';
import {useState} from 'react';
export default function ReferralQR({url}:{url:string}){
 const [result,setResult]=useState<{url:string;image:string}|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function poster(){
 setError('');setBusy(true);
 try {
 const QR=await import('qrcode');
 const qr=await QR.toDataURL(url,{width:600,margin:4,errorCorrectionLevel:'M'});
 const img=new Image();img.src=qr;await img.decode();
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
 ctx.fillStyle='#073f2e';ctx.fillRect(0,0,1080,1350);
 ctx.textAlign='center';ctx.fillStyle='#ffffff';ctx.font='bold 76px sans-serif';ctx.fillText('BMA',540,150);
 ctx.font='bold 48px sans-serif';ctx.fillText('Mari Berbagi Kebaikan',540,260);
 ctx.drawImage(img,240,340,600,600);
 ctx.font='36px sans-serif';ctx.fillText('Pindai untuk membuka program',540,1030);
 ctx.fillText('www.bma.or.id',540,1160);
 ctx.font='28px sans-serif';ctx.fillText('QR tautan program, bukan QR pembayaran',540,1240);
 const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='bma-poster-referral.png';a.click();
 }catch{setError('Poster belum dapat dibuat. Coba lagi.');}finally{setBusy(false);}
 }
 async function generate(){setBusy(true);setError('');try{const QR=await import('qrcode');const image=await QR.toDataURL(url,{width:320,margin:4,errorCorrectionLevel:'M'});setResult({url,image});}catch{setError('QR belum dapat dibuat. Coba lagi.');}finally{setBusy(false);}}
 return <div className="p-3 border-t space-y-2"><button type="button" disabled={busy} onClick={generate} className="border px-3 py-2 text-sm text-emerald-900">{busy?'Memuat…':'Buat QR referral'}</button>{result?.url===url&&<div className="space-y-2"><img src={result.image} alt="QR tautan referral program" width={160} height={160}/><a href={result.image} download="bma-referral.png" className="underline text-sm">Unduh QR</a></div>}<button type="button" disabled={busy} onClick={poster} className="block border px-3 py-2 text-sm text-emerald-900">Unduh poster referral</button>{error&&<p role="alert">{error}</p>}</div>;
}
