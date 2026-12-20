import 'server-only';
import { readRealtime } from '@/lib/sanity-read';
import { confirmedStatuses } from '@/lib/donor-prayer';

const BANKS = {
  bri: {
    name: "Bank BRI",
    accountNumber: "002201028443533",
    accountName: "Baitul Maal Al Muttaqin",
  },
  bsi: {
    name: "Bank BSI",
    accountNumber: "7120202043",
    accountName: "Baitul Maal Al Muttaqin",
  },
};

// Nomor WhatsApp admin BMA untuk bantuan dan konfirmasi manual.
export const ADMIN_WHATSAPP = "6288808691230";

export type PaymentTransaction = {
  programTitle?: string;
  programSlug?: string;
  prayer?: string;
  paidAt?: string;
  provider?: string;
  orderId?: string;
  casakuTransactionId?: string;
  donorName?: string;
  amount?: number;
  totalAmount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  qrString?: string;
  status?: string;
  expiredAt?: string;
  expiresAt?: string;
  accountId?: string;
  paymentAccountId?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
};

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

export function formatRupiah(value?: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function parseExpiry(value?: string | null): number {
  if (!value) return NaN;
  const v = value.trim();
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(v);
  const iso = hasZone ? v : `${v.replace(" ", "T")}+07:00`;
  return new Date(iso).getTime();
}

export function getBank(transaction: PaymentTransaction) {
  const accountId = (
    transaction.accountId ||
    transaction.paymentAccountId ||
    ""
  ).toLowerCase();
  const bankName = (transaction.bankName || "").toLowerCase();

  if (
    accountId === "f973cc9c-43c3-45be-8f5e-467aabaa5ba2" ||
    bankName.includes("bri")
  ) {
    return BANKS.bri;
  }
  if (
    accountId === "fd26cd98-72fc-4cc7-bcda-b02a76777868" ||
    bankName.includes("bsi")
  ) {
    return BANKS.bsi;
  }
  if (transaction.accountNumber) {
    return {
      name: transaction.bankName || "Transfer Bank",
      accountNumber: transaction.accountNumber,
      accountName: transaction.accountName || "Baitul Maal Al Muttaqin",
    };
  }
  return null;
}

export function paymentState(tx:PaymentTransaction, now=Date.now()){
  const s=String(tx.status||'').trim().toLowerCase();
  if(confirmedStatuses.includes(s)) return 'paid';
  if(['cancel','cancelled','canceled','failed','failure','deny','denied'].includes(s)) return 'cancelled';
  if(['refund','refunded'].includes(s)) return 'refunded';
  if(['expired','expire'].includes(s)) return 'expired';
  if(!['pending','unpaid','waiting'].includes(s)) return 'unknown';
  if(parseExpiry(tx.expiresAt||tx.expiredAt)<=now) return 'expired';
  return 'pending';
}

export function paymentDate(value?:string){
  const ms=parseExpiry(value);
  return Number.isFinite(ms) ? new Date(ms).toLocaleString('id-ID',{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB' : '';
}

export async function loadPayment(orderId:unknown) {
  if(typeof orderId!=='string'||!orderId.trim()||orderId.length>200) return null;
  return readRealtime.fetch<PaymentTransaction|null>(
    `*[_type=="donationTransaction" && orderId==$orderId][0]{
      orderId, status, amount, totalAmount, donorName, paymentMethod, gatewayPaymentMethod,
      accountId, paymentAccountId, bankName, accountName, accountNumber, paidAt, expiresAt, expiredAt,
      casakuTransactionId, qrString, "provider":coalesce(paymentProvider,gateway),
      "programTitle":programName->title, "programSlug":coalesce(programName->slug.current,programSlug),
      "prayer":select(prayerPublic==true && coalesce(prayerHidden,false)==false => prayerText)
    }`,{orderId:orderId.trim()},{cache:'no-store'});
}
