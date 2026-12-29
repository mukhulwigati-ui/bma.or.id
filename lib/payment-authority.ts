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
    if(result.error||!user)return false;
    // Caller-supplied email or order ID alone is never authority. RLS and
    // explicit verified ownership both must permit the row. Old invoice
    // column variants are tried independently, never an unfiltered lookup.
    for(const field of ['invoice_id','order_id']){
      const owned=await db.from('donations').select('user_id,donor_email').eq(field,orderId).eq('user_id',user.id).limit(2);
      if(!owned.error&&owned.data?.some(row=>ownsDonationRow(row,user)))return true;
      if(user.email&&user.email_confirmed_at){
        const legacy=await db.from('donations').select('user_id,donor_email').eq(field,orderId).is('user_id',null).eq('donor_email',user.email).limit(2);
        if(!legacy.error&&legacy.data?.some(row=>ownsDonationRow(row,user)))return true;
      }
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
