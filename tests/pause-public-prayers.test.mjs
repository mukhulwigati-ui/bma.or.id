import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as donorPrayer from '../lib/donor-prayer.ts';
import {GET, POST} from '../app/api/prayers/route.ts';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
function helper() {
  const js=ts.transpileModule(read('lib/private-donor-prayer.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  let id=0;
  const mocks={'server-only':{},'./donor-prayer':donorPrayer,'./private-storage-stage2':{privateStorageEnabled:()=>false,newDonationStorageFields:()=>({})},'./payment-authority':{issuePaymentCapability:()=>{throw Error('unexpected private capability in legacy mode')}},'node:crypto':{randomUUID:()=>('test-'+(++id))}};
  new Function('require','module','exports',js)(key=>{assert.ok(Object.hasOwn(mocks,key),key);return mocks[key]},mod,mod.exports);
  return mod.exports;
}

test('public endpoint returns only empty content; all Amini requests rejected without data dependencies',async()=>{
  for(const req of [undefined,new Request('https://example.test/api/prayers?slug=test')]) {
    const r=await GET(req);
    assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
    assert.deepEqual(await r.json(),{prayers:[]});
  }
  const r=await POST(new Request('https://example.test/api/prayers',{method:'POST',body:'{"key":"test"}'}));
  assert.equal(r.status,403);assert.match(r.headers.get('Cache-Control'),/no-store/);
  assert.equal((await r.json()).ok,false);
});
test('consent needed for optional valid prayer, with legacy opt-in accepted privately',()=>{
  const {readPrayerSubmission}=helper();
  const text='Semoga damai.';
  assert.deepEqual(readPrayerSubmission({prayerText:text}),{text:'',error:''});
  assert.deepEqual(readPrayerSubmission({prayerPrivate:true,prayerText:text}),{text,error:''});
  assert.deepEqual(readPrayerSubmission({prayerPublic:true,prayerText:text}),{text,error:''});
  for(const x of ['', 'x@y.com', 'https://example.test','a'.repeat(281)])assert.ok(readPrayerSubmission({prayerPrivate:true,prayerText:x}).error);
});
test('normal payment document unchanged; optional prayer written atomically to authenticated-only dotted ID',async()=>{
  const {saveDonationWithPrivatePrayer}=helper();
  const donation={_type:'donationTransaction',orderId:'synthetic',amount:1000,donorName:'Synthetic'};
  const docs=[];let committed=0;
  const transaction={create(d){docs.push(d);return this},async commit(){committed++}};
  const client={async create(d){docs.push(d);return {_id:'ordinary'}},transaction:()=>transaction};
  assert.deepEqual(await saveDonationWithPrivatePrayer(client,donation,''),{_id:'ordinary'});
  assert.deepEqual(docs,[donation]);assert.equal(committed,0);
  const r=await saveDonationWithPrivatePrayer(client,donation,'Semoga damai.');
  assert.equal(committed,1);
  assert.deepEqual(docs[1],{...donation,_id:r._id,prayerPublic:false});
  assert.match(docs[2]._id,/^private\.bma\.prayer\.[A-Za-z0-9-]+$/);
  assert.equal(docs[2].prayerText,'Semoga damai.');assert.equal(docs[2].donationId,r._id);
  assert.equal(docs[2]._type,'bmaPrivatePrayer');
  assert.equal(docs[2].orderId,'synthetic');
  transaction.commit=async()=>{throw Error('offline')};
  await assert.rejects(saveDonationWithPrivatePrayer(client,donation,'Semoga damai.'),/offline/);
});
test('campaign, receipt, payment projection, checkout and cache have no public prayer surface',()=>{
  const campaign=read('components/CampaignDetailClient.tsx'),receipt=read('app/thank-you/page.tsx'),projection=read('lib/payment-public-view.ts'),checkout=read('lib/internal/payment-checkout.ts');
  assert.doesNotMatch(campaign,/PrayerWall|#doa|prayerPublic\s*:\s*true/);
  assert.match(campaign,/prayerPrivate:true/);assert.match(campaign,/secara pribadi kepada BMA/);
  assert.doesNotMatch(receipt,/prayerText|tx\.prayer|#doa|Doa donatur/);
  assert.doesNotMatch(projection,/prayerText|prayerPublic|prayerHidden|prayer\?:/);
  for(const p of [receipt,read('app/payment/page.tsx')]) {assert.match(p,/await loadPublicPayment\(/);assert.doesNotMatch(p,/await loadPayment\(/);}
  assert.match(checkout,/readPrayerSubmission\(body\)/);assert.match(checkout,/saveDonationWithPrivatePrayer\(sanityClient,/);
  assert.doesNotMatch(checkout,/prayerPublic\s*:\s*true/);
  assert.match(read('public/sw.js'),/CACHE_VERSION = 'v9'/);
  assert.match(read('public/sw.js'),/'\/thank-you'/);
});
