import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import {createDemoState, summary, payoutError, requestDemoPayout, toggleDemoDevice, simulateDonationAlert,
 simulatePersonalDonation, filterHistory, toggleDemoFavorite, markDemoAlert, demoReceipt, referralExample, PROGRAMS} from "../app/reviewer-demo/model.ts";

test("fictional payout validates verification, bank, amount, available balance and pending request",()=>{
 const s=createDemoState();
 assert.deepEqual(summary(s),{raised:500000,count:3,commission:50000,paid:20000,pending:0,available:30000,personal:35000,views:24});
 assert.match(payoutError({...s,verified:false},10000),/verifikasi/);
 assert.match(payoutError({...s,bank:false},10000),/rekening/);
 for(const n of [0,-1,NaN,Infinity,1.5])assert.match(payoutError(s,n),/nominal/);
 assert.match(payoutError(s,9999),/Minimal/);
 assert.match(payoutError(s,100001),/Maksimal/);
 assert.match(payoutError(s,30001),/saldo/);
 const next=requestDemoPayout(s,10000);
 assert.equal(next.error,"");
 assert.equal(next.state.payouts[0].status,"pending");
 assert.equal(summary(next.state).available,20000);
 assert.equal(summary(next.state).pending,10000);
 assert.equal(summary(s).available,30000);
 assert.match(requestDemoPayout(next.state,10000).error,/menunggu/);
 assert.equal(next.state.payouts[0].id.startsWith("DEMO-"),true);
});
test("reviewer local device, notification, personal donation, history and receipts are synthetic",()=>{
 const s=createDemoState();
 assert.match(toggleDemoDevice({...s,verified:false}).error,/Verifikasi/);
 assert.match(simulateDonationAlert(s).error,/perangkat/);
 const linked=toggleDemoDevice(s).state;
 assert.equal(linked.device,true);
 const alerted=simulateDonationAlert(linked).state;
 assert.equal(alerted.mitra[0].amount,1000);
 assert.match(alerted.alerts[0].title,/DEMO.*Rp1\.000/);
 assert.equal(summary(alerted).raised,501000);
 assert.equal(toggleDemoDevice(alerted).state.device,false);
 assert.match(simulatePersonalDonation(s,"bad",1000,"bank").error,/Pilih/);
 assert.match(simulatePersonalDonation(s,PROGRAMS[0].id,999,"qris").error,/Pilih/);
 const paid=simulatePersonalDonation(s,PROGRAMS[0].id,1000,"qris").state;
 assert.equal(paid.personal[0].status,"paid");
 assert.equal(summary(paid).personal,36000);
 assert.equal(filterHistory(paid.personal,"paid","DEMO-D-10").length,1);
 assert.match(demoReceipt(paid.personal[0]),/DEMO — BUKAN KUITANSI SAH/);
 assert.equal(demoReceipt(s.personal[2]),"");
 assert.equal(toggleDemoFavorite(s,PROGRAMS[0].id).favoriteIds.length,0);
 assert.equal(toggleDemoFavorite(s,PROGRAMS[1].id).favoriteIds.length,2);
 assert.ok(markDemoAlert(s).alerts.every(x=>x.read));
 assert.equal(new URL(referralExample(PROGRAMS[0].id)).hostname,"example.invalid");
 assert.equal(new URL(referralExample("https://malicious.test")).hostname,"example.invalid");
 assert.equal(createDemoState().personal.length,4);
});
test("review experience has no production API, storage, device credentials or real payment paths",()=>{
 for(const file of ["model.ts","ReviewerDemo.tsx"]){
  const text=fs.readFileSync(new URL("../app/reviewer-demo/"+file,import.meta.url),"utf8");
  assert.doesNotMatch(text,/\bfetch\s*\(|XMLHttpRequest|createClient|\/api\/|sanity\.|localStorage|sessionStorage|new Notification\(|sendBeacon|serviceWorker|FirebaseMessaging|window\.location\s*=/);
  assert.doesNotMatch(text,/https?:\/\/(?:www\.)?bma\.or\.id|https?:\/\/wa\.me/);
 }
});
test("actual reviewer UI navigates every restricted synthetic flow without any external requests", async()=>{
 const require=createRequire(import.meta.url);
 const ts=require("typescript");
 const {JSDOM}=require("jsdom");
 const dom=new JSDOM("<!doctype html><div id='root'></div>",{url:"https://example.test/reviewer-demo"});
 const old=Object.fromEntries(["window","document","navigator","IS_REACT_ACT_ENVIRONMENT"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const copied=[];
 Object.defineProperty(dom.window.navigator,"clipboard",{value:{writeText:async text=>copied.push(text)}});
 Object.defineProperty(globalThis,"window",{value:dom.window,configurable:true,writable:true});
 Object.defineProperty(globalThis,"document",{value:dom.window.document,configurable:true,writable:true});
 Object.defineProperty(globalThis,"navigator",{value:dom.window.navigator,configurable:true,writable:true});
 Object.defineProperty(globalThis,"IS_REACT_ACT_ENVIRONMENT",{value:true,configurable:true,writable:true});
 const React=require("react");const {createRoot}=require("react-dom/client");
 const model=await import("../app/reviewer-demo/model.ts");
 const source=fs.readFileSync(new URL("../app/reviewer-demo/ReviewerDemo.tsx",import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const compiled={exports:{}};
 const req=key=>key==="./model"?model:key==="next/link"?props=>React.createElement("a",{href:props.href},props.children):require(key);
 new Function("require","module","exports",js)(req,compiled,compiled.exports);
 const root=createRoot(dom.window.document.getElementById("root"));
 const body=()=>dom.window.document.body.textContent;
 async function click(label){
   const matches=[...dom.window.document.querySelectorAll("button")].filter(b=>b.textContent.trim()===label);
   assert.ok(matches.length,"Missing demo button: "+label);
   await React.act(async()=>{matches[0].click()});
 }
 try{
   await React.act(async()=>{root.render(React.createElement(compiled.exports.default))});
   assert.match(body(),/Fundraiser Center — Demo/);
   await click("Referral");assert.match(body(),/example\.invalid/);
   await click("Salin tautan contoh");assert.equal(new URL(copied[0]).hostname,"example.invalid");
   await click("Buat QR contoh");
   for(let i=0;i<30&&!dom.window.document.querySelector('img[alt="QR alamat contoh tidak aktif"]');i++)await React.act(async()=>{await new Promise(resolve=>setTimeout(resolve,100))});
   assert.ok(dom.window.document.querySelector('img[alt="QR alamat contoh tidak aktif"]'),body());
   await click("Pencairan");await click("Ajukan simulasi pencairan");assert.match(body(),/Pengajuan pencairan DEMO tersimpan/);
   await click("Ajukan simulasi pencairan");assert.match(body(),/pengajuan demo yang masih menunggu/i);
   await click("Notifikasi");await click("Hubungkan perangkat contoh");await click("Simulasi notifikasi Rp1.000");assert.match(body(),/DEMO — Donasi simulasi Rp1\.000/);
   await click("Tandai semua dibaca");assert.match(body(),/0 belum dibaca/);
   await click("Lepas perangkat contoh");assert.match(body(),/Belum terhubung/);
   await click("Akun");assert.match(body(),/Akun donatur — Demo/);
   await click("Donasi Saya");assert.match(body(),/DEMO-D-001/);
   await click("Kuitansi");assert.match(body(),/DEMO — BUKAN KUITANSI SAH/);
   await click("Favorit");await click("Hapus favorit");assert.match(body(),/0 program contoh/);
   await click("Pengaturan");await click("Simpan pengaturan contoh");assert.match(body(),/disimpan hanya dalam sesi ini/);
   await click("Simulasi perubahan sandi (tanpa data sandi)");assert.match(body(),/Sandi akun login tidak diubah atau dibaca/);
   await click("Pembayaran contoh");await click("Simulasikan pembayaran berhasil");assert.match(body(),/Pembayaran DEMO berhasil disimulasikan/);
   await click("Donasi Saya");assert.match(body(),/DEMO-D-12/);
   await click("Reset semua contoh");assert.match(body(),/Fundraiser Center — Demo/);
 }finally{
   await React.act(async()=>{root.unmount()});dom.window.close();
   for(const [key,descriptor] of Object.entries(old)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
 }
});
