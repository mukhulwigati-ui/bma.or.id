import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as compat from '../lib/sanity-storage-compat.ts';
import * as ledger from '../lib/private-program-ledger.ts';
import * as push from '../lib/fundraiser/push-queue.ts';
import * as prayer from '../lib/donor-prayer.ts';
import * as capability from '../lib/payment-capability.ts';
import {ownsDonationRow} from '../lib/donation-ownership.ts';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
function compile(p,mocks){
 const js=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',js)(name=>{assert.ok(Object.hasOwn(mocks,name),name);return mocks[name]},mod,mod.exports);
 return mod.exports;
}
class MockStore {
 constructor(docs){this.docs=new Map(docs.map(d=>[d._id,structuredClone(d)]))}
 async getDocument(id){const d=this.docs.get(id);return d?structuredClone(d):undefined}
 transaction(){
  const store=this, actions=[];
  const tx={
    create(d){actions.push({create:d});return tx},
    patch(id,f){const ops={id};const patch={ifRevisionId(r){ops.rev=r;return patch},setIfMissing(v){ops.defaults=v;return patch},inc(v){ops.incs=v;return patch},append(k,v){ops.append=[k,v];return patch},set(v){ops.set=v;return patch}};f(patch);actions.push(ops);return tx},
    async commit(){
      const next=new Map([...store.docs].map(([id,d])=>[id,structuredClone(d)]));
      for(const a of actions){
       if(a.create){if(next.has(a.create._id))throw Error('create conflict');next.set(a.create._id,{...structuredClone(a.create),_rev:'new'});continue}
       const d=next.get(a.id);if(!d||a.rev!==d._rev)throw Error('revision conflict');
       for(const [k,v] of Object.entries(a.defaults||{}))if(!(k in d))d[k]=v;
       for(const [k,v] of Object.entries(a.incs||{}))d[k]+=v;
       if(a.append){const [k,rows]=a.append;d[k].push(...structuredClone(rows))}
       Object.assign(d,a.set||{});d._rev+='*';
      }
      store.docs=next;
    }
  };return tx;
 }
}
const publicProgram={_id:'program-fixture',_type:'program',_rev:'p1',collectedRaw:300,collectedAmount:300,
 donors:[{_key:'legacy',orderId:'old-order',transactionId:'old-provider',amount:300,name:'Synthetic legacy'}]};
const payment={_id:'bmaPrivate.record.test-payment',_type:'donationTransaction',_rev:'t1',status:'success',amount:100};
const donor={_key:'new',orderId:'new-order',transactionId:'new-provider',amount:100,name:'Synthetic new'};

test('canonical ledger uses same deterministic ID as migration plan; old keys still deduplicate',async()=>{
 const store=new MockStore([publicProgram,payment]);
 const state=await ledger.loadProgramCreditState(store,publicProgram._id);
 assert.match(state.ledgerId,/^bmaPrivate\.programLedger\.[a-f0-9]{64}$/);
 assert.equal(state.ledgerId,ledger.programLedgerId(publicProgram._id));
 assert(ledger.hasProgramCredit(state,'old-order','new-provider'));
 assert(ledger.hasProgramCredit(state,'new-order','old-provider'));
 assert(!ledger.hasProgramCredit(state,donor.orderId,donor.transactionId));
 const tx=store.transaction();
 ledger.appendPrivateProgramCredit(tx,state,donor,{collectedRaw:100,collectedAmount:100});
 tx.patch(payment._id,p=>p.ifRevisionId('t1').set({programCreditedAt:'mock'}));
 await tx.commit();
 const p=await store.getDocument(publicProgram._id),archive=await store.getDocument(state.ledgerId);
 assert.deepEqual(p.donors,publicProgram.donors);assert.equal(p.collectedRaw,400);assert.equal(p.collectedAmount,400);
 assert.deepEqual(archive.donors,[donor]);assert.equal(archive.programId,publicProgram._id);
 assert.equal((await store.getDocument(payment._id)).programCreditedAt,'mock');
 const after=await ledger.loadProgramCreditState(store,publicProgram._id);
 assert(ledger.hasProgramCredit(after,'new-order','another-provider'));assert(ledger.hasProgramCredit(after,'another-order','new-provider'));
 assert.throws(()=>ledger.appendPrivateProgramCredit(store.transaction(),after,donor,{collectedRaw:100}));
});
test('two independent provider retries with same payment identity cannot both credit; revision guard atomic',async()=>{
 const store=new MockStore([publicProgram,payment,{...payment,_id:'bmaPrivate.record.second',_rev:'t2'}]);
 const one=await ledger.loadProgramCreditState(store,publicProgram._id);
 const two=await ledger.loadProgramCreditState(store,publicProgram._id);
 const tx1=store.transaction(),tx2=store.transaction();
 ledger.appendPrivateProgramCredit(tx1,one,donor,{collectedRaw:100});
 ledger.appendPrivateProgramCredit(tx2,two,donor,{collectedRaw:100});
 tx1.patch(payment._id,p=>p.ifRevisionId('t1').set({programCreditedAt:'mock'}));
 tx2.patch('bmaPrivate.record.second',p=>p.ifRevisionId('t2').set({programCreditedAt:'mock'}));
 await tx1.commit();await assert.rejects(tx2.commit(),/conflict/);
 assert.equal((await store.getDocument(publicProgram._id)).collectedRaw,400);
 assert.equal((await store.getDocument(publicProgram._id)).collectedAmount,300); // legacy callback increments only raw
 assert.equal((await store.getDocument('bmaPrivate.record.second')).programCreditedAt,undefined);
 assert.equal((await store.getDocument(one.ledgerId)).donors.length,1);
});
test('private ledger and program increments roll back when transaction revision changed or ledger invalid',async()=>{
 const store=new MockStore([publicProgram,{...payment,_rev:'changed'}]);
 const state=await ledger.loadProgramCreditState(store,publicProgram._id);
 const tx=store.transaction();ledger.appendPrivateProgramCredit(tx,state,donor,{collectedRaw:100,collectedAmount:100});
 tx.patch(payment._id,p=>p.ifRevisionId('t1').set({programCreditedAt:'mock'}));
 await assert.rejects(tx.commit(),/conflict/);
 assert.equal((await store.getDocument(publicProgram._id)).collectedRaw,300);assert.equal(await store.getDocument(state.ledgerId),undefined);
 store.docs.set(state.ledgerId,{_id:state.ledgerId,_rev:'l',_type:'bmaPrivateProgramDonorLedger',programId:'wrong',donors:[]});
 await assert.rejects(ledger.loadProgramCreditState(store,publicProgram._id),/Invalid private/);
});
test('stage flag preserves legacy writer, private writer requires Viewer before payment and uses opaque ID',async()=>{
 const originalFlag=process.env.BMA_PRIVATE_STORAGE_V1,originalToken=process.env.SANITY_API_READ_TOKEN,originalProof=process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY;
 try{
  const stage=compile('lib/private-storage-stage2.ts',{'server-only':{},'./sanity-read':{readRealtime:'public',privatePublishedReader:()=> 'private'},'./sanity-storage-compat':compat});
  delete process.env.BMA_PRIVATE_STORAGE_V1;delete process.env.SANITY_API_READ_TOKEN;
  assert.equal(stage.storageReader(),'public');assert.deepEqual(stage.newDonationStorageFields(),{});
  process.env.BMA_PRIVATE_STORAGE_V1='enabled';assert.throws(()=>stage.newDonationStorageFields(),/not configured/);
  process.env.SANITY_API_READ_TOKEN='synthetic-placeholder';
  delete process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY;assert.throws(()=>stage.newDonationStorageFields(),/not verified/);
  process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY='verified';
  assert.equal(stage.storageReader(),'private');assert.match(stage.newDonationStorageFields()._id,/^bmaPrivate\.record\./);
  const helper=compile('lib/private-donor-prayer.ts',{'server-only':{},'node:crypto':{randomUUID:()=> 'mock-prayer'},'./donor-prayer':prayer,'./private-storage-stage2':stage,'./payment-authority':{issuePaymentCapability:async id=>({bmaGuestCapabilityHash:capability.createPaymentCapability(id).hash})}});
  const writes=[],transaction={create(d){writes.push(d);return this},async commit(){}};
  const client={async create(d){writes.push(d);return {_id:d._id}},transaction:()=>transaction};
  const input={_type:'donationTransaction',orderId:'synthetic-order',amount:100,donorName:'synthetic'};
  await helper.saveDonationWithPrivatePrayer(client,input,'');
  const result=await helper.saveDonationWithPrivatePrayer(client,input,'Semoga baik.');
  assert.match(writes[0]._id,/^bmaPrivate\.record\./);assert.match(writes[0].bmaGuestCapabilityHash,/^[a-f0-9]{64}$/);assert.match(result._id,/^bmaPrivate\.record\./);
  assert.equal(writes[2].donationId,result._id);assert.match(writes[2]._id,/^private\.bma\.prayer\./);
  delete process.env.SANITY_API_READ_TOKEN;assert.throws(()=>helper.readPrayerSubmission({}),/not configured/);
 }finally{if(originalFlag===undefined)delete process.env.BMA_PRIVATE_STORAGE_V1;else process.env.BMA_PRIVATE_STORAGE_V1=originalFlag;if(originalToken===undefined)delete process.env.SANITY_API_READ_TOKEN;else process.env.SANITY_API_READ_TOKEN=originalToken;if(originalProof===undefined)delete process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY;else process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY=originalProof}
});
test('public payment projection reads canonical storage and fails closed on duplicate lookup, excludes donor PII',async()=>{
 let rows=[{orderId:'synthetic',status:'pending'}],query;
 const p=compile('lib/payment-public-view.ts',{'server-only':{},'@/lib/private-storage-stage2':{privateStorageEnabled:()=>false,storageReader:()=>({fetch:async(q)=>{query=q;return rows}})},'@/lib/sanity-storage-compat':compat,'@/lib/payment-authority':{canViewPayment:()=>{throw Error('unexpected access check in legacy mode')}}});
 assert.equal((await p.loadPublicPayment('synthetic')).status,'pending');
 assert.match(query,/bmaStorageArchived/);assert.doesNotMatch(query,/donorName|donorPhone|donorEmail/);
 rows=[{},{}];assert.equal(await p.loadPublicPayment('synthetic'),null);
});
test('canonical push owner retains old event/job identity and rejects recycled or revoked owner',()=>{
 const job=push.buildPushJob({donationId:'old-payment',fundraiserId:'old-owner',userId:'mock-user',phone:'mock-phone',waVersion:'mock-version',amount:100,creditedAt:'2026-01-01T00:00:00Z'});
 const owner={_id:'bmaPrivate.record.owner',bmaLegacyId:'old-owner',supabaseUserId:'mock-user',status:'active',waVersion:'mock-version'};
 assert(push.matchesCanonicalPushOwner(job,'old-owner',[owner]));assert(push.matchesCanonicalPushOwner(job,owner._id,[owner]));
 assert(!push.matchesCanonicalPushOwner(job,'unrelated',[owner]));assert(!push.matchesCanonicalPushOwner(job,'old-owner',[{...owner,supabaseUserId:'someone-else'}]));assert(!push.matchesCanonicalPushOwner(job,'old-owner',[{...owner,waRevoked:true}]));assert(!push.matchesCanonicalPushOwner(job,'old-owner',[owner,owner]));
 assert.equal(job._id,push.pushJobId('old-payment'));
});
test('actual checkout/donate and both settlement paths wired to staged writer/ledger, no silent new root after flag',()=>{
 const checkout=read('lib/internal/payment-checkout.ts'),donate=read('app/api/donate/route.ts'),modern=read('lib/payments/casaku-settlement.ts'),legacy=read('app/api/callback/route.ts');
 assert(checkout.indexOf('readPrayerSubmission(body)')<checkout.indexOf('saveDonationWithPrivatePrayer(sanityClient,'));
 assert.match(donate,/newDonationStorageFields\(\)/);assert.match(donate,/sanityClient\.create\(\{\s*\.\.\.storageFields/);
 assert.match(modern,/appendPrivateProgramCredit\(creditTx/);assert.match(modern,/logicalRecordId\(current\)/);
 assert.match(legacy,/appendPrivateProgramCredit\(sanityTransaction/);
 assert.match(read('lib/fundraiser/server.ts'),/fundraiserId in \$fundraiserIds/);
 assert.match(read('app/api/fundraiser/mobile/route.ts'),/coalesce\(bmaLegacyId,_id\)/);
});

test('guest token is separate, high-entropy, not stored in raw form and exact owner cannot be impersonated',()=>{
 const a=capability.createPaymentCapability('old-order'),b=capability.createPaymentCapability('old-order');
 assert.equal(a.token.length,43);assert.notEqual(a.token,b.token);assert.notEqual(a.token,'old-order');
 assert.equal(a.name,b.name);assert(!a.name.includes('old-order'));assert(capability.matchesPaymentCapability(a.token,a.hash));assert(!capability.matchesPaymentCapability(b.token,a.hash));
 assert(!capability.matchesPaymentCapability('old-order',a.hash));assert(capability.validGuestCapability(a.token,a.hash,a.expiresAt));assert(!capability.validGuestCapability(a.token,a.hash,a.expiresAt,Date.parse(a.expiresAt)));assert(!capability.validGuestCapability(a.token,a.hash,undefined));assert(!capability.matchesPaymentCapability(a.token,'invalid'));
 const user={id:'user-a',email:'a@example.invalid',email_confirmed_at:'mock'};
 assert(ownsDonationRow({user_id:'user-a',donor_email:'other@example.invalid'},user));
 assert(!ownsDonationRow({user_id:'user-b',donor_email:'a@example.invalid'},user));
 assert(!ownsDonationRow({user_id:null,donor_email:'a@example.invalid'},user));
 assert(!ownsDonationRow({user_id:null,donor_email:'a@example.invalid'},{...user,email_confirmed_at:null}));
});
test('enabled legacy guest receives status only with no detail query; verified capability permits detail',async()=>{
 let queries=[],allow=false;
 const data=[[{status:'pending',bmaGuestCapabilityHash:'mock'}],[{orderId:'legacy-order',status:'pending',amount:100,qrString:'synthetic'}]];
 const get=()=>({fetch:async q=>{queries.push(q);return data[queries.length-1]}});
 const p=compile('lib/payment-public-view.ts',{'server-only':{},'@/lib/private-storage-stage2':{privateStorageEnabled:()=>true,storageReader:get},'@/lib/sanity-storage-compat':compat,'@/lib/payment-authority':{canViewPayment:async()=>allow}});
 assert.deepEqual(await p.loadPublicPayment('legacy-order'),{orderId:'legacy-order',status:'pending',access:'status-only'});
 assert.equal(queries.length,1);assert.doesNotMatch(queries[0],/amount|qrString/);
 allow=true;queries=[];const full=await p.loadPublicPayment('legacy-order');assert.equal(full.access,'authorized');assert.equal(full.amount,100);assert.equal(queries.length,2);
});

test('migration plan merges existing private ledger without deleting original historical entries',async()=>{
 const old=structuredClone(publicProgram),existing={_id:ledger.programLedgerId(old._id),_type:'bmaPrivateProgramDonorLedger',_rev:'l1',programId:old._id,donors:[donor]};
 const store=new MockStore([old,existing]);
 const state=await ledger.loadProgramCreditState(store,old._id), plan=ledger.planExistingProgramLedgerMerge(state);
 assert.deepEqual(plan.ledger.fields.donors,[...old.donors,donor]);
 assert.equal(plan.ledger.ifRevisionID,'l1');assert.equal(plan.source.ifRevisionID,'p1');
 assert.deepEqual(plan.source.unset,['donors']);assert(!Object.hasOwn(plan.source.set,'collectedRaw'));
 store.docs.set(existing._id,{...existing,donors:[{...donor,_key:old.donors[0]._key}]});
 const conflict=await ledger.loadProgramCreditState(store,old._id);assert.throws(()=>ledger.planExistingProgramLedgerMerge(conflict),/key conflict/);
});

test('notify-admin public wrapper gates active stage before unchanged internal handler; legacy path preserved',async()=>{
 let enabled=false,allow=false,calls=0,authCalls=0;
 const downstream=async req=>{calls++;const parsed=await req.json();return Response.json({received:parsed.orderId})};
 const route=compile('app/api/payments/notify-admin/route.ts',{
  'server-only':{},'next/server':{NextResponse:Response},
  '@/lib/private-storage-stage2':{privateStorageEnabled:()=>enabled},
  '@/lib/payment-authority':{authorizePaymentMutation:async id=>{authCalls++;return allow&&id==='synthetic'}},
  '@/lib/internal/payment-notify-admin':{POST:downstream},
 });
 const req=(origin='https://example.invalid',order='synthetic')=>new Request('https://example.invalid/api/payments/notify-admin',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({orderId:order})});
 const legacy=await route.POST(req());assert.equal(legacy.status,200);assert.equal(calls,1);assert.equal(authCalls,0);
 enabled=true;
 assert.equal((await route.POST(req('https://evil.invalid'))).status,403);assert.equal(calls,1);assert.equal(authCalls,0);
 assert.equal((await route.POST(req())).status,403);assert.equal(calls,1);assert.equal(authCalls,1);
 assert.equal((await route.POST(req('https://example.invalid',''))).status,400);assert.equal(calls,1);
 allow=true;const permitted=await route.POST(req());assert.equal(permitted.status,200);assert.deepEqual(await permitted.json(),{received:'synthetic'});assert.equal(calls,2);
 assert.equal((await route.POST(req('https://example.invalid','other'))).status,403);assert.equal(calls,2);
 const original=read('lib/internal/payment-notify-admin.ts');
 assert.match(original,/origin !== new URL\(request.url\).origin/);
 assert.match(original,/ifRevisionId/);
 assert.match(original,/adminConfirmationSentAt/);
 // No second route exists; original handler lives under lib, not app/api.
 assert.match(read('app/api/payments/notify-admin/route.ts'),/internalPost\(request\)/);
});

test('fundraiser writers cannot restore old root during revision-guarded archive race',()=>{
 const server=read('lib/fundraiser/server.ts'),modern=read('lib/payments/casaku-settlement.ts'),legacy=read('app/api/callback/route.ts');
 assert.match(server,/patch\(fundraiserId\)\.ifRevisionId\(fundraiser\._rev\)/);
 assert.match(modern,/patch\(fundraiser\._id, \(patch\) =>\s*patch\s*\.ifRevisionId\(fundraiser\._rev!\)/);
 assert.match(legacy,/fundraiser\._id,\s*\(patch\) =>\s*patch\s*\.ifRevisionId\(fundraiser!\._rev\)/);
 assert.match(server,/coalesce\(orderId, order_id, bmaLegacyId, _id\)/);
});
