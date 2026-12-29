import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalIdentityQuery,canonicalCreatedAt,logicalRecordId,selectCanonicalIdentity,newPrivateRecordId,requireViewerToken,validateIdentityLookup} from '../lib/sanity-storage-compat.ts';
import {publicProgramDTO,publicProgramsPayload} from '../lib/public-program-dto.ts';

test('private reader requires configured Viewer token and never falls back',()=>{
  for(const input of [undefined,'','  ']) assert.throws(()=>requireViewerToken(input),/not configured/);
  assert.equal(requireViewerToken(' synthetic-placeholder '),'synthetic-placeholder');
});
test('canonical query excludes root archive markers + reserved drafts/versions, uses params',()=>{
  assert.match(canonicalIdentityQuery,/!coalesce\(bmaStorageArchived,false\)/);
  assert.match(canonicalIdentityQuery,/bmaLegacyId == \$id/);
  assert.match(canonicalIdentityQuery,/drafts\.\*\*/);
  assert.match(canonicalIdentityQuery,/versions\.\*\*/);
  assert.equal(canonicalCreatedAt,'coalesce(bmaLegacyCreatedAt,_createdAt)');
  assert.deepEqual(validateIdentityLookup('donationTransaction','legacy-record'),{documentType:'donationTransaction',id:'legacy-record'});
  for(const id of ['drafts.x','versions.release.x','bad"query','x..y']) assert.throws(()=>validateIdentityLookup('donationTransaction',id));
  assert.throws(()=>validateIdentityLookup('program','x'));
});
test('migrated identity preserves old logical ID for queue hashes; conflicts fail closed',()=>{
  assert.equal(logicalRecordId({_id:'new.id',bmaLegacyId:'old'}),'old');
  assert.deepEqual(selectCanonicalIdentity([{_id:'new.id',bmaLegacyId:'old'}],'old'),{_id:'new.id',logicalId:'old'});
  assert.deepEqual(selectCanonicalIdentity([{_id:'new.id',bmaLegacyId:'old'}],'new.id'),{_id:'new.id',logicalId:'old'});
  assert.deepEqual(selectCanonicalIdentity([{_id:'old'}],'old'),{_id:'old',logicalId:'old'});
  assert.equal(selectCanonicalIdentity([],'old'),null);
  assert.throws(()=>selectCanonicalIdentity([{_id:'old'},{_id:'new.id',bmaLegacyId:'old'}],'old'),/conflict/);
  assert.throws(()=>selectCanonicalIdentity([{_id:'unrelated'}],'old'));
});
test('new IDs private dotted, random and independent of donor identity',()=>{
  const first=newPrivateRecordId('donationTransaction');
  assert.match(first,/^bmaPrivate\.record\.[a-f0-9-]{36}$/);
  assert.notEqual(newPrivateRecordId('donationTransaction'),first);
  assert.throws(()=>newPrivateRecordId('program'));
});
test('public API exposes aggregates and editorial data but not ledger rows or unknown PII',()=>{
  const source={id:'program-1',title:'Example programme',slug:'example',collectedAmount:1000,collectedRaw:1000,targetAmount:10000,donorsCount:1,fundraisersCount:1,
    donors:[{name:'Synthetic',orderId:'synthetic-order',amount:1000,date:'2026-01-01'}],
    fundraisers:[{name:'Synthetic',phone:'synthetic',accountNumber:'synthetic'}],
    extraPrivateField:'synthetic-private',reports:[{title:'public report'}],description:'public content'};
  const out=publicProgramDTO(source);
  assert.equal(out.collectedAmount,1000);
  assert.equal(out.donorsCount,1); assert.equal(out.fundraisersCount,1);
  assert.equal(out.description,'public content');assert.deepEqual(out.reports,source.reports);
  assert.deepEqual(out.donors,[]); assert.deepEqual(out.fundraisers,[]);
  assert.equal(out.extraPrivateField,undefined);
  assert(!JSON.stringify(out).includes('synthetic'));
  assert.deepEqual(publicProgramsPayload({success:true,data:[source],extraSecret:'synthetic'}),{success:true,source:'Baitul Maal Al Muttaqin',count:1,data:[out]});
  assert.throws(()=>publicProgramsPayload({success:false,data:[source]}));
});

test('nested editorial DTO does not serialize arbitrary objects, reference payloads or donor fields',()=>{
  const content=[{_type:'block',_key:'one',children:[{_type:'span',text:'Public editorial',marks:[],donorEmail:'synthetic-private'}],markDefs:[{_type:'link',href:'https://example.invalid',_key:'link',extraPrivate:'synthetic-private'},{_type:'reference',_ref:'synthetic-private'}],extraPrivate:'synthetic-private'},
    {_type:'image',asset:{_ref:'not-an-image-id',donorName:'synthetic-private'}},
    {_type:'image',asset:{_ref:'image-example-1200x800-jpg',donorName:'synthetic-private'}}];
  const out=publicProgramDTO({slug:'sample',image:{phone:'synthetic-private'},description:content,reports:[{title:'Public report',content,donorName:'synthetic-private'}]});
  assert(!JSON.stringify(out).includes('synthetic-private'));
  assert(JSON.stringify(out).includes('Public editorial'));
  assert(JSON.stringify(out).includes('image-example-1200x800-jpg'));
  assert.equal(out.image,undefined);
  assert(JSON.stringify(out).includes('Public report'));
});