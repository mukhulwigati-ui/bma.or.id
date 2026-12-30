import 'server-only';
import { storageReader,privateStorageEnabled } from '@/lib/private-storage-stage2';
import { canonicalFilter } from '@/lib/sanity-storage-compat';
import {canViewPayment} from '@/lib/payment-authority';
import type { PaymentTransaction } from '@/lib/payment-view';

export type PublicPaymentTransaction = Omit<PaymentTransaction, 'prayer' | 'donorName'> & {access?:'authorized'|'status-only'};

// Select only the payment fields required by the existing pages.
export async function loadPublicPayment(orderId: unknown):Promise<PublicPaymentTransaction|null> {
  if(typeof orderId!=='string'||!orderId.trim()||orderId.length>200) return null;
  const reader=storageReader();
  const id=orderId.trim();
  if(privateStorageEnabled()){
    const matches=await reader.fetch<{status?:string;bmaGuestCapabilityHash?:string;bmaGuestCapabilityExpiresAt?:string}[]>(
      `*[_type=="donationTransaction" && (${canonicalFilter}) && orderId==$orderId][0...2]{status,bmaGuestCapabilityHash,bmaGuestCapabilityExpiresAt}`,
      {orderId:id},{cache:'no-store'});
    if(matches.length!==1)return null;
    if(!await canViewPayment(id,matches[0].bmaGuestCapabilityHash,matches[0].bmaGuestCapabilityExpiresAt)) {
      return {orderId:id,status:matches[0].status,access:'status-only'};
    }
  }
  const rows=await reader.fetch<PublicPaymentTransaction[]>(
    `*[_type=="donationTransaction" && (${canonicalFilter}) && orderId==$orderId][0...2]{
      orderId, status, amount, totalAmount, paymentMethod, gatewayPaymentMethod,
      accountId, paymentAccountId, bankName, accountName, accountNumber, paidAt, expiresAt, expiredAt,
      casakuTransactionId, qrString, "provider":coalesce(paymentProvider,gateway),
      "programTitle":programName->title, "programSlug":coalesce(programName->slug.current,programSlug)
    }`,{orderId:orderId.trim()},{cache:'no-store'});
  return rows.length===1?{...rows[0],access:'authorized'}:null; // fail closed on collisions
}
