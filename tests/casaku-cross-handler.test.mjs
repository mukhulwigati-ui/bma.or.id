import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as crypto from 'node:crypto';
import * as compat from '../lib/sanity-storage-compat.ts';
import * as ledger from '../lib/private-program-ledger.ts';
import * as core from '../lib/fundraiser/core.ts';
import * as queue from '../lib/fundraiser/push-queue.ts';
function compile(path,mocks){
 const source=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',js)(name=>{assert.ok(Object.hasOwn(mocks,name),'Unexpected dependency: '+name);return mocks[name]},mod,mod.exports);
 return mod.exports;
}
const secret='synthetic-only-hmac-key';
const paymentId='bmaPrivate.record.fixture',ownerId='bmaPrivate.record.owner',programId='program-fixture';
function fixture(initial={}){
 let docs=new Map([
 [paymentId,{_id:paymentId,_rev:'1',_type:'donationTransaction',orderId:'order-fixture',casakuTransactionId:'provider-fixture',status:'pending',paymentProvider:'casaku',paymentVerified:false,amount:1005,totalAmount:1005,programId,programSlug:'fixture',fundraiserPhone:'081234567890',...initial}],
 [ownerId,{_id:ownerId,_rev:'1',_type:'fundraiser',status:'active',fundraiserType:'bma',commissionRate:20,phone:'081234567890',totalDanaDihimpun:0,totalTransaksiSukses:0,totalFee:0,sisaSaldoFee:0}],
 [programId,{_id:programId,_rev:'1',_type:'program',title:'Fixture',collectedRaw:0,collectedAmount:0,donors:[]}]
 ]);
 const get=id=>structuredClone(docs.get(id));
 let sideEffects=0;
 const client={getDocument:async id=>get(id),async fetch(q,p){
  if(q.includes('_type == "fundraiser"'))return get(ownerId);
  if(q.includes('_type == "program"'))return get(programId);
  if(q.includes('donationTransaction'))return q.includes('[0...2]')?[get(paymentId)]:get(paymentId);
  throw Error('Unexpected synthetic query');
 },transaction(){
  const ops=[];const tx={create(doc){ops.push({create:doc});return tx},createIfNotExists(doc){ops.push({create:doc,optional:true});return tx},patch(id,fn){
   const op={id};const p={ifRevisionId(v){op.rev=v;return p},set(v){op.set=v;return p},setIfMissing(v){op.defaults=v;return p},inc(v){op.inc=v;return p},append(k,v){op.append=[k,v];return p}};
   fn(p);ops.push(op);return tx;
  },async commit(){
   const next=new Map([...docs].map(([k,v])=>[k,structuredClone(v)]));
   for(const op of ops){if(op.create){if(next.has(op.create._id)){if(op.optional)continue;throw Error('create conflict')}next.set(op.create._id,{...op.create,_rev:'1'});continue}
   const d=next.get(op.id);if(!d||(op.rev&&d._rev!==op.rev))throw Error('revision conflict');
   for(const [k,v] of Object.entries(op.defaults||{}))if(!(k in d))d[k]=v;
   for(const [k,v] of Object.entries(op.inc||{}))d[k]+=v;
   if(op.append){const [k,v]=op.append;d[k].push(...v)}
   Object.assign(d,op.set||{});d._rev+='*';
   }docs=next;
  }};return tx;
 },patch(id){const tx=client.transaction();let rev,values;return {ifRevisionId(v){rev=v;return this},set(v){values=v;return this},commit(){return tx.patch(id,p=>p.ifRevisionId(rev).set(values)).commit()}}}};
 const enabled=()=>true;
 const common={'node:crypto':crypto,'@sanity/client':{createClient:()=>client}};
 const notify={notifyDonationSuccess:async()=>{sideEffects++;return {sent:true}}},sheet={syncDonationToSheets:async()=>{sideEffects++;return {synced:true}}};
 const settlement=compile('lib/payments/casaku-settlement.ts',{...common,'../sanity-storage-compat':compat,'../private-storage-stage2':{privateStorageEnabled:enabled},'../private-program-ledger':ledger,'../fundraiser/push-queue':queue,'../fundraiser/core':core,'../fundraiser/push':{notifyFundraiser:async()=>{}},'@supabase/supabase-js':{createClient:()=>{throw Error('No network')}}});
 const next={'next/server':{NextResponse:{json:(data,opts)=>Response.json(data,opts)}}};
 const legacy=compile('app/api/callback/route.ts',{...common,...next,'@/lib/sanity-storage-compat':compat,'@/lib/private-storage-stage2':{privateStorageEnabled:enabled},'@/lib/private-program-ledger':ledger});
 const modern=compile('app/api/payments/casaku/webhook/route.ts',{...next,'node:crypto':crypto,'@/lib/payments/casaku-settlement':settlement,'@/lib/payments/casaku-whatsapp':notify,'@/lib/payments/casaku-sheets':sheet});
 const request=(signature=true,amount=1005)=>{
 const body=JSON.stringify({transactionId:'provider-fixture',amount,status:'paid'});
 return new Request('https://fixture.invalid/callback',{method:'POST',body,headers:{'x-casaku-signature':signature?crypto.createHmac('sha256',secret).update(body).digest('hex'):'bad'}});
 };
 return {get,legacy,modern,request,sideEffects:()=>sideEffects};
}
test('signed cross-handler routes preserve one settlement and historical formulas',async()=>{
 const keys=['FONNTE_TOKEN','GOOGLE_SHEET_ID','GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_PRIVATE_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','CASAKU_WEBHOOK_SECRET','SANITY_API_WRITE_TOKEN'];
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));const origFetch=globalThis.fetch;let networkCalls=0;
 try{
 // Explicit inert config; network is forbidden, including accidental provider calls.
 for(const k of ['FONNTE_TOKEN','GOOGLE_SHEET_ID','GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_PRIVATE_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'])delete process.env[k];
 process.env.CASAKU_WEBHOOK_SECRET=secret;process.env.SANITY_API_WRITE_TOKEN='synthetic-only';
 globalThis.fetch=async()=>{networkCalls++;throw Error('Network forbidden in test')};
 for(const preverified of [false,true]){
 const f=fixture({paymentVerified:preverified});
 assert.equal((await f.legacy.POST(f.request(false))).status,401);
 assert.equal((await f.legacy.POST(f.request(true,1004))).status,422);
 assert.equal(f.get(paymentId).status,'pending');assert.equal(f.get(ownerId).sisaSaldoFee,0);
 assert.equal((await f.legacy.POST(f.request())).status,200);
 assert.equal((await f.modern.POST(f.request())).status,200);
 assert.equal((await f.legacy.POST(f.request())).status,200);
 assert.equal(f.get(ownerId).sisaSaldoFee,100);assert.equal(f.get(ownerId).totalTransaksiSukses,1);
 assert.equal(f.get(programId).collectedRaw,1005);assert.equal(f.get(programId).collectedAmount,0);
 assert.equal(f.get(ledger.programLedgerId(programId)).donors.length,1);
 assert.equal(f.sideEffects(),0);
 }
 const f=fixture();
 assert.equal((await f.modern.POST(f.request())).status,200);
 assert.equal((await f.legacy.POST(f.request())).status,200);
 assert.equal(f.get(ownerId).sisaSaldoFee,201);assert.equal(f.get(ownerId).totalTransaksiSukses,1);
 assert.equal(f.get(programId).collectedRaw,1005);assert.equal(f.get(programId).collectedAmount,1005);
 assert.equal(f.get(ledger.programLedgerId(programId)).donors.length,1);
 assert.equal(f.sideEffects(),2);assert.equal(networkCalls,0);
 }finally{globalThis.fetch=origFetch;for(const k of keys){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}}
});
