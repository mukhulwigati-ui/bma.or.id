import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
export function paymentCookieName(orderId:string) {
  return '__Host-bma-pay-'+digest(orderId).slice(0,32);
}
export function createPaymentCapability(orderId:string) {
  if(!orderId||orderId.length>250)throw new TypeError('Invalid payment ID');
  const token=randomBytes(32).toString('base64url');
  return {name:paymentCookieName(orderId),token,hash:digest(token),expiresAt:new Date(Date.now()+24*60*60*1000).toISOString()};
}
export function matchesPaymentCapability(token:unknown,hash:unknown) {
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))return false;
  return timingSafeEqual(Buffer.from(digest(token),'hex'),Buffer.from(hash,'hex'));
}

export function validGuestCapability(token:unknown,hash:unknown,expiresAt:unknown,now=Date.now()) {
  return typeof expiresAt==='string'&&Date.parse(expiresAt)>now&&matchesPaymentCapability(token,hash);
}
