import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
// One isolated, private, bounded Grant record; no donor or fundraiser data.
export const DEMO_GRANT_ID='bmaPrivate.reviewerPushGrant.v1';
export const DEMO_GRANT_TYPE='bmaReviewerPushGrant';
export const DEMO_PUSH_ORIGIN='https://www.bma.or.id';
const TTL=180_000, COOLDOWN=30_000, HOUR=3_600_000;
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const demoCode=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{96}$/.test(x);
const nonceOk=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const mac=(key:string,ownerHash:string,nonce:string)=>createHmac('sha256',Buffer.from(key,'hex')).update('bma-reviewer-push-v1:'+ownerHash+':'+nonce).digest('hex');
const tokenOk=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{30,4096}$/.test(x);
export type Grant={_id:string;_type:string;_rev?:string;ownerHash:string;codeHash:string|null;issuedAt:number;expiresAt:number;windowStart:number;issuedCount:number;used:boolean};
type Fields=Omit<Grant,'_id'|'_type'|'_rev'>;
type Deps={
 enabled:()=>boolean; configured:()=>boolean; secret:()=>string|undefined; ownerId:()=>string|undefined; allowIssue:()=>Promise<boolean>;
 read:()=>Promise<Grant|undefined>; save:(old:Grant|undefined,fields:Fields)=>Promise<void>;
 send:(token:string,binding:string,eventId:string)=>Promise<void>; now?:()=>number; random?:()=>string;
};
const response=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'}});
const denied=()=>response({success:false,message:'Kode tidak berlaku atau sudah digunakan.'},403);
const unavailable=()=>response({success:false,message:'Uji notifikasi belum tersedia.'},503);
function validateGrant(g:Grant|undefined):boolean{
 return !g||(g._id===DEMO_GRANT_ID&&g._type===DEMO_GRANT_TYPE&&typeof g._rev==='string'&&hex(g.ownerHash)&&
 (g.codeHash===null||hex(g.codeHash))&&Number.isSafeInteger(g.issuedAt)&&Number.isSafeInteger(g.expiresAt)&&
 Number.isSafeInteger(g.windowStart)&&Number.isSafeInteger(g.issuedCount)&&g.issuedCount>=0&&typeof g.used==='boolean');
}
export function reviewerPushHandler(d:Deps){
 return async(req:Request)=>{
  try {
   if(!d.enabled())return response({success:false},404);
   const owner=d.ownerId(),secret=d.secret();
   if(!owner||!hex(secret)||!d.configured())return unavailable();
   const url=new URL(req.url);
   if(url.origin!==DEMO_PUSH_ORIGIN||url.pathname!=='/api/reviewer-demo/push'||req.method!=='POST')return denied();
   if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return denied();
   if(Number(req.headers.get('content-length')||0)>8192)return response({success:false},413);
   const raw=await req.text();
   if(raw.length>8192)return response({success:false},413);
   const body=JSON.parse(raw);
   if(!body||typeof body!=='object'||Array.isArray(body))return denied();
   const now=d.now?.()??Date.now(),ownerHash=digest(owner);
   if(body.action==='issue'){
    if(req.headers.get('origin')!==DEMO_PUSH_ORIGIN||Object.keys(body).length!==1||!await d.allowIssue())return denied();
    const old=await d.read();if(!validateGrant(old))return unavailable();
    // Fixed doc and revision guard protect the free tier even with concurrent requests.
    if(old&&now-old.issuedAt<COOLDOWN)return response({success:false,message:'Tunggu 30 detik sebelum membuat kode baru.'},429);
    const activeWindow=old&&now>=old.windowStart&&now-old.windowStart<HOUR;
    const count=activeWindow?old.issuedCount:0;
    if(count>=8)return response({success:false,message:'Batas 8 uji per jam tercapai.'},429);
    const nonce=d.random?.()??randomBytes(16).toString('hex');
    if(!nonceOk(nonce))return unavailable();
    const code=nonce+mac(secret,ownerHash,nonce);
    await d.save(old,{ownerHash,codeHash:digest(code),issuedAt:now,expiresAt:now+TTL,windowStart:activeWindow?old.windowStart:now,issuedCount:count+1,used:false});
    return response({success:true,code,expiresIn:TTL/1000});
   }
   if(body.action!=='redeem'||Object.keys(body).length!==4||!demoCode(body.code)||!hex(body.binding)||!tokenOk(body.token))return denied();
   if(req.headers.get('origin')&&req.headers.get('origin')!==DEMO_PUSH_ORIGIN)return denied();
   const nonce=body.code.slice(0,32),signature=body.code.slice(32);
   if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(mac(secret,ownerHash,nonce),'hex')))return denied();
   const old=await d.read();
   if(!validateGrant(old)||!old||old.ownerHash!==ownerHash||old.used||!old.codeHash||now<old.issuedAt||now>=old.expiresAt)return denied();
   if(!timingSafeEqual(Buffer.from(digest(body.code),'hex'),Buffer.from(old.codeHash,'hex')))return denied();
   // Consume before external effects; never retry after an ambiguous provider response.
   const {ownerHash:o,issuedAt,expiresAt,windowStart,issuedCount}=old;
   await d.save(old,{ownerHash:o,codeHash:null,issuedAt,expiresAt,windowStart,issuedCount,used:true});
   await d.send(body.token,body.binding,digest('reviewer-demo:'+body.code));
   return response({success:true});
  }catch{return unavailable();}
 };
}
