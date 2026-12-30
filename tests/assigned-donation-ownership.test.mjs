import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as owner from '../lib/donation-ownership.ts';
import * as capability from '../lib/payment-capability.ts';
import * as compat from '../lib/sanity-storage-compat.ts';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
function compile(p,mocks){
 const js=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',js)(name=>{assert.ok(Object.hasOwn(mocks,name),name);return mocks[name]},mod,mod.exports);
 return mod.exports;
}
const user={id:'synthetic-owner',email:'synthetic@example.invalid',email_confirmed_at:'mock'};
const order='synthetic-order?x=y#fragment';
const expectedPath='/payment?order_id='+encodeURIComponent(order);
function authorityHarness(rows={},absent=new Set(),authUser=user,throwKeys=new Set()){
 const queries=[];
 const db={
  auth:{getUser:async()=>({data:{user:authUser},error:null})},
  from(table){
   assert.equal(table,'donations');
   const q={table,columns:null,filters:[]};
   const query={
    select(columns){q.columns=columns;return query},
    eq(k,v){q.filters.push([k,v]);return query},
    async limit(n){q.limit=n;queries.push(q);
     assert.equal(q.columns,'user_id');
     assert.deepEqual(q.filters[1],['user_id',user.id]);
     const [key,value]=q.filters[0];
     if(throwKeys.has(key))throw Error('synthetic unavailable column');
     if(absent.has(key))return {error:{code:'42703'},data:null};
     return {error:null,data:rows[key+'|'+value]||[]};
    },
   };
   return query;
  }
 };
 const actual=compile('lib/payment-authority.ts',{
  'server-only':{},'next/headers':{cookies:async()=>({getAll:()=>[],get:()=>undefined})},
  '@supabase/ssr':{createServerClient:()=>db},'./payment-capability':capability,
  './private-storage-stage2':{privateStorageEnabled:()=>true,storageReader:()=>({fetch:async()=>[{}]})},
  './sanity-storage-compat':compat,'./donation-ownership':owner,
 });
 return {actual,queries};
}
async function withSyntheticEnv(fn){
 const keys=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY'];
 const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.invalid';
 process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='synthetic-placeholder';
 try{return await fn()}finally{for(const k of keys){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}}
}
test('assigned owner proof selects only user_id and independently falls back when invoice column is missing',()=>withSyntheticEnv(async()=>{
 const h=authorityHarness({['order_id|'+order]:[{user_id:user.id}]},new Set(['invoice_id']));
 assert.equal(await h.actual.canViewPayment(order,undefined,undefined),true);
 assert.deepEqual(h.queries.map(q=>q.filters[0]),[['invoice_id',order],['order_id',order]]);
 assert(h.queries.every(q=>q.columns==='user_id'));
}));
test('no invoice/order fields: exact server-written BMA checkout payment_url remains an assigned-owner proof',()=>withSyntheticEnv(async()=>{
 for(const origin of ['https://www.bma.or.id','https://bma.or.id']){
  const h=authorityHarness({['payment_url|'+origin+expectedPath]:[{user_id:user.id}]},new Set(['order_id']),user,new Set(['invoice_id']));
  assert.equal(await h.actual.canViewPayment(order,undefined,undefined),true);
  assert(h.queries.some(q=>q.filters[0][0]==='payment_url'&&q.filters[0][1]===origin+expectedPath));
 }
 const source=read('lib/internal/payment-checkout.ts');assert.match(source,/payment_url:\s*paymentUrl/);assert.match(source,/paymentUrl:\s*`\$\{SITE_URL\}\/payment\?order_id=\$\{encodeURIComponent\(orderId\)\}`/);
}));
test('arbitrary host/path/query, provider transaction identifier, unassigned or cross-account rows never prove ownership',()=>withSyntheticEnv(async()=>{
 for(const falseUrl of ['https://evil.invalid'+expectedPath,'http://www.bma.or.id'+expectedPath,'https://www.bma.or.id/thank-you?order_id='+encodeURIComponent(order),'https://www.bma.or.id'+expectedPath+'&extra=1',order,'provider-id']){
  const h=authorityHarness({['payment_url|'+falseUrl]:[{user_id:user.id}]},new Set(['invoice_id','order_id']));
  assert.equal(await h.actual.canViewPayment(order,undefined,undefined),false,falseUrl);
  assert.deepEqual(h.queries.filter(q=>q.filters[0][0]==='payment_url').map(q=>q.filters[0][1]),['https://www.bma.or.id'+expectedPath,'https://bma.or.id'+expectedPath]);
 }
 for(const rows of [[{user_id:null,donor_email:user.email}],[{user_id:'other-account',donor_email:user.email}],[{user_id:user.id},{user_id:null}]]){
  const h=authorityHarness({['invoice_id|'+order]:rows});
  assert.equal(await h.actual.canViewPayment(order,undefined,undefined),false);
 }
 const h=authorityHarness({},new Set(),null);
 assert.equal(await h.actual.canViewPayment(order,undefined,undefined),false);assert.equal(h.queries.length,0);
}));
test('account history and receipts filter exactly assigned user_id even if a mock returns unassigned/cross-account rows',async()=>{
 const member=compile('lib/member.ts',{'./donation-ownership':owner});
 const calls=[];
 const assigned={id:'assigned',user_id:user.id,status:'success',donor_name:'synthetic'};
 const db={from(table){calls.push(['from',table]);const q={
  select(cols){calls.push(['select',cols]);return q},eq(k,v){calls.push(['eq',k,v]);return q},order(){return q},
  async range(){return {data:[assigned,{id:'unassigned',user_id:null,donor_email:user.email},{id:'other',user_id:'different',donor_email:user.email}],error:null}},
 };return q}};
 assert.deepEqual(await member.fetchMyDonations(db,user),[assigned]);
 assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','user_id',user.id]]);
 assert(!calls.some(c=>c[0]==='or'||c[0]==='is'));
 const old=calls.length;await assert.rejects(member.fetchMyDonations(db,{email:user.email}),/Identitas akun/);assert.equal(calls.length,old);
 assert(!owner.ownsDonationRow({user_id:null},{id:user.id}));assert(!owner.ownsDonationRow({user_id:''},{id:''}));
});
