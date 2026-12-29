import 'server-only';
import {cookies} from 'next/headers';
import {createServerClient} from '@supabase/ssr';
import {createPaymentCapability,validGuestCapability,paymentCookieName} from './payment-capability';
import {storageReader,privateStorageEnabled} from './private-storage-stage2';
import {canonicalFilter} from './sanity-storage-compat';
import {ownsDonationRow} from './donation-ownership';

// Called ONLY for a new dotted private transaction, in checkout route context.
// No order URL or caller response contains the capability. Store only its hash.
export async function issuePaymentCapability(orderId:string) {
  const capability=createPaymentCapability(orderId);
  const jar=await cookies();
  jar.set(capability.name,capability.token,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:24*60*60});
  return {bmaGuestCapabilityHash:capability.hash,bmaGuestCapabilityExpiresAt:capability.expiresAt};
}

async function authenticatedOwner(orderId:string) {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return false;
  try{
    const jar=await cookies();
    const db=createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll:()=>{/* read-only owner check */}}});
    const result=await db.auth.getUser();
    const user=result.data.user;
    if(result.error||!user||typeof user.id!=='string'||!user.id)return false;
    // Production RLS is auth.uid() = user_id and donations has no
    // donor_email column. Verified identity plus an explicitly assigned row
    // and exact order link are both required. Never infer orphan ownership.
    const id=orderId.trim();
    if(!id)return false;
    const checkoutPath='/payment?order_id='+encodeURIComponent(id);
    const exactKeys:[string,string][]=[
      ['invoice_id',id],
      ['order_id',id],
      // Checkout's documented base payload stores this exact payment URL
      // even when both invoice columns are absent. Legacy donate stores
      // a provider ID instead; that is deliberately NOT used as authority.
      ['payment_url','https://www.bma.or.id'+checkoutPath],
      ['payment_url','https://bma.or.id'+checkoutPath],
    ];
    for(const [field,value] of exactKeys){
      try{
        const owned=await db.from('donations').select('user_id').eq(field,value).eq('user_id',user.id).limit(2);
        if(!owned.error&&Array.isArray(owned.data)&&owned.data.length>0&&owned.data.every(row=>ownsDonationRow(row,user)))return true;
      }catch{/* an absent/failed key never broadens the next exact query */}
    }
  }catch{/* deny on auth/network errors without exposing provider detail */}
  return false;
}
export async function canViewPayment(orderId:string,hash:unknown,expiresAt:unknown) {
  if(!orderId||orderId.length>250)return false;
  try{
    const jar=await cookies();
    if(validGuestCapability(jar.get(paymentCookieName(orderId))?.value,hash,expiresAt))return true;
  }catch{/* no valid cookie */}
  return authenticatedOwner(orderId);
}
// For status mutations/admin requests: when private storage is enabled,
// check the exact canonical order before permitting a side effect.
export async function authorizePaymentMutation(orderId:string) {
  if(!privateStorageEnabled())return true;
  if(typeof orderId!=='string'||!orderId.trim()||orderId.length>250)return false;
  try{
    const rows=await storageReader().fetch<{bmaGuestCapabilityHash?:string;bmaGuestCapabilityExpiresAt?:string}[]>(
      `*[_type=="donationTransaction" && (${canonicalFilter}) && orderId==$id][0...2]{bmaGuestCapabilityHash,bmaGuestCapabilityExpiresAt}`,
      {id:orderId.trim()},{cache:'no-store'});
    return rows.length===1&&await canViewPayment(orderId.trim(),rows[0].bmaGuestCapabilityHash,rows[0].bmaGuestCapabilityExpiresAt);
  }catch{return false;}
}
