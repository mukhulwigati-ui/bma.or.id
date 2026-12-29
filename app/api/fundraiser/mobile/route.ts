import {randomBytes} from 'node:crypto';
import {getAccount,getSessionUser,sanity,json,ApiError} from '@/lib/fundraiser/server';
import {hash,configured,validateFCM} from '@/lib/fundraiser/push';
import {normalizePhone} from '@/lib/fundraiser/core';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const valid=(v:unknown):v is string=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
type Grant={_id:string;_rev:string;userId:string;phone:string;waVersion?:string;challenge:string;until:string};
type Device={_createdAt:string;_id:string;_rev:string;userId:string;phone:string;waVersion?:string;binding:string;token:string;automatic:boolean};
type Owner={status:string;supabaseUserId:string;waRevoked?:boolean;waVersion?:string};
function allowed(owners:Owner[],record:Grant|Device){
 const owner=owners[0];
 return owners.length===1 && !owner.waRevoked && owner.status==='active' &&
   owner.supabaseUserId===record.userId && (owner.waVersion||'')===(record.waVersion||'');
}
async function current(record:Grant|Device){
 const owners=await sanity.fetch<Owner[]>('*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones][0...2]{status,supabaseUserId,waRevoked,waVersion}',{phones:normalizePhone(record.phone).variants},{cache:'no-store'});
 return allowed(owners,record);
}
const invalid=()=>json({success:false,message:'Sesi tidak berlaku. Silakan masuk kembali.'},403);

// Browser authorizes only a short-lived challenge. Neither FCM tokens nor
// the device verifier travel through browser URLs, cookies or analytics.
export async function GET(req:Request){
 // Only expose the commissioning probe during this release window.
 if(new URL(req.url).searchParams.get('check')==='fcm' && Date.now()<Date.parse('2026-12-21T05:15:00Z'))
   return json({build:35,waVerification:true,updates:true,pushRetry:true,pushConfigured:configured(),validated:await validateFCM()});
 return json({build:35,waVerification:true,updates:true,pushRetry:true,pushConfigured:configured()});
}
export async function POST(req:Request){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return invalid();
  const {action,challenge,code,verifier,token}=await req.json();
  if(action==='authorize'||action==='logout'){
    if(req.headers.get('origin')!==new URL(req.url).origin)return invalid();
    if(action==='logout'){
      const {user}=await getSessionUser();
      await sanity.delete({query:'*[_type in ["fundraiserPushDevice","bmaMobileGrant"] && userId==$uid]',params:{uid:user.id}});
      return json({success:true});
    }
    if(!valid(challenge))return invalid();
    const {user,phone}=await getAccount();
    const owners=await sanity.fetch<{status:string;supabaseUserId:string;verifiedPhone?:string;waRevoked?:boolean;waVersion?:string}[]>(
      '*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones][0...2]{status,supabaseUserId,verifiedPhone,waRevoked,waVersion}',
      {phones:phone.variants},{cache:'no-store'});
    const owner=owners[0];
    if(owners.length!==1||owner.status!=='active'||owner.supabaseUserId!==user.id)
      return json({reason:'inactive',message:'Masuk dengan akun fundraiser aktif.'},403);
    const same=(v?:string)=>normalizePhone(v).international===phone.international;
    if(owner.waRevoked || !(user.phone_confirmed_at && same(user.phone))&&!same(owner.verifiedPhone))
      return json({reason:'verify',message:'Nomor fundraiser perlu diverifikasi oleh admin BMA.'},403);
    const ticket=randomBytes(32).toString('hex');
    const now=new Date().toISOString();
    await sanity.delete({query:'*[_type=="bmaMobileGrant" && userId==$uid && until<$now]',params:{uid:user.id,now}});
    await sanity.create({_id:'mobileGrant.'+hash(ticket),_type:'bmaMobileGrant',userId:user.id,phone:phone.international,waVersion:owner.waVersion||'',challenge,until:new Date(Date.now()+180000).toISOString()});
    return json({success:true,code:ticket});
  }
  if(!valid(verifier))return invalid();
  const binding=hash(verifier);
  const deviceId='pushDevice.auto'+binding;
  const device=await sanity.getDocument<Device>(deviceId);
  if(action==='disable'){
    if(device?.automatic && device.binding===binding)await sanity.delete(deviceId);
    return json({success:true});
  }
  if(action==='updates'){
    if(!device?.automatic||device.binding!==binding)return invalid();
    const phones=normalizePhone(device.phone).variants;
    const since=new Date(Math.max(Date.parse(device._createdAt),Date.now()-86400000)).toISOString();
    const data=await sanity.fetch<{owners:Owner[];events:{_id:string;amount:number}[]}>(
      `{
        "owners":*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones][0...2]{status,supabaseUserId,waRevoked,waVersion},
        "events":*[_type=="donationTransaction" && !(_id in path("drafts.**")) &&
          fundraiserPhone in $phones && paymentVerified==true && dateTime(fundraiserCreditedAt)>dateTime($since) &&
          status in ["success","paid","settlement","settled","completed","capture"]] |
          order(fundraiserCreditedAt desc)[0...60]{"_id":coalesce(bmaLegacyId,_id),amount}
      }`,{phones,since},{cache:'no-store'});
    if(!allowed(data.owners,device))return invalid();
    return json({success:true,configured:configured(),events:data.events.map(e=>({eventId:hash(e._id),amount:e.amount}))});
  }
  if(typeof token!=='string'||!/^[A-Za-z0-9_:-]{30,4096}$/.test(token))return invalid();
  if(action==='sync'){
    if(!device?.automatic||device.binding!==binding)return invalid();
    if(!await current(device))return invalid();
    if(device.token!==token)await sanity.patch(deviceId).ifRevisionId(device._rev).set({token}).commit();
    return json({success:true,configured:configured()});
  }
  if(action!=='exchange'||!valid(code))return invalid();
  const grant=await sanity.getDocument<Grant>('mobileGrant.'+hash(code));
  if(!grant||grant.challenge!==binding||!(Date.parse(grant.until)>Date.now()))return invalid();
  if(!await current(grant))return invalid();
  await sanity.transaction()
    .patch(grant._id,p=>p.ifRevisionId(grant._rev).set({used:true}))
    .delete(grant._id)
    .delete('pushDevice.'+hash(token))
    .createOrReplace({_id:deviceId,_type:'fundraiserPushDevice',userId:grant.userId,phone:grant.phone,waVersion:grant.waVersion||"",token,binding,automatic:true})
    .commit();
  return json({success:true,configured:configured()});
 }catch(e){
   if(e instanceof ApiError)return json({message:e.message},e.status);
   return json({success:false,message:'Pendaftaran belum berhasil. Coba lagi.'},503);
 }
}

