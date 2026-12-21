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
 const cfg=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
 if(cfg.project_id!=="bma-mobile" || !cfg.private_key || !cfg.client_email) return;
 const owner=await sanity.fetch<{supabaseUserId:string;status:string;verifiedPhone?:string}[]>(`*[_type=="fundraiser" && !(_id in path("drafts.**")) && phone in $phones]{supabaseUserId,status,verifiedPhone}`,{phones:normalizePhone(phone).variants});
 if(owner.length!==1 || owner[0].status!=="active" || !owner[0].supabaseUserId) return;
 const devices=await sanity.fetch<{_id:string;token:string;binding?:string}[]>(`*[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") && userId==$uid && phone==$phone && (automatic==true || expiresAt > now())] | order(_updatedAt desc)[0...10]{_id,token,binding}`,{uid:owner[0].supabaseUserId,phone:normalizePhone(phone).international});
 if(!devices.length)return;
 const now=Math.floor(Date.now()/1000), enc=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const jwt=enc({alg:"RS256",typ:"JWT"})+"."+enc({iss:cfg.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
 const assertion=jwt+"."+createSign("RSA-SHA256").update(jwt).sign(cfg.private_key,"base64url");
 const auth=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(5000)});
 if(!auth.ok)throw new Error("FCM authentication failed");
 const {access_token}=await auth.json();
 await Promise.allSettled(devices.slice(0,10).map(async d=>{
 const key="pushDelivery."+hash(id+":"+d._id);
 try{await sanity.create({_id:key,_type:"fundraiserPushDelivery",createdAt:new Date().toISOString()});}catch{return;}
 try{
 const res=await fetch("https://fcm.googleapis.com/v1/projects/bma-mobile/messages:send",{method:"POST",headers:{Authorization:"Bearer "+access_token,"Content-Type":"application/json"},body:JSON.stringify({message:{token:d.token,data:{type:"fundraiser_donation",eventId:hash(id),amount:String(amount),binding:d.binding||""},android:{priority:"HIGH",ttl:"3600s"}}}),signal:AbortSignal.timeout(5000)});
 if(!res.ok)throw new Error("FCM delivery failed");
 }catch(e){await sanity.delete(key);throw e;}
 }));
}
