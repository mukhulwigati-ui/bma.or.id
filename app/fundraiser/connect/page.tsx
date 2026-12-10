"use client";
import {useState} from "react";
export default function Connect(){
 const [token,setToken]=useState("");const [msg,setMsg]=useState("");const [busy,setBusy]=useState(false);
 async function connect(){setBusy(true);try{const res=await fetch("/api/fundraiser/push",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:token.trim()})});const data=await res.json();setMsg(res.ok?"Perangkat terdaftar. Kembali ke aplikasi BMA dan aktifkan notifikasi.":data.message||"Pendaftaran gagal");}catch{setMsg("Koneksi gagal");}finally{setBusy(false);}}
 return <main className="mx-auto max-w-lg p-5 space-y-4"><h1 className="text-2xl font-bold">Hubungkan notifikasi BMA</h1><p>Login menggunakan akun fundraiser terverifikasi. Tempel kode perangkat yang disalin dari aplikasi BMA. Jangan gunakan kode perangkat orang lain.</p><textarea className="w-full border rounded-xl p-3" value={token} onChange={e=>setToken(e.target.value)} placeholder="Kode perangkat" autoComplete="off"/><button className="rounded-xl bg-emerald-800 text-white p-3 w-full" disabled={busy||!token.trim()} onClick={connect}>Hubungkan perangkat</button><p role="status">{msg}</p><a href="/referral">Buka Fundraiser Center / login</a></main>;
}
