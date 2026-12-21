import { createSign, createHash } from "node:crypto";
import { sanity } from "./server";
import { normalizePhone } from "./core";
export const hash = (s:string) => createHash("sha256").update(s).digest("hex");
export function configured(){
 try{
  const cfg=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
  return cfg.project_id==='bma-mobile' && !!cfg.private_key && !!cfg.client_email;
 }catch{return false;}
}
export async function notifyFundraiser(id:string, phone:string, amount:number) {
 if(!configured())return;
 const owner=await sanity.fetch<{supabaseUserId:string;status:string;waRevoked?:boolean;waVersion?:string}[]>(`*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones]{supabaseUserId,status,waRevoked,waVersion}`,{phones:normalizePhone(phone).variants},{cache:"no-store"});
 if(owner.length!==1 || owner[0].waRevoked || owner[0].status!=="active" || !owner[0].supabaseUserId) return;
 const devices=await sanity.fetch<{_id:string;token:string;binding?:string}[]>(`*[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") && userId==$uid && phone==$phone && coalesce(waVersion,"")==$version && (automatic==true || expiresAt > now())] | order(_updatedAt desc)[0...10]{_id,token,binding}`,{version:owner[0].waVersion||"",uid:owner[0].supabaseUserId,phone:normalizePhone(phone).international},{cache:"no-store"});
 if(!devices.length)return;
 const access_token=await firebaseAccess();
 const results=await Promise.allSettled(devices.slice(0,10).map(async d=>{
 const key="pushDelivery."+hash(id+":"+d._id);
 try{await sanity.create({_id:key,_type:"fundraiserPushDelivery",createdAt:new Date().toISOString()});}catch(err){if((err as {statusCode?:number})?.statusCode===409)return;throw err;}
 try{
 await send(access_token,{token:d.token,...donation(id,amount,d.binding)});
 }catch(e){await sanity.delete(key);throw e;}
 }));
 if(results.some(r=>r.status==="rejected"))throw new Error("FCM delivery incomplete");
}

async function firebaseAccess(){
 if(!configured())throw new Error("FCM unavailable");
 const cfg=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON!);
 const now=Math.floor(Date.now()/1000), enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const jwt=enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:cfg.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
 const assertion=jwt+"."+createSign("RSA-SHA256").update(jwt).sign(cfg.private_key,"base64url");
 const auth=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(5000)});
 if(!auth.ok)throw new Error("FCM authentication failed");
 const {access_token}=await auth.json() as {access_token?:string};
 if(!access_token)throw new Error("FCM authentication failed");
 return access_token;
}

function donation(id:string,amount:number,binding=""){
 return {data:{type:"fundraiser_donation",eventId:hash(id),amount:String(amount),binding},android:{priority:"HIGH",ttl:"3600s"}};
}

async function send(access:string,message:object,validateOnly=false){
 const res=await fetch("https://fcm.googleapis.com/v1/projects/bma-mobile/messages:send",{
   method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},
   body:JSON.stringify({validate_only:validateOnly,message}),signal:AbortSignal.timeout(7000)
 });
 if(!res.ok)throw new Error("FCM delivery failed");
}

export async function testSound(token:string){
 await send(await firebaseAccess(),{token,
   notification:{title:"Uji suara BMA",body:"Notifikasi Mitra aktif. Ini hanya pengujian."},
   android:{priority:"HIGH",ttl:"60s",notification:{channel_id:"fundraiser_donations",sound:"default"}}
 });
}

// Deployment check uses a fixed, non-delivering validation request. Never
// accept a target, device token, or content from the public status endpoint.
let checkedUntil=0,ready=false;
export async function validateFCM(){
 if(Date.now()<checkedUntil)return ready;
 checkedUntil=Date.now()+600000;
 ready=false;
 try{
   await send(await firebaseAccess(),{topic:"bma_validation_only",...donation("validation",10000,hash("validation"))},true);
   ready=true;
 }catch{ /* No provider details or secrets in the response. */ }
 return ready;
}
