import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as host from '../lib/payment-host.ts';
import * as core from '../lib/fundraiser/core.ts';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
function compile(p,mocks){
 const js=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',js)(name=>{assert.ok(Object.hasOwn(mocks,name),name);return mocks[name]},mod,mod.exports);
 return mod.exports;
}
function request(url,method='GET',cookie=''){
 return {url,method,nextUrl:new URL(url),headers:new Headers(cookie?{cookie}:{})};
}
test('canonical campaign destination fixed exact www; GET only and path/query intact',()=>{
 const output=host.canonicalCampaignNavigation('https://bma.or.id/campaign/sedekah-subuh?utm_source=mock&ref=old&tag=a&tag=b','GET','validcode');
 const url=new URL(output);
 assert.equal(url.origin,'https://www.bma.or.id');assert.equal(url.pathname,'/campaign/sedekah-subuh');
 assert.equal(url.searchParams.get('ref'),'validcode');assert.equal(url.searchParams.get('utm_source'),'mock');assert.deepEqual(url.searchParams.getAll('tag'),['a','b']);
 for(const invalid of ['https://bma.or.id.evil.invalid/campaign/a','https://attacker@bma.or.id/campaign/a','http://bma.or.id/campaign/a','https://bma.or.id:8443/campaign/a','https://www.bma.or.id/campaign/a','https://bma.or.id/program','https://bma.or.id/campaignx/a','https://bma.or.id//evil.invalid/campaign/a','not a URL']){
  assert.equal(host.canonicalCampaignNavigation(invalid,'GET','validcode'),null,invalid);
 }
 for(const method of ['POST','HEAD','PUT','DELETE'])assert.equal(host.canonicalCampaignNavigation('https://bma.or.id/campaign/a',method,'validcode'),null);
 // Untrusted destination-like query has no authority over redirect host/path.
 const trap=new URL(host.canonicalCampaignNavigation('https://bma.or.id/campaign/a?redirect=https%3A%2F%2Fevil.invalid','GET',''));
 assert.equal(trap.origin,'https://www.bma.or.id');assert.equal(trap.pathname,'/campaign/a');
});
test('exact Supabase SSR cookie name is a re-login hint only; no PKCE or token forwarding',()=>{
 const project='https://fixture-project.supabase.co';
 const key='sb-fixture-project-auth-token';
 for(const cookie of [key+'=synthetic',key+'.0=synthetic; '+key+'.1=synthetic','other=value; '+key+'=synthetic']){
  assert.equal(host.hasSupabaseSessionHint(cookie,project),true);
 }
 for(const cookie of ['other=synthetic',key+'-code-verifier=synthetic',key+'.x=synthetic','sb-other-auth-token=synthetic','other='+key+'=synthetic']){
  assert.equal(host.hasSupabaseSessionHint(cookie,project),false);
 }
 assert.equal(host.hasSupabaseSessionHint(key+'=synthetic','not URL'),false);
 const destination=host.canonicalCampaignNavigation('https://bma.or.id/campaign/a?utm=test&ref=old','GET','valid123',true);
 const url=new URL(destination);
 assert.equal(url.origin,'https://www.bma.or.id');assert.equal(url.pathname,'/login');
 assert.equal(url.searchParams.get('reason'),'canonical-payment');
 assert.equal(url.searchParams.get('redirect'),'/campaign/a?utm=test&ref=valid123');
 const auth=compile('lib/auth-destination.ts',{});
 assert.equal(auth.authDestination(url.searchParams.get('redirect')), '/campaign/a?utm=test&ref=valid123');
 assert(!destination.includes('synthetic'));
 const long=new URL(host.canonicalCampaignNavigation('https://bma.or.id/campaign/a?utm='+('x'.repeat(1500)),'GET','valid123',true));
 assert.equal(long.searchParams.get('redirect'),'/campaign/a?ref=valid123');
 assert.equal(host.canonicalCampaignNavigation('https://bma.or.id/auth/callback?code=synthetic','GET','',true),null);
 assert.equal(host.canonicalCampaignNavigation('https://bma.or.id/payment?order_id=synthetic','GET','',true),null);
 assert.equal(host.canonicalCampaignNavigation('https://bma.or.id/campaign/a','POST','',true),null);
 assert.equal(host.canonicalCampaignNavigation('https://www.bma.or.id/campaign/a','GET','',true),null);
});
test('actual middleware stage-off unchanged; enabled exact GET validates new referral or existing apex attribution',()=>{
 const original=process.env.BMA_PRIVATE_STORAGE_V1, project=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const referrals=compile('lib/referral.ts',{'./fundraiser/core':core});
 const redirects=[],writes=[];
 const mw=compile('middleware.ts',{'next/server':{NextResponse:{
  redirect:(url,init)=>{redirects.push({url,init});return {kind:'redirect',url,init}},
  next:()=>({kind:'next',cookies:{set:(...args)=>writes.push(args)}}),
 }},'./lib/referral':referrals,'./lib/payment-host':host});
 try{
  process.env.NEXT_PUBLIC_SUPABASE_URL='https://fixture-project.supabase.co';
  delete process.env.BMA_PRIVATE_STORAGE_V1;
  assert.equal(mw.middleware(request('https://bma.or.id/campaign/a?ref=Valid123')).kind,'next');
  assert.equal(mw.middleware(request('https://bma.or.id/campaign/a?ref=Valid123','GET','sb-fixture-project-auth-token.0=synthetic')).kind,'next');
  assert.equal(writes.at(-1)[1],'valid123');assert.equal(redirects.length,0);
  process.env.BMA_PRIVATE_STORAGE_V1='enabled';
  let out=mw.middleware(request('https://bma.or.id/campaign/a?ref=New123&utm_source=one','GET','bma_ref=old123'));
  assert.equal(out.kind,'redirect');assert.equal(out.init.status,307);assert.equal(out.init.headers['Cache-Control'],'private, no-store');
  assert.equal(new URL(out.url).searchParams.get('ref'),'new123');assert.equal(new URL(out.url).searchParams.get('utm_source'),'one');
  out=mw.middleware(request('https://bma.or.id/campaign/a?utm_source=one','GET','bma_ref=old123'));
  assert.equal(new URL(out.url).searchParams.get('ref'),'old123');
  out=mw.middleware(request('https://bma.or.id/campaign/a','GET','sb-fixture-project-auth-token.0=synthetic; bma_ref=old123'));
  assert.equal(new URL(out.url).pathname,'/login');
  assert.equal(new URL(out.url).searchParams.get('redirect'),'/campaign/a?ref=old123');
  assert.equal(out.init.headers['Cache-Control'],'private, no-store');
  assert(!out.url.includes('synthetic'));
  out=mw.middleware(request('https://bma.or.id/campaign/a?ref=https%3A%2F%2Fevil.invalid','GET','bma_ref=old123'));
  assert.equal(new URL(out.url).searchParams.get('ref'),'old123');
  out=mw.middleware(request('https://bma.or.id/campaign/a?ref=https%3A%2F%2Fevil.invalid'));
  assert.equal(new URL(out.url).searchParams.has('ref'),false);
  out=mw.middleware(request('https://www.bma.or.id/campaign/a?ref=old123'));
  assert.equal(out.kind,'next');assert.equal(writes.at(-1)[1],'old123');
  assert.equal(mw.middleware(request('https://bma.or.id/campaign/a','POST')).kind,'next');
  assert.equal(mw.middleware(request('https://evil.invalid/campaign/a','GET')).kind,'next');
  assert(mw.config.matcher.includes('/campaign/:path*'));
 }finally{if(original===undefined)delete process.env.BMA_PRIVATE_STORAGE_V1;else process.env.BMA_PRIVATE_STORAGE_V1=original;if(project===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=project}
});
test('canonical payment requests demand exact HTTPS www and matching configured site',()=>{
 for(const invalid of ['https://bma.or.id/api/checkout','http://www.bma.or.id/api/checkout','https://www.bma.or.id:8443/api/checkout','https://external.invalid/api/checkout','https://a@www.bma.or.id/api/checkout']){
  assert.equal(host.isCanonicalPaymentRequest(invalid,'https://www.bma.or.id'),false,invalid);
 }
 assert(host.isCanonicalPaymentRequest('https://www.bma.or.id/api/checkout','https://www.bma.or.id/'));
 assert(host.isCanonicalPaymentRequest('https://www.bma.or.id/api/donate',undefined));
 for(const config of ['https://bma.or.id','https://evil.invalid','https://www.bma.or.id/program','https://www.bma.or.id/?q=x','https://a@www.bma.or.id','nonsense'])assert.equal(host.isCanonicalPaymentRequest('https://www.bma.or.id/api/checkout',config),false,config);
});
test('public checkout wrapper legacy body unchanged and stage rejects host/config before original handler',async()=>{
 let enabled=false,misconfigured=false,calls=0;
 const original=process.env.NEXT_PUBLIC_SITE_URL;
 const route=compile('app/api/checkout/route.ts',{
  'server-only':{},'next/server':{NextResponse:Response},
  '@/lib/private-storage-stage2':{privateStorageEnabled:()=>{if(misconfigured)throw Error('missing gate');return enabled}},
  '@/lib/payment-host':host,'@/lib/internal/payment-checkout':{POST:async req=>{calls++;return Response.json({body:await req.json()})}},
 });
 const req=url=>new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:'{"synthetic":true}'});
 try{
  process.env.NEXT_PUBLIC_SITE_URL='https://www.bma.or.id';
  assert.deepEqual(await(await route.POST(req('https://bma.or.id/api/checkout'))).json(),{body:{synthetic:true}});assert.equal(calls,1);
  enabled=true;
  for(const url of ['https://bma.or.id/api/checkout','https://evil.invalid/api/checkout','http://www.bma.or.id/api/checkout']){
   const res=await route.POST(req(url));assert.equal(res.status,409);assert.equal(res.headers.has('location'),false);assert.equal(calls,1);
  }
  process.env.NEXT_PUBLIC_SITE_URL='https://bma.or.id';
  assert.equal((await route.POST(req('https://www.bma.or.id/api/checkout'))).status,409);assert.equal(calls,1);
  process.env.NEXT_PUBLIC_SITE_URL='https://www.bma.or.id';
  assert.deepEqual(await(await route.POST(req('https://www.bma.or.id/api/checkout'))).json(),{body:{synthetic:true}});assert.equal(calls,2);
  misconfigured=true;assert.equal((await route.POST(req('https://www.bma.or.id/api/checkout'))).status,503);assert.equal(calls,2);
  assert.deepEqual([route.dynamic,route.revalidate,route.runtime,route.maxDuration],['force-dynamic',0,'nodejs',60]);
 }finally{if(original===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=original}
});
test('actual legacy donate rejects host/config before parsing or calling provider when phase2 enabled',async()=>{
 let providerCalls=0;
 const previousFetch=globalThis.fetch,previousSite=process.env.NEXT_PUBLIC_SITE_URL;
 globalThis.fetch=async()=>{providerCalls++;throw Error('unexpected provider')};
 const route=compile('app/api/donate/route.ts',{
  'next/server':{NextResponse:Response},
  '@sanity/client':{createClient:()=>({})},'@supabase/supabase-js':{createClient:()=>({})},'@supabase/ssr':{createServerClient:()=>({})},
  '@/lib/fundraiser/server':{resolveReferral:()=>{throw Error('unexpected referral lookup')}},'next/headers':{cookies:()=>{throw Error('unexpected cookies')}},
  'node:crypto':{randomUUID:()=> 'synthetic'},'@/lib/private-storage-stage2':{newDonationStorageFields:()=>({_id:'bmaPrivate.record.synthetic'})},
  '@/lib/payment-authority':{issuePaymentCapability:()=>{throw Error('unexpected capability')}},'@/lib/payment-host':host,
 });
 const req=url=>new Request(url,{method:'POST',body:'not-json'});
 try{
  process.env.NEXT_PUBLIC_SITE_URL='https://www.bma.or.id';
  assert.equal((await route.POST(req('https://bma.or.id/api/donate'))).status,409);
  process.env.NEXT_PUBLIC_SITE_URL='https://bma.or.id';
  assert.equal((await route.POST(req('https://www.bma.or.id/api/donate'))).status,409);
  assert.equal(providerCalls,0);
 }finally{globalThis.fetch=previousFetch;if(previousSite===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=previousSite}
});
