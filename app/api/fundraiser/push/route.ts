import { getAccount, resolveOwnership, sanity, json, errorResponse, ApiError } from "@/lib/fundraiser/server";
import { hash, testSound } from "@/lib/fundraiser/push";
import { normalizePhone } from "@/lib/fundraiser/core";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
 if(request.headers.get("origin")!==new URL(request.url).origin)throw new ApiError(403,"Origin tidak valid");
 const account=await getAccount();
 if(new URL(request.url).searchParams.get("action")==="test"){
   if(!request.headers.get("content-type")?.startsWith("application/json"))return json({success:false},400);
   const {user,phone}=account;
   const owners=await sanity.fetch<{supabaseUserId:string;status:string;verifiedPhone?:string;waRevoked?:boolean;waVersion?:string}[]>(
     '*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones][0...2]{supabaseUserId,status,verifiedPhone,waRevoked,waVersion}',
     {phones:phone.variants},{cache:"no-store"});
   const o=owners[0];
   const same=(v?:string)=>normalizePhone(v).international===phone.international;
   if(owners.length!==1||o.waRevoked||o.status!=="active"||o.supabaseUserId!==user.id||
     (!(user.phone_confirmed_at&&same(user.phone))&&!same(o.verifiedPhone)))return json({success:false},403);
   const device=await sanity.fetch<{_id:string;_rev:string;token:string;lastTest?:string}|null>(
     '*[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") && userId==$uid && phone==$phone && coalesce(waVersion,"")==$version && automatic==true] | order(_createdAt desc)[0]{_id,_rev,token,lastTest}',
     {version:o.waVersion||"",uid:user.id,phone:phone.international},{cache:"no-store"});
   if(!device)return json({success:false},404);
   if(device.lastTest && Date.now()-Date.parse(device.lastTest)<60000)return json({success:false},429);
   await sanity.patch(device._id).ifRevisionId(device._rev).set({lastTest:new Date().toISOString()}).commit();
   try{await testSound(device.token);return json({success:true});}
   catch{return json({success:false},502);}
 }
 const {fundraiser,blocked}=await resolveOwnership(account);
 if(blocked || fundraiser?.supabaseUserId!==account.user.id || fundraiser.status!=="active")throw new ApiError(403,"Fundraiser tidak aktif");
 const same=(p?:string)=>normalizePhone(p).international===account.phone.international;
 if(fundraiser.waRevoked || !(account.user.phone_confirmed_at && same(account.user.phone)) && !same(fundraiser.verifiedPhone))throw new ApiError(403,"Verifikasi nomor terlebih dahulu");
 const {token}=await request.json();
 if(typeof token!=="string" || !/^[A-Za-z0-9_:-]{30,4096}$/.test(token))throw new ApiError(400,"Token tidak valid");
 await sanity.createOrReplace({_id:"pushDevice."+hash(token),_type:"fundraiserPushDevice",token,waVersion:fundraiser.waVersion||"",userId:account.user.id,phone:account.phone.international,expiresAt:new Date(Date.now()+7*86400000).toISOString()});
 return json({success:true});
 }catch(e){return errorResponse(e,"Pendaftaran perangkat gagal");}
}


export const dynamic="force-dynamic";

// Read only. Visiting the inbox must never claim a phone number or link a device.
export async function GET(){
 try{
  const {user,phone}=await getAccount();
  const owners=await sanity.fetch<{supabaseUserId?:string;status?:string;verifiedPhone?:string;waRevoked?:boolean;waVersion?:string}[]>(
    `*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones][0...2]{supabaseUserId,status,verifiedPhone,waRevoked,waVersion}`,
    {phones:phone.variants},{cache:"no-store"});
  const owner=owners[0];
  if(owners.length!==1 || owner?.supabaseUserId!==user.id || owner.status!=="active")
    return json({state:"inactive"});
  const same=(value?:string)=>normalizePhone(value).international===phone.international;
  if(owner.waRevoked || !(user.phone_confirmed_at && same(user.phone)) && !same(owner.verifiedPhone))
    return json({state:"verify"});
  let configured=false;
  try{
    const cfg=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||"{}");
    configured=cfg.project_id==="bma-mobile" && !!cfg.private_key && !!cfg.client_email;
  }catch{ /* Do not expose credentials or parsing errors. */ }
  const data=await sanity.fetch<{pending:boolean;automatic:number;expires:string[]; events:{title?:string;date:string;amount:number}[]}>(
    `{
      "pending":count(*[_type=="bmaMobileGrant" && userId==$uid && phone==$phone && coalesce(waVersion,"")==$version && until > now()]) > 0,
      "automatic":count(*[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") && userId==$uid && phone==$phone && coalesce(waVersion,"")==$version && automatic==true]),
      "expires": *[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") &&
        userId==$uid && phone==$phone && coalesce(waVersion,"")==$version && expiresAt > now()] | order(expiresAt asc)[0...10].expiresAt,
      "events": *[_type=="donationTransaction" && !(_id in path("drafts.**")) &&
        fundraiserPhone in $phones && paymentVerified==true && defined(fundraiserCreditedAt) &&
        status in ["success","paid","settlement","settled","completed","capture"]] |
        order(fundraiserCreditedAt desc)[0...20]{
          "title":coalesce(programName->title,programTitle),"date":fundraiserCreditedAt,amount
        }
    }`,{version:owner.waVersion||"",uid:user.id,phone:phone.international,phones:phone.variants},{cache:"no-store"});
  return json({state:"verified",configured,pending:data.pending,automatic:data.automatic,expires:data.expires,events:data.events});
 }catch(e){return errorResponse(e,"Status perangkat belum dapat dimuat.");}
}
