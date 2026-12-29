import 'server-only';
import { readRealtime } from '@/lib/sanity-read';
import type { PaymentTransaction } from '@/lib/payment-view';

export type PublicPaymentTransaction = Omit<PaymentTransaction, 'prayer' | 'donorName'>;

// Select only the payment fields required by the existing pages.
export async function loadPublicPayment(orderId: unknown) {
  if(typeof orderId!=='string'||!orderId.trim()||orderId.length>200) return null;
  return readRealtime.fetch<PublicPaymentTransaction|null>(
    `*[_type=="donationTransaction" && orderId==$orderId][0]{
      orderId, status, amount, totalAmount, paymentMethod, gatewayPaymentMethod,
      accountId, paymentAccountId, bankName, accountName, accountNumber, paidAt, expiresAt, expiredAt,
      casakuTransactionId, qrString, "provider":coalesce(paymentProvider,gateway),
      "programTitle":programName->title, "programSlug":coalesce(programName->slug.current,programSlug)
    }`,{orderId:orderId.trim()},{cache:'no-store'});
}
