import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPrivateDocument, planProgramDonorLedger } from './helpers/sanity-storage-plan.mjs';

const applyAtomic = (state, plan) => {
  // Synthetic in-memory transaction model; a conflict changes neither document.
  const source=state.get(plan.patch.id);
  if (source?._rev!==plan.patch.ifRevisionID || state.has(plan.create._id)) throw Error('revision or target conflict');
  const patch={...source,...plan.patch.set};
  for(const key of plan.patch.unset) delete patch[key];
  const next=new Map(state);
  next.set(plan.create._id,structuredClone(plan.create));
  next.set(plan.patch.id,patch);
  return next;
};
const anonymous = rows=>[...rows.values()].filter(d=>!d._id.includes('.'));
const canonical = rows=>[...rows.values()].filter(d=>d._type==='donationTransaction'&&!d.bmaStorageArchived);
const sample = {_id:'synthetic-payment',_type:'donationTransaction',_rev:'r1',_createdAt:'2026-01-01T00:00:00Z',_updatedAt:'2026-01-02T00:00:00Z',
  donorName:'Synthetic Donor',donorEmail:'synthetic@example.invalid',donorPhone:'synthetic-contact',
  orderId:'test-order',casakuTransactionId:'mock-provider',qrString:'mock-qr',
  amount:1000,paidAmount:1000,status:'success',paymentVerified:true,programCreditedAt:'2026-01-01T00:01:00Z',
  fundraiserCreditedAt:'2026-01-01T00:01:00Z',fundraiserFeeAmount:200,unknownFuturePII:{secret:'synthetic'}};

test('full preservation and anonymous marker, canonical count/sum invariant',()=>{
  const before=new Map([[sample._id,sample]]);
  const plan=planPrivateDocument(sample);
  const after=applyAtomic(before,plan);
  const priv=after.get(plan.create._id);
  assert.match(priv._id,/^bmaPrivate\.record\.[a-f0-9]{64}$/);
  assert.equal(priv.bmaLegacyId,sample._id);
  assert.equal(priv.bmaLegacyCreatedAt,sample._createdAt);
  assert.equal(priv.bmaLegacyUpdatedAt,sample._updatedAt);
  assert.equal(priv.bmaLegacyRevision,sample._rev);
  for(const [key,value] of Object.entries(sample).filter(([k])=>!k.startsWith('_'))) assert.deepEqual(priv[key],value);
  assert.deepEqual(anonymous(after),[{_id:sample._id,_type:sample._type,_rev:sample._rev,_createdAt:sample._createdAt,_updatedAt:sample._updatedAt,bmaStorageArchived:true}]);
  assert.equal(canonical(after).length,canonical(before).length);
  assert.equal(canonical(after).reduce((sum,d)=>sum+d.amount,0),canonical(before).reduce((sum,d)=>sum+d.amount,0));
  assert.equal(planPrivateDocument(sample).create._id,priv._id);
  assert.equal(before.size,1);
});
test('revision race or existing target fails without duplicate or scrub',()=>{
  const plan=planPrivateDocument(sample);
  const updated=new Map([[sample._id,{...sample,_rev:'r2',status:'paid'}]]);
  assert.throws(()=>applyAtomic(updated,plan),/conflict/);
  assert.equal(updated.size,1);
  assert.equal(updated.get(sample._id).donorName,sample.donorName);
  const duplicate=new Map([[sample._id,sample],[plan.create._id,{...plan.create,amount:123}]]);
  assert.throws(()=>applyAtomic(duplicate,plan),/conflict/);
  assert.equal(duplicate.get(plan.create._id).amount,123);
  const after=applyAtomic(new Map([[sample._id,sample]]),plan);
  assert.throws(()=>planPrivateDocument(after.get(sample._id)),/Unsupported/);
});
test('unsupported dotted IDs, unknown system metadata and absent revisions fail closed',()=>{
  assert.throws(()=>planPrivateDocument({...sample,_id:'drafts.synthetic-payment'}));
  assert.throws(()=>planPrivateDocument({...sample,_id:'already.private'}));
  assert.throws(()=>planPrivateDocument({...sample,_rev:''}));
  assert.throws(()=>planPrivateDocument({...sample,_unknown:'unexpected'}));
  assert.throws(()=>planPrivateDocument({...sample,_type:'program'}));
});
test('legacy fundraiser canonical retains payment identity and fields without public copy',()=>{
  const doc={_id:'old-fundraiser',_type:'fundraiser',_rev:'r1',name:'Synthetic',bankName:'mock',accountNumber:'mock-account',phone:'mock-phone',email:'synthetic@example.invalid',totalFee:200,sisaSaldoFee:90};
  const plan=planPrivateDocument(doc);
  assert.equal(plan.create.bmaLegacyId,doc._id);
  assert.equal(plan.create.sisaSaldoFee,90);
  assert.equal(anonymous(applyAtomic(new Map([[doc._id,doc]]),plan))[0].accountNumber,undefined);
});
test('program public ID and exact totals preserved; ledger + duplicate keys private',()=>{
  const doc={_id:'synthetic-program',_type:'program',_rev:'p1',title:'Synthetic campaign',collectedAmount:1000,collectedRaw:1000,donors:[
    {_key:'a',name:'Synthetic',orderId:'test-order',transactionId:'mock-provider',amount:1000,date:'2026-01-01'},
  ]};
  const plan=planProgramDonorLedger(doc);
  const after=applyAtomic(new Map([[doc._id,doc]]),plan);
  assert.deepEqual(after.get(plan.create._id).donors,doc.donors);
  assert.deepEqual(anonymous(after),[{_id:doc._id,_type:'program',_rev:'p1',title:'Synthetic campaign',collectedAmount:1000,collectedRaw:1000,bmaDonorLedgerPrivate:true}]);
  assert.throws(()=>planProgramDonorLedger({ ...doc,donors:null }));
});
