// Internal private ledger; no network/transaction is started by these helpers.
import { createHash } from 'node:crypto';
import type { SanityClient } from '@sanity/client';

type Donor = {_key?:string; orderId?:string; transactionId?:string; casakuTransactionId?:string; [key:string]:unknown};
type Program = {_id:string;_type:string;_rev:string;_createdAt?:string;_updatedAt?:string;bmaDonorLedgerPrivate?:boolean;donors?:Donor[]};
type Ledger = {_id:string;_type:string;_rev:string;programId?:string;bmaLegacyId?:string;donors:Donor[]};
type CreditState = {program:Program; ledger:Ledger|null; ledgerId:string};
type Tx = ReturnType<SanityClient['transaction']>;

export function programLedgerId(programId:string) {
  if(!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,127}$/.test(programId)) throw new Error('Invalid public program identity');
  return 'bmaPrivate.programLedger.'+createHash('sha256').update(programId).digest('hex');
}
export async function loadProgramCreditState(client:Pick<SanityClient,'getDocument'>,programId:string):Promise<CreditState> {
  const ledgerId=programLedgerId(programId);
  const [program,ledger]=await Promise.all([
    client.getDocument<Program>(programId),client.getDocument<Ledger>(ledgerId),
  ]);
  if(!program?._rev || program._id!==programId || !['program','campaign'].includes(program._type) ||
      (program.donors!==undefined&&!Array.isArray(program.donors))) throw new Error('Invalid program credit state');
  if(ledger && (!ledger._rev || ledger._type!=='bmaPrivateProgramDonorLedger' || ledger._id!==ledgerId ||
      (ledger.programId||ledger.bmaLegacyId)!==programId || !Array.isArray(ledger.donors))) {
    throw new Error('Invalid private program ledger');
  }
  return {program,ledger:ledger||null,ledgerId};
}
function clean(value:unknown) {return typeof value==='string'?value.trim():'';}
export function hasProgramCredit(state:CreditState,orderId:unknown,transactionId:unknown) {
  const order=clean(orderId),provider=clean(transactionId);
  if(!order&&!provider) throw new Error('Missing payment identity');
  return [...(state.program.donors||[]),...(state.ledger?.donors||[])].some(d=>
    (!!order&&clean(d.orderId)===order) ||
    (!!provider&&(clean(d.transactionId)===provider||clean(d.casakuTransactionId)===provider))
  );
}
// Caller commits these patches in the SAME atomic transaction as the canonical
// payment's revision-guarded credited marker (and legacy callback's other
// existing patches). Program revision plus ledger revision/create prevents two
// different duplicate payment documents crediting concurrently.
export function appendPrivateProgramCredit(tx:Tx,state:CreditState,donor:Donor,increments:{collectedRaw:number;collectedAmount?:number}) {
  if(hasProgramCredit(state,donor.orderId,donor.casakuTransactionId||donor.transactionId)) throw new Error('Duplicate payment credit');
  if(!Number.isSafeInteger(increments.collectedRaw)||increments.collectedRaw<=0 ||
    (increments.collectedAmount!==undefined&&(!Number.isSafeInteger(increments.collectedAmount)||increments.collectedAmount<=0))) {
    throw new Error('Invalid program credit increment');
  }
  const totals=increments.collectedAmount===undefined?{collectedRaw:0}:{collectedRaw:0,collectedAmount:0};
  tx.patch(state.program._id,p=>p.ifRevisionId(state.program._rev).setIfMissing(totals).inc(increments));
  if(state.ledger) {
    tx.patch(state.ledgerId,p=>p.ifRevisionId(state.ledger!._rev).setIfMissing({donors:[]}).append('donors',[donor]));
  } else {
    // create (not createIfNotExists) means concurrent target creation conflicts
    // and aborts the complete transaction instead of losing a credit marker.
    tx.create({_id:state.ledgerId,_type:'bmaPrivateProgramDonorLedger',programId:state.program._id,donors:[donor]});
  }
  return tx;
}

// Pure move contract for the later owner-authorized migration. Do not execute
// this plan here; copy source array and scrub only in a revision-guarded atomic
// transaction. Existing private new credits must never be overwritten.
export function planExistingProgramLedgerMerge(state:CreditState){
  const source=state.program;
  if(source.bmaDonorLedgerPrivate||!Array.isArray(source.donors))throw new Error('Program ledger already moved or absent');
  if(state.ledger?.bmaLegacyId)throw new Error('Ledger already has legacy archive metadata');
  const combined=[...structuredClone(source.donors),...structuredClone(state.ledger?.donors||[])];
  const keys=new Set<string>();
  for(const row of combined) {
    if(typeof row._key!=='string'||!row._key||keys.has(row._key))throw new Error('Ledger entry key conflict');
    keys.add(row._key);
  }
  const sourceMetadata={bmaLegacyId:source._id,bmaLegacyRevision:source._rev,bmaLegacyCreatedAt:source._createdAt||null,bmaLegacyUpdatedAt:source._updatedAt||null};
  return {
    source:{id:source._id,ifRevisionID:source._rev,unset:['donors'],set:{bmaDonorLedgerPrivate:true}},
    ledger:{id:state.ledgerId,ifRevisionID:state.ledger?._rev||null,fields:{programId:source._id,...sourceMetadata,donors:combined}},
  };
}
