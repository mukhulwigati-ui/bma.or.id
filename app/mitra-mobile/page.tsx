'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {BellRing} from 'lucide-react';

export default function MobileLogin(){
 const [back,setBack]=useState('');
 const [message,setMessage]=useState('Memeriksa akun fundraiser…');
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
   const params=new URLSearchParams(location.search);
   const challenge=params.get('challenge');
   const account=params.get('next')==='akun';
   const controller=new AbortController();
   async function run(){
    try{
     if(!challenge||!/^[a-f0-9]{64}$/.test(challenge))throw new Error();
     const r=await fetch('/api/fundraiser/mobile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'authorize',challenge}),signal:controller.signal});
     const result=await r.json();
     if(controller.signal.aborted)return;
     if(r.status===401){location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}
     if(!r.ok){
       if(account && [400,403,404].includes(r.status)){location.replace('/akun');return;}
       setMessage(result.message||'Masuk dengan akun fundraiser aktif.');setFailed(true);return;
     }
     if(!/^[a-f0-9]{64}$/.test(result.code))throw new Error();
     const url='bmamitra://login/selesai?challenge='+challenge+'&code='+result.code;
     setBack(url);setMessage('Login berhasil. Kembali ke BMA untuk menerima notifikasi suara.');
     location.replace(url);
    }catch{if(!controller.signal.aborted){setFailed(true);setMessage('Buka kembali menu Mitra dari aplikasi BMA.');}}
   }
   void run();return ()=>controller.abort();
 },[]);
 return <main className="mx-auto max-w-[480px] px-5 py-10 text-center">
   <BellRing className="mx-auto text-emerald-700" size={36}/>
   <h1 className="mt-4 text-xl font-bold">Notifikasi donasi BMA</h1>
   <p role="status" className="my-4 leading-relaxed">{message}</p>
   {back&&<a href={back} className="block rounded-xl bg-emerald-700 p-3 font-bold text-white">Kembali ke aplikasi BMA</a>}
   {failed&&<div className="grid gap-4 text-emerald-800"><Link href="/referral">Fundraiser Center</Link><Link href="/akun">Periksa akun</Link><Link href="/kontak">Hubungi admin</Link></div>}
 </main>;
}
