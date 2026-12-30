// lib/fundraiser/server.ts  (HANYA untuk server / route handler)
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isRestrictedReviewIdentity, reviewConfig } from "@/lib/play-reviewer-identity";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@sanity/client";

import {
  ACCOUNT_NAME_KEYS, ACCOUNT_NUMBER_KEYS, BANK_KEYS, DEFAULT_COMMISSION_PERCENT,
  DONATION_TYPES, NAME_KEYS, PHONE_KEYS, SUCCESS_STATUSES,
  computeBalances, normalizeCommissionRate, resolveCommissionRate, normalizePhone, pickNumber, pickString,
  creditedDonations, type CommissionRow, isBlockedStatus,
} from "./core";
import { isReferralCode, readReferral, referralBase } from "../referral";
import { canonicalFilter, canonicalCreatedAt, logicalRecordId } from "../sanity-storage-compat";

const SANITY_TOKEN = process.env.SANITY_API_WRITE_TOKEN || process.env.SANITY_API_TOKEN;

export const sanity = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "im4qx3kd",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2024-01-01",
  useCdn: false,
  token: SANITY_TOKEN,
});

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" },
  });
}

export function errorResponse(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    return json({ success: false, message: error.message }, error.status);
  }
  console.error("[FUNDRAISER]", error);
  const status = (error as { statusCode?: number })?.statusCode;
  if (status === 409) {
    return json({ success: false, message: "Data baru saja berubah. Muat ulang halaman lalu coba lagi." }, 409);
  }
  if (status === 401 || status === 403) {
    return json({ success: false, message: "Server belum memiliki izin ke database. Hubungi admin." }, 500);
  }
  return json({ success: false, message: fallback }, 500);
}

/** Identitas SELALU dari session Supabase, tidak pernah dari request. */
export async function getSessionUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !SANITY_TOKEN) {
    console.error("[FUNDRAISER] Env Supabase atau token Sanity belum lengkap.");
    throw new ApiError(500, "Konfigurasi server belum lengkap.");
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list: { name: string; value: string; options?: any }[]) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Context read-only: aman diabaikan.
        }
      },
    },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new ApiError(401, "Silakan login terlebih dahulu.");
  if (isRestrictedReviewIdentity(user, reviewConfig())) throw new ApiError(403, "Akun demo peninjau tidak dapat menggunakan operasi Mitra asli.");

  return {user,supabase};
}

export async function getAccount() {
  const {user,supabase}=await getSessionUser();
  const { data: profile, error } = await supabase
    .from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) {
    console.error("[FUNDRAISER] profile:", error);
    throw new ApiError(500, "Profil pengguna tidak berhasil dibaca.");
  }
  if (!profile) throw new ApiError(404, "Profil pengguna tidak ditemukan.");

  const phone = normalizePhone(pickString(profile, PHONE_KEYS));
  if (!phone.valid) throw new ApiError(400, "Nomor WhatsApp di profil belum diisi atau tidak valid.");

  const name =
    pickString(profile, NAME_KEYS) ||
    String(user.user_metadata?.full_name || "").trim() ||
    user.email || "Fundraiser";

  return {
    user,
    profile: profile as Record<string, unknown>,
    phone,
    name,
    bankName: pickString(profile, BANK_KEYS),
    accountName: pickString(profile, ACCOUNT_NAME_KEYS),
    accountNumber: pickString(profile, ACCOUNT_NUMBER_KEYS),
  };
}

export type Account = Awaited<ReturnType<typeof getAccount>>;

export type Fundraiser = {
  _id: string;
  _rev?: string;
  bmaLegacyId?: string;
  supabaseUserId?: string;
  name?: string;
  phone?: string;
  status?: string;
  feePaid?: number;
  commissionRate?: number;
  feePercentage?: number;
  fundraiserType?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  verifiedPhone?: string;
  waRevoked?: boolean;
  waVersion?: string;
  referralCode?: string;
};

export type PhoneClaim = { _id: string; _rev: string; userId: string; lastWithdrawalId?: string };

/**
 * Satu nomor = satu akun. ID mengandung titik sehingga tidak terbaca publik.
 * createIfNotExists bersifat atomik: akun pertama yang menang.
 * Dokumen ini juga dipakai sebagai kunci anti penarikan ganda.
 */
export async function resolveOwnership(account: Account) {
  const used = new ApiError(409, "Nomor WhatsApp ini sudah digunakan akun lain. Hubungi admin.");

  const docs = await sanity.fetch<Fundraiser[]>(
    `*[_type == "fundraiser" && (${canonicalFilter}) &&
       (supabaseUserId == $userId || phone in $phones)] | order(${canonicalCreatedAt} asc) {
      _id, _rev, bmaLegacyId, supabaseUserId, name, phone, status, feePaid, commissionRate, feePercentage, fundraiserType,
      bankName, accountName, accountNumber, verifiedPhone, waRevoked, waVersion, referralCode
    }`,
    { userId: account.user.id, phones: account.phone.variants }
  );

  if (docs.some((d) => d.supabaseUserId && d.supabaseUserId !== account.user.id)) throw used;

  // Kunci nomor dibuat SETELAH cek di atas, agar akun lain tidak bisa
  // "memesan" nomor yang sudah punya pemilik.
  const claimId = `fundraiserPhone.${account.phone.international}`;
  await sanity.createIfNotExists({
    _id: claimId,
    _type: "fundraiserPhoneClaim",
    userId: account.user.id,
  });
  const claim = (await sanity.getDocument(claimId)) as unknown as PhoneClaim | undefined;
  if (!claim || claim.userId !== account.user.id) throw used;


  const fundraiser = docs.find((d) => d.supabaseUserId === account.user.id) ?? docs[0] ?? null;

  return {
    claim,
    fundraiser,
    blocked: docs.some((d) => isBlockedStatus(d.status)),
    feePaid: Math.max(
      0,
      ...docs.map((d) => Number(d.feePaid) || 0),
      pickNumber(account.profile, ["fee_paid", "feePaid"]) ?? 0
    ),
  };
}

export type Ownership = Awaited<ReturnType<typeof resolveOwnership>>;

/**
 * Nomor di profil bisa diketik siapa saja, jadi penarikan butuh bukti kepemilikan:
 * OTP Supabase, atau admin mengisi field verifiedPhone di dokumen fundraiser.
 */
export function isPhoneVerified(account: Account, fundraiser: Fundraiser | null) {
  if (fundraiser?.waRevoked) return false;
  if (process.env.FUNDRAISER_REQUIRE_VERIFICATION === "false") return true;
  const same = (value?: string) => normalizePhone(value).international === account.phone.international;
  if (account.user.phone_confirmed_at && same(account.user.phone)) return true;
  return fundraiser?.supabaseUserId === account.user.id && same(fundraiser.phone) && same(fundraiser.verifiedPhone);
}

/** Memesan kode unik: budi, budi2, budi3, ... ID bertitik: tidak terbaca publik. */
async function reserveReferralCode(userId: string, name: string) {
  const base = referralBase(name);
  for (let n = 1; n <= 200; n++) {
    // Setelah banyak bentrok, pakai akhiran acak.
    const suffix = n === 1 ? "" : n <= 190 ? String(n) : String(1000 + Math.floor(Math.random() * 9000));
    const code = `${base}${suffix}`;
    const _id = `referralCode.${code}`;
    await sanity.createIfNotExists({ _id, _type: "referralCode", userId });
    const doc = (await sanity.getDocument(_id)) as { userId?: string } | undefined;
    if (doc?.userId === userId) return code;
  }
  throw new Error("Gagal membuat kode referral.");
}

/**
 * Dipakai route pembuat donasi: kode referral -> nomor fundraiser.
 * Kosong bila tidak dikenal, akun diblokir, atau donasi lewat link sendiri.
 */
export async function resolveReferral(request: Request, fallback?: unknown, donorPhone?: string) {
  const ref = readReferral(request, fallback);
  if (!ref) return "";

  let phone = ref; // link lama: ref berupa nomor HP
  if (isReferralCode(ref)) {
    const owner = (await sanity.getDocument(`referralCode.${ref}`)) as { userId?: string } | undefined;
    if (!owner?.userId) return "";
    const fundraiser = await sanity.fetch<Fundraiser | null>(
      `*[_type == "fundraiser" && (${canonicalFilter}) && supabaseUserId == $userId][0] { phone, status }`,
      { userId: owner.userId }
    );
    if (!fundraiser || isBlockedStatus(fundraiser.status)) return "";
    phone = normalizePhone(fundraiser.phone).international;
  }

  return phone === normalizePhone(donorPhone).international ? "" : phone;
}

/** Buat / sinkronkan dokumen fundraiser milik user yang login. */
export async function syncFundraiser(account: Account) {
  const { fundraiser } = await resolveOwnership(account);
  const now = new Date().toISOString();

  const data = {
    supabaseUserId: account.user.id,
    name: account.name,
    phone: account.phone.international,
    email: account.user.email || "",
    updatedAt: now,
    ...(account.bankName ? { bankName: account.bankName } : {}),
    ...(account.accountName ? { accountName: account.accountName } : {}),
    ...(account.accountNumber ? { accountNumber: account.accountNumber } : {}),
  };
  const defaults = {
    status: "active",
    commissionRate: DEFAULT_COMMISSION_PERCENT,
    feePaid: 0,
    createdAt: now,
  };

  const fundraiserId = fundraiser?._id ?? `fundraiser.${account.user.id}`;
  // Sekali dibuat, kode tidak berubah walau nama profil diganti.
  const current = fundraiser?.referralCode ?? "";
  const nickname = pickString(account.profile, ["nickname", "nama_panggilan", "panggilan"]);
  const referralCode = isReferralCode(current)
    ? current
    : await reserveReferralCode(account.user.id, nickname || account.name);

  if (!fundraiser) {
    await sanity.createIfNotExists({ _id: fundraiserId, _type: "fundraiser", ...defaults, ...data, referralCode });
  } else {
    // status tidak ditimpa: keputusan admin (suspended dll.) tetap berlaku.
    if(!fundraiser._rev) throw new ApiError(409,"Data fundraiser berubah. Muat ulang dan coba lagi.");
    const patch=sanity.patch(fundraiserId).ifRevisionId(fundraiser._rev).setIfMissing(defaults).set({ ...data, referralCode });
    if(normalizePhone(fundraiser.phone).international!==account.phone.international || fundraiser.supabaseUserId!==account.user.id){
      patch.unset(["verifiedPhone"]).set({waVersion:crypto.randomUUID()});
    }
    await patch.commit({ visibility: "sync" });
  }

  return {
    fundraiserId,
    referralCode,
    created: !fundraiser,
    status: fundraiser?.status || "active",
  };
}

type Donation = CommissionRow & { _id: string; key?: string; amount?: number };
type Withdrawal = {
  _id: string; amount?: number; status?: string; requestedAt?: string; processedAt?: string;
  paidAt?: string; bankName?: string; accountName?: string; accountNumber?: string;
  referenceNumber?: string; note?: string; adminNote?: string;
};

/** Sumber tunggal data keuangan: dipakai stats DAN withdraw. */
export async function getFinance(account: Account, ownership: Ownership) {
  const owner=ownership.fundraiser;
  const logicalId=owner?logicalRecordId(owner):"-";
  const fundraiserIds=owner?[...new Set([owner._id,logicalId])]:["-"];
  const data = await sanity.fetch<{ donations: Donation[]; withdrawals: Withdrawal[] }>(
    `{
      "donations": *[_type in $types && (${canonicalFilter}) &&
        status in $success && fundraiserId in $fundraiserIds && paymentVerified == true && defined(fundraiserCreditedAt)] | order(${canonicalCreatedAt} desc) {
        _id, amount, status, "fundraiserId": $logicalId, paymentVerified, fundraiserCreditedAt,
        fundraiserFeeAmount, fundraiserFeePercentage, "key": coalesce(orderId, order_id, bmaLegacyId, _id)
      },
      "withdrawals": *[_type == "fundraiserWithdrawal" && (${canonicalFilter}) && (
        userId == $userId || fundraiserPhone in $phones || phone in $phones ||
        fundraiser->phone in $phones || fundraiser._ref in $fundraiserIds
      )] | order(coalesce(requestedAt, _createdAt) desc) {
        _id, amount, status, "requestedAt": coalesce(requestedAt, _createdAt),
        processedAt, paidAt, bankName, accountName, accountNumber,
        referenceNumber, note, adminNote
      }
    }`,
    {
      types: DONATION_TYPES,
      success: SUCCESS_STATUSES,
      phones: account.phone.variants,
      userId: account.user.id,
      fundraiserIds,logicalId,
    }
  );

  const donations = creditedDonations(data.donations ?? [], owner?logicalId:undefined);
  const withdrawals = data.withdrawals ?? [];

  // Tarif hanya dari dokumen yang dikelola admin, bukan dari profil pengguna.
  const commissionRate = resolveCommissionRate(ownership.fundraiser);

  return {
    donations,
    withdrawals,
    balances: computeBalances({ fundraiserId: owner?logicalId:undefined, donations, withdrawals, commissionRate, feePaid: ownership.feePaid }),
  };
}
