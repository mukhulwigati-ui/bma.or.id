"use client";
import Link from "next/link";
import { useState } from "react";
import { BellRing, ShieldCheck, HandCoins, Wallet, Users, Copy, QrCode, Receipt, Heart, Settings } from "lucide-react";
import { createDemoState, summary, rupiah, referralExample, filterHistory, payoutError, requestDemoPayout,
  simulateDonationAlert, simulatePersonalDonation, toggleDemoDevice, toggleDemoFavorite, markDemoAlert, demoReceipt,
  PROGRAMS, DEMO_RATE, DEMO_MIN, DEMO_MAX, type DemoState, type DemoDonation, type DemoStatus } from "./model";

const tabs = ["Mitra","Referral","Pencairan","Notifikasi","Akun","Donasi Saya","Kuitansi","Favorit","Pengaturan","Pembayaran contoh"] as const;
type Tab = typeof tabs[number];
const box="rounded-xl border border-emerald-100 bg-white p-4 space-y-3";
const primary="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50";
const secondary="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-900";
const field="block w-full rounded-lg border border-slate-300 p-2 text-slate-900";
const statusLabels = {paid:"Berhasil",pending:"Menunggu",expired:"Kedaluwarsa"};
function downloadExample(name:string,text:string,type="text/plain;charset=utf-8"){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const anchor=document.createElement("a");anchor.href=url;anchor.download=name;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Metric({label,value}:{label:string;value:string}){return <div className="rounded-xl border bg-white p-3"><p className="text-xs text-slate-600">{label}</p><strong className="mt-1 block break-words">{value}</strong></div>}
function DonationRows({rows,onReceipt}:{rows:DemoDonation[];onReceipt?:(id:string)=>void}){
  return <div className="divide-y rounded-lg border">{rows.map(x=><div key={x.id} className="p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-1"><strong>{x.title}</strong><strong>{rupiah(x.amount)}</strong></div>
    <p className="text-xs text-slate-600">{x.id} · {x.date} · {statusLabels[x.status]} · contoh</p>
    {onReceipt&&x.status==="paid"&&<button type="button" onClick={()=>onReceipt(x.id)} className="mt-1 text-xs font-semibold underline">Lihat kuitansi contoh</button>}
  </div>)}{!rows.length&&<p className="p-3 text-sm text-slate-600">Tidak ada data contoh yang cocok.</p>}</div>;
}

/** Fully detached browser-only reviewer experience. All displayed and exported values are fictional. */
export default function ReviewerDemo(){
  const [state,setState]=useState<DemoState>(createDemoState);
  const [tab,setTab]=useState<Tab>("Mitra");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [program,setProgram]=useState<string>(PROGRAMS[0].id);
  const [refProgram,setRefProgram]=useState("");
  const [qr,setQr]=useState<{url:string;image:string}|null>(null);
  const [qrBusy,setQrBusy]=useState(false);
  const [payout,setPayout]=useState("10000");
  const [note,setNote]=useState("");
  const [history,setHistory]=useState<"donasi"|"pencairan">("donasi");
  const [filter,setFilter]=useState<"all"|DemoStatus>("all");
  const [query,setQuery]=useState("");
  const [receiptId,setReceiptId]=useState("DEMO-D-001");
  const [inbox,setInbox]=useState<"all"|"donasi"|"mitra"|"kabar">("all");
  const [hide,setHide]=useState(false);
  const [name,setName]=useState(state.name);
  const [nickname,setNickname]=useState(state.nickname);
  const [goal,setGoal]=useState(String(state.goal));
  const [amount,setAmount]=useState("1000");
  const [method,setMethod]=useState<"qris"|"bank">("qris");
  const totals=summary(state);
  const address=referralExample(refProgram);
  const rows=filterHistory(state.personal,filter,query);
  const receipts=state.personal.filter(x=>x.status==="paid");
  const receipt=receipts.find(x=>x.id===receiptId)||receipts[0];
  const pending=state.payouts.some(x=>x.status==="pending");
  function go(next:Tab){setTab(next);setMessage("");setError("");}
  function update(patch:Partial<DemoState>){setState(s=>({...s,...patch}));}
  function reset(){const fresh=createDemoState();setState(fresh);setTab("Mitra");setMessage("Semua contoh direset.");setError("");setQr(null);setQrBusy(false);setRefProgram("");setPayout("10000");setNote("");setHistory("donasi");setFilter("all");setQuery("");setReceiptId("DEMO-D-001");setInbox("all");setHide(false);setName(fresh.name);setNickname(fresh.nickname);setGoal(String(fresh.goal));setAmount("1000");setProgram(PROGRAMS[0].id);setMethod("qris");}
  function result(value:{state:DemoState;error:string},success:string){setState(value.state);setError(value.error);setMessage(value.error?"":success);}
  function openReceipt(id:string){setReceiptId(id);go("Kuitansi");}
  async function copyExample(){
    try{await navigator.clipboard.writeText(address);setMessage("Tautan contoh disalin; alamat example.invalid tidak aktif.");}
    catch{setMessage("Clipboard tidak tersedia. Salin teks contoh yang ditampilkan secara manual.");}
  }
  async function makeQr(poster=false){
    setQrBusy(true);setError("");
    try{
      const QR=await import("qrcode");
      const data=await QR.toDataURL(address,{width:320,margin:4,errorCorrectionLevel:"M"});
      setQr({url:address,image:data});
      if(poster){const canvas=document.createElement("canvas");canvas.width=640;canvas.height=850;
        const ctx=canvas.getContext("2d");if(!ctx)throw Error("canvas");
        ctx.fillStyle="#0d4534";ctx.fillRect(0,0,640,850);ctx.fillStyle="#fff";ctx.textAlign="center";
        ctx.font="bold 36px sans-serif";ctx.fillText("DEMO BMA",320,75);ctx.font="24px sans-serif";ctx.fillText("TIDAK BERLAKU UNTUK DONASI",320,125);
        const img=new Image();img.src=data;await img.decode();ctx.drawImage(img,120,190,400,400);
        ctx.font="22px sans-serif";ctx.fillText("example.invalid · QR contoh",320,680);ctx.fillText("Bukan QR pembayaran",320,730);
        const anchor=document.createElement("a");anchor.href=canvas.toDataURL("image/png");anchor.download="DEMO-bma-referral-poster.png";anchor.click();
      }
      setMessage(poster?"Poster contoh dibuat secara lokal.":"QR contoh dibuat secara lokal.");
    }catch{setError("QR contoh belum dapat dibuat. Coba lagi.");}finally{setQrBusy(false);}
  }
  function payoutSubmit(){const next=requestDemoPayout(state,Number(payout));result(next,"Pengajuan pencairan DEMO tersimpan sebagai Menunggu. Tidak ada uang dipindahkan.");if(!next.error){setPayout("");setNote("");}}
  function notificationTest(){result(simulateDonationAlert(state),"DEMO — Donasi simulasi Rp1.000 muncul pada riwayat dan kotak pemberitahuan contoh.");setInbox("mitra");}
  function paymentTest(){result(simulatePersonalDonation(state,program,Number(amount),method),"Pembayaran DEMO berhasil disimulasikan; kuitansi contoh tersedia. Tidak ada uang dipindahkan.");}
  const bankText=state.bank?"Bank Demo · rekening contoh •••• 0000":"Belum ada rekening contoh";
  return <main className="bma-service-screen mx-auto max-w-xl space-y-4 px-4 pb-28 pt-6 text-[#183e32]">
    <header className="space-y-3">
      <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900"><ShieldCheck size={16}/> MODE DEMO PENINJAU</span>
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-bold">BMA — Ruang simulasi</h1><button type="button" onClick={reset} className={secondary}>Reset semua contoh</button></div>
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed">Seluruh data, saldo, verifikasi, dan hasil di halaman ini rekaan. Tidak terhubung ke akun fundraiser aktif, donatur asli, WhatsApp, FCM, pembayaran, atau pencairan. Jangan masukkan data, rekening, atau sandi asli. Contoh direset saat halaman ditutup.</p>
      <nav aria-label="Fitur demo BMA" className="grid grid-cols-2 gap-2 sm:grid-cols-3">{tabs.map(x=><button type="button" key={x} aria-pressed={tab===x} onClick={()=>go(x)} className={"rounded-lg px-2 py-2 text-sm font-semibold "+(tab===x?"bg-emerald-800 text-white":"border bg-white text-emerald-900")}>{x}</button>)}</nav>
    </header>
    {message&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-medium">{message}</p>}
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}
    {tab==="Mitra"&&<>
      <section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><HandCoins size={22}/> Fundraiser Center — Demo</h2>
        <p className="text-sm">Status Mitra contoh: <strong>{state.verified?"Aktif · verifikasi simulasi":"Belum diverifikasi (contoh)"}</strong></p>
        <div className="grid grid-cols-2 gap-2"><Metric label="Dana dihimpun (contoh)" value={rupiah(totals.raised)}/><Metric label="Donasi sukses" value={String(totals.count)}/><Metric label="Total komisi (contoh)" value={rupiah(totals.commission)}/><Metric label="Sudah dicairkan (contoh)" value={rupiah(totals.paid)}/><Metric label="Views referral (contoh)" value={String(totals.views)}/><Metric label="Saldo komisi contoh" value={rupiah(totals.available)}/></div>
        <p className="text-xs text-slate-600">Tarif ilustratif {DEMO_RATE}%; bukan kebijakan atau saldo BMA sebenarnya.</p>
        <div className="grid grid-cols-2 gap-2"><button type="button" className={secondary} onClick={()=>go("Referral")}>Tautan referral</button><button type="button" className={secondary} onClick={()=>go("Pencairan")}>Ajukan pencairan</button><button type="button" className={secondary} onClick={()=>go("Notifikasi")}>Uji perangkat</button><button type="button" className={secondary} onClick={()=>setMessage("Ringkasan contoh diperbarui secara lokal.")}>Muat ulang contoh</button></div>
      </section>
      <section className={box}><h2 className="font-bold">Riwayat Mitra contoh</h2><div className="flex gap-2">{(["donasi","pencairan"] as const).map(x=><button className={secondary} type="button" key={x} aria-pressed={history===x} onClick={()=>setHistory(x)}>{x==="donasi"?"Donasi":"Pencairan"}</button>)}</div>
        {history==="donasi"?<DonationRows rows={state.mitra}/>:<div className="divide-y rounded-lg border">{state.payouts.map(x=><div key={x.id} className="p-3 text-sm"><strong>{rupiah(x.amount)} · {x.id}</strong><p>{x.status==="paid"?"Selesai (contoh)":"Menunggu (contoh)"} · {x.date}</p></div>)}</div>}
      </section>
    </>}
    {tab==="Referral"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><QrCode size={22}/> Referral — Demo</h2><p className="text-sm">Pilih program contoh untuk melihat tautan umum/tautan campaign. Semua tautan tidak aktif dan tidak dapat menerima donasi.</p>
      <label className="block text-sm font-semibold">Program contoh<select className={field} value={refProgram} onChange={e=>{setRefProgram(e.target.value);setQr(null);}}><option value="">Tautan umum</option>{PROGRAMS.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label>
      <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-100 p-3 text-xs">{address}</pre>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={copyExample} className={secondary}><Copy size={15} className="inline"/> Salin tautan contoh</button><button type="button" onClick={()=>makeQr()} disabled={qrBusy} className={secondary}>Buat QR contoh</button><button type="button" onClick={()=>makeQr(true)} disabled={qrBusy} className={secondary}>Unduh poster demo</button></div>
      {qr?.url===address&&<div className="space-y-2"><p className="text-sm font-bold text-red-800">DEMO — bukan QR pembayaran</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- locally generated QR data URI, no remote image */}
        <img src={qr.image} width={160} height={160} alt="QR alamat contoh tidak aktif"/>
        <a className="text-sm underline" href={qr.image} download="DEMO-bma-referral.png">Unduh QR contoh</a></div>}
    </section>}
    {tab==="Pencairan"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><Wallet size={22}/> Pencairan komisi — Demo</h2>
      <div className="grid grid-cols-2 gap-2"><Metric label="Saldo contoh tersedia" value={rupiah(totals.available)}/><Metric label="Pengajuan menunggu" value={rupiah(totals.pending)}/></div>
      <p className="text-sm">{bankText} · {state.verified?"Verifikasi contoh aktif":"Verifikasi contoh belum aktif"}</p><p className="text-xs text-slate-600">Aturan ilustratif: minimum {rupiah(DEMO_MIN)}, maksimum {rupiah(DEMO_MAX)}; saldo dan pengajuan menunggu divalidasi.</p>
      <button type="button" className={secondary} onClick={()=>go("Pengaturan")}>Atur rekening & verifikasi contoh</button>
      <form onSubmit={e=>{e.preventDefault();payoutSubmit();}} className="space-y-3">
        <label className="block text-sm font-semibold">Nominal penarikan contoh<input aria-label="Nominal penarikan contoh" className={field} inputMode="numeric" value={payout} onChange={e=>setPayout(e.target.value.replace(/[^0-9]/g,"").slice(0,9))}/></label>
        <button type="button" className={secondary} onClick={()=>setPayout(String(totals.available))}>Tarik semua saldo contoh</button>
        <label className="block text-sm font-semibold">Catatan contoh (opsional, bukan data pribadi)<textarea maxLength={120} className={field} value={note} onChange={e=>setNote(e.target.value)}/></label>
        <p className="text-xs text-slate-600">{payoutError(state,Number(payout))||"Nominal contoh valid."}</p><button type="submit" className={primary}>Ajukan simulasi pencairan</button>
      </form>
      {pending&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm">Pengajuan DEMO menunggu. Pengajuan ganda ditolak. Tidak ada rekening atau dana nyata.</p>}
      <h3 className="font-bold">Riwayat pencairan contoh</h3>{state.payouts.map(x=><p className="border-b pb-2 text-sm" key={x.id}>{x.id} · {rupiah(x.amount)} · {x.status==="paid"?"Selesai":"Menunggu"} (contoh)</p>)}
    </section>}
    {tab==="Notifikasi"&&<>
      <section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><BellRing size={22}/> Perangkat & notifikasi Mitra — Demo</h2><p className="text-sm">Status perangkat contoh: <strong>{state.device?"Terhubung (simulasi)":"Belum terhubung"}</strong>. Tidak ada token perangkat, OTP, atau registrasi Firebase.</p>
        <button type="button" className={primary} onClick={()=>result(toggleDemoDevice(state),state.device?"Perangkat contoh dilepas.":"Perangkat contoh terhubung secara lokal.")}>{state.device?"Lepas perangkat contoh":"Hubungkan perangkat contoh"}</button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.voice} onChange={e=>update({voice:e.target.checked,...(!e.target.checked?{speakLocked:false}:{})})}/> Suara donasi (simulasi pengaturan)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.speakLocked} disabled={!state.voice} onChange={e=>update({speakLocked:e.target.checked})}/> Bacakan nominal saat layar terkunci (contoh)</label>
        <p className="text-xs text-slate-600">Contoh web tidak menghasilkan suara, notifikasi Android atau pesan FCM. Pada versi Android yang memiliki fitur Uji notifikasi lokal, buka Beranda → Akun dan privasi → Uji notifikasi lokal untuk contoh OS tanpa transaksi. Suara nominal/FCM aktual memerlukan perangkat Mitra asli yang sah.</p>
        <button type="button" className={primary} onClick={notificationTest}>Simulasi notifikasi Rp1.000</button>
      </section>
      <section className={box}><h2 className="font-bold">Kotak pemberitahuan contoh ({state.alerts.filter(x=>!x.read).length} belum dibaca)</h2>
        <div className="flex flex-wrap gap-2">{(["all","donasi","mitra","kabar"] as const).map(x=><button type="button" key={x} className={secondary} aria-pressed={inbox===x} onClick={()=>setInbox(x)}>{x==="all"?"Semua":x}</button>)}</div>
        <button type="button" className={secondary} onClick={()=>setState(s=>markDemoAlert(s))}>Tandai semua dibaca</button>
        {state.alerts.filter(x=>inbox==="all"||x.kind===inbox).map(x=><article key={x.id} className={"rounded-lg p-3 "+(x.read?"bg-slate-50":"bg-emerald-50")}><strong className="text-sm">{x.title}</strong><p className="text-xs">{x.detail}</p>{!x.read&&<button type="button" onClick={()=>setState(s=>markDemoAlert(s,x.id))} className="mt-2 text-xs underline">Tandai dibaca</button>}</article>)}
      </section>
    </>}
    {tab==="Akun"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><Users size={22}/> Akun donatur — Demo</h2><p className="font-bold">{state.name} · {state.nickname}</p><p className="text-sm">Profil rekaan, bukan identitas akun login.</p>
      <div className="grid grid-cols-2 gap-2"><Metric label="Total donasi contoh" value={hide?"••••":rupiah(totals.personal)}/><Metric label="Target bulanan contoh" value={hide?"••••":rupiah(state.goal)}/></div><button type="button" className={secondary} onClick={()=>setHide(!hide)}>{hide?"Tampilkan nominal":"Sembunyikan nominal"}</button>
      <progress className="w-full accent-emerald-700" max={state.goal} value={Math.min(state.goal,totals.personal)} aria-label="Progres target contoh"/>
      <div className="grid grid-cols-2 gap-2">{(["Donasi Saya","Kuitansi","Favorit","Notifikasi","Pengaturan","Pembayaran contoh"] as Tab[]).map(x=><button type="button" className={secondary} key={x} onClick={()=>go(x)}>{x}</button>)}</div>
    </section>}
    {tab==="Donasi Saya"&&<section className={box}><h2 className="text-xl font-bold">Donasi Saya — Demo</h2>
      <div className="flex flex-wrap gap-2">{(["all","paid","pending","expired"] as const).map(x=><button type="button" key={x} className={secondary} aria-pressed={filter===x} onClick={()=>setFilter(x)}>{x==="all"?"Semua":statusLabels[x]}</button>)}</div>
      <label className="block text-sm font-semibold">Cari program atau transaksi contoh<input className={field} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="flex gap-2"><button type="button" className={secondary} onClick={()=>{setFilter("all");setQuery("");}}>Atur ulang</button><button type="button" className={secondary} disabled={!rows.length} onClick={()=>downloadExample("DEMO-riwayat-donasi.csv","DEMO,BUKAN TRANSAKSI NYATA\nID,Program,Nominal,Status\n"+rows.map(x=>[x.id,x.title,x.amount,x.status].join(",")).join("\n"),"text/csv;charset=utf-8")}>Unduh CSV contoh</button></div>
      <DonationRows rows={rows} onReceipt={openReceipt}/>
    </section>}
    {tab==="Kuitansi"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><Receipt size={22}/> Kuitansi — Demo</h2>
      <label className="block text-sm font-semibold">Pilih donasi berhasil contoh<select className={field} value={receipt?.id||""} onChange={e=>setReceiptId(e.target.value)}>{receipts.map(x=><option key={x.id} value={x.id}>{x.id} · {x.title}</option>)}</select></label>
      {receipt&&<><pre className="whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 p-4 text-sm">{demoReceipt(receipt)}</pre><button type="button" className={primary} onClick={()=>downloadExample("DEMO-kuitansi-tidak-sah.txt",demoReceipt(receipt))}>Unduh kuitansi contoh</button><button type="button" className={secondary} onClick={()=>window.print()}>Cetak contoh (bukan kuitansi sah)</button></>}
    </section>}
    {tab==="Favorit"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><Heart size={22}/> Program Favorit — Demo</h2><p className="text-sm">{state.favoriteIds.length} program contoh disimpan dalam sesi ini.</p>{PROGRAMS.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2"><strong className="text-sm">{p.title}</strong><button type="button" aria-pressed={state.favoriteIds.includes(p.id)} className={secondary} onClick={()=>setState(s=>toggleDemoFavorite(s,p.id))}>{state.favoriteIds.includes(p.id)?"Hapus favorit":"Tambah favorit"}</button><button type="button" className={secondary} onClick={()=>{setProgram(p.id);go("Pembayaran contoh");}}>Lihat donasi contoh</button></div>)}</section>}
    {tab==="Pengaturan"&&<section className={box}><h2 className="flex items-center gap-2 text-xl font-bold"><Settings size={22}/> Pengaturan — Demo</h2>
      <p className="text-sm">Gunakan contoh fiktif saja; tidak ada perubahan profil Supabase, nomor, rekening, email, atau sandi akun login.</p>
      <label className="block text-sm font-semibold">Nama contoh<input className={field} value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label>
      <label className="block text-sm font-semibold">Nama panggilan contoh<input className={field} value={nickname} maxLength={16} onChange={e=>setNickname(e.target.value)}/></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.verified} onChange={e=>update({verified:e.target.checked,...(!e.target.checked?{device:false}:{})})}/> Simulasi verifikasi WhatsApp (tanpa pesan/nomor)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.bank} onChange={e=>update({bank:e.target.checked})}/> Gunakan rekening contoh Bank Demo ••••0000</label>
      <label className="block text-sm font-semibold">Target sedekah bulanan contoh<input className={field} inputMode="numeric" value={goal} onChange={e=>setGoal(e.target.value.replace(/[^0-9]/g,"").slice(0,9))}/></label>
      <button type="button" className={primary} onClick={()=>{const n=Number(goal);if(!name.trim()||!nickname.trim()||!Number.isSafeInteger(n)||n<1000||n>100000000){setError("Nama, nama panggilan, dan target contoh Rp1.000–Rp100.000.000 harus valid.");setMessage("");return;}update({name:name.trim(),nickname:nickname.trim(),goal:n});setError("");setMessage("Pengaturan contoh disimpan hanya dalam sesi ini.");}}>Simpan pengaturan contoh</button>
      <button type="button" className={secondary} onClick={()=>setMessage("DEMO — validasi perubahan sandi contoh berhasil. Sandi akun login tidak diubah atau dibaca.")}>Simulasi perubahan sandi (tanpa data sandi)</button>
      <p className="text-xs text-slate-600">Penghapusan akun asli tetap melalui halaman informasi resmi; demo tidak mengirim permintaan atau menghapus akun.</p><Link href="/hapus-akun" prefetch={false} className="block text-sm underline">Lihat panduan penghapusan akun</Link>
    </section>}
    {tab==="Pembayaran contoh"&&<section className={box}><h2 className="text-xl font-bold">Pembayaran donasi — Demo</h2><p className="rounded-lg bg-amber-50 p-3 text-sm">Hanya latihan pilihan program, nominal, metode, validasi, dan status berhasil. Tidak menampilkan QRIS atau rekening pembayaran asli.</p>
      <label className="block text-sm font-semibold">Program contoh<select className={field} value={program} onChange={e=>setProgram(e.target.value)}>{PROGRAMS.map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select></label>
      <label className="block text-sm font-semibold">Nominal donasi contoh<input className={field} inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value.replace(/[^0-9]/g,"").slice(0,9))}/></label>
      <label className="block text-sm font-semibold">Metode contoh<select className={field} value={method} onChange={e=>setMethod(e.target.value as "qris"|"bank")}><option value="qris">QRIS (simulasi)</option><option value="bank">Transfer bank (simulasi)</option></select></label>
      <p className="text-sm">Ringkasan contoh: {rupiah(Number(amount)||0)} · {method==="qris"?"QRIS":"Transfer bank"} — tidak dapat dibayar.</p>
      <button type="button" className={primary} onClick={paymentTest}>Simulasikan pembayaran berhasil</button><button type="button" className={secondary} onClick={()=>go("Donasi Saya")}>Lihat riwayat donasi contoh</button>
    </section>}
    <Link href="/" prefetch={false} className="block py-2 text-center font-semibold underline">Kembali ke BMA</Link>
  </main>;
}
