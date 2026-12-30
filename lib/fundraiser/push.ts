import { createSign } from "node:crypto";
import { deliveryReport, hash, pushJobId, pushDeliveryId, runPushJob, matchesCanonicalPushOwner, deliverDevices, type PushOwner, type PushJob, type PushJobStore, type PushResult } from "./push-queue";
export { hash } from "./push-queue";
import { sanity } from "./server";
import { normalizePhone } from "./core";
import { canonicalFilter } from "../sanity-storage-compat";
export function configured(){
 try{
  const cfg=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
  return cfg.project_id==='bma-mobile' && !!cfg.private_key && !!cfg.client_email;
 }catch{return false;}
}
// All retry metadata lives in separate Sanity documents, not balances.
const queueClient = sanity.withConfig({ timeout: 5000, maxRetries: 0 });
const store: PushJobStore = {
 async claim(job, patch) {
   try {
     return await queueClient.patch(job._id).ifRevisionId(job._rev!).set(patch).commit<PushJob>();
   } catch (error) {
     if ((error as {statusCode?: number}).statusCode === 409) return null;
     throw error;
   }
 },
 async finish(job, patch) {
   await queueClient.patch(job._id).ifRevisionId(job._rev!).set(patch).commit();
 },
};

type Device = {_id: string; token: string; binding?: string};
type SettledDonation = {_id:string;bmaLegacyId?:string;status?: string; paymentVerified?: boolean; fundraiserCreditedAt?: string; fundraiserId?: string; fundraiserPhone?: string; amount?: number};
class UnregisteredDevice extends Error {}

async function deliverJob(job: PushJob): Promise<ReturnType<typeof deliveryReport> | "skipped"> {
 // Recheck every attempt. Never send to a new owner of a recycled phone or
 // a device belonging to a revoked WhatsApp verification.
 const payments=await queueClient.fetch<SettledDonation[]>(
   `*[_type=="donationTransaction" && (${canonicalFilter}) && (_id==$id || bmaLegacyId==$id)][0...2]{_id,bmaLegacyId,status,paymentVerified,fundraiserCreditedAt,fundraiserId,fundraiserPhone,amount}`,
   {id:job.donationId},{cache:"no-store"});
 if(payments.length!==1) return "skipped";
 const payment=payments[0];
 if (!payment || payment.status !== "success" || payment.paymentVerified !== true ||
     payment.fundraiserCreditedAt !== job.creditedAt ||
     normalizePhone(payment.fundraiserPhone).international !== job.phone || Number(payment.amount) !== job.amount) return "skipped";
 const ownerRows = await queueClient.fetch<(PushOwner & {bmaLegacyId?:string})[]>(`*[_type=="fundraiser" && (${canonicalFilter}) && phone in $phones][0...2]{_id,bmaLegacyId,supabaseUserId,status,waRevoked,waVersion}`, {phones: normalizePhone(job.phone).variants}, {cache:"no-store"});
 if(!matchesCanonicalPushOwner(job,payment.fundraiserId,ownerRows)) return "skipped";
 const devices = await queueClient.fetch<Device[]>(`*[_type=="fundraiserPushDevice" && _id in path("pushDevice.**") &&
   userId==$uid && phone==$phone && coalesce(waVersion,"")==$version &&
   dateTime(_createdAt)<=dateTime($creditedAt) && (automatic==true || expiresAt > now())] |
   order(_updatedAt desc)[0...10]{_id,token,binding}`, {
     uid: job.userId, phone: job.phone, version: job.waVersion, creditedAt: job.creditedAt,
   }, {cache:"no-store"});
 if (!devices.length) return "skipped";
 // A per-device receipt survives a partial failure. Legacy receipts are
 // respected too; the app always gets the same eventId for this donation.
 const keys = devices.map(device => pushDeliveryId(job.donationId, device._id));
 const receipts = await queueClient.getDocuments(keys);
 const states: unknown[] = receipts.flatMap(r => r ? [r.state] : []);
 const recordedKeys = new Set(receipts.flatMap(receipt => receipt ? [receipt._id] : []));
 const recordedDevices = new Set(devices.filter(device => recordedKeys.has(pushDeliveryId(job.donationId, device._id))).map(device => device._id));
 if (recordedDevices.size === devices.length) return deliveryReport(states);
 const access = await firebaseAccess();
 await deliverDevices(devices, recordedDevices, async device => {
   try {
     await send(access, {token: device.token, ...donation(job.donationId, job.amount, device.binding)});
     return "sent";
   } catch (error) {
     if (!(error instanceof UnregisteredDevice)) throw error;
     // An unregistered FCM token is terminal for this event. Do not delete
     // the device record: its token may have been refreshed concurrently.
     return "skipped";
   }
 }, async (device, state) => {
   const saved = await queueClient.createIfNotExists({_id: pushDeliveryId(job.donationId, device._id),
     _type:"fundraiserPushDelivery", state, createdAt: new Date().toISOString()});
   states.push(saved.state);
 });
 return deliveryReport(states);
}

export async function notifyFundraiser(donationId: string): Promise<PushResult> {
 const job = await queueClient.getDocument<PushJob>(pushJobId(donationId));
 return runPushJob(job, store, deliverJob);
}

export async function retryFundraiserNotifications(limit = 4) {
 const summary = {checked: 0, completed: 0, skipped: 0, expired: 0, retry: 0, ignored: 0, errors: 0};
 try {
   const jobs = await queueClient.fetch<PushJob[]>(`*[_type=="fundraiserPushJob" &&
     _id in path("fundraiserPushJob.**") && state in ["pending","sending"] && dateTime(nextAt)<=dateTime($now)] |
     order(nextAt asc)[0...$limit]`, {now: new Date().toISOString(), limit}, {cache:"no-store"});
   summary.checked = jobs.length;
   await Promise.all(jobs.map(async job => {
     try { summary[await runPushJob(job, store, deliverJob)]++; }
     catch { summary.errors++; }
   }));
 } catch {
   summary.errors++;
 }
 if (summary.errors || summary.retry) console.warn("[FCM] Push retry summary", summary);
 return summary;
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
 if(!res.ok){
   const body = await res.json().catch(() => null) as {error?: {details?: {errorCode?: string}[]}} | null;
   if (body?.error?.details?.some(detail => detail.errorCode === "UNREGISTERED")) throw new UnregisteredDevice("FCM token unregistered");
   throw new Error("FCM delivery failed");
 }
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


// Reviewer-only one-shot data message; never invokes a real donation or device queue.
export async function sendReviewerDemoPush(token:string,binding:string,eventId:string){
 if(!/^[A-Za-z0-9_:-]{30,4096}$/.test(token)||!/^[a-f0-9]{64}$/.test(binding)||!/^[a-f0-9]{64}$/.test(eventId))throw new Error('Invalid reviewer push');
 await send(await firebaseAccess(),{token,data:{type:'bma_reviewer_demo',eventId,binding,amount:'1000'},android:{priority:'HIGH',ttl:'60s'}});
}
