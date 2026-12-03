
// app/api/payments/casaku/webhook/route.ts

import { NextResponse } from "next/server";
import {
  createHmac,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";

import { createClient } from "@sanity/client";
import {
  createClient as createSupabaseClient,
} from "@supabase/supabase-js";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================================
// ENVIRONMENT
// ============================================================================

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "im4qx3kd";

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET || "production";

const SANITY_API_VERSION = "2026-08-31";

const SANITY_WRITE_TOKEN =
  process.env.SANITY_API_WRITE_TOKEN ||
  process.env.SANITY_API_TOKEN ||
  "";

// ============================================================================
// SANITY CLIENT
// ============================================================================

const sanityClient = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  useCdn: false,
  token: SANITY_WRITE_TOKEN || undefined,
});

// ============================================================================
// TYPES
// ============================================================================

interface CasakuWebhookPayload {
  transactionId?: string;
  amount?: number | string;
  packageName?: string;
  appName?: string;
  status?: string;
  paidAt?: string;
}

interface SanityDonationTransaction {
  _id: string;
  _rev?: string;

  orderId?: string;
  transactionId?: string;

  donorName?: string;
  donorPhone?: string;
  donorEmail?: string;

  amount?: number;
  paymentAmount?: number;
  paidAmount?: number;

  status?: string;
  paidAt?: string;
  paymentVerified?: boolean;

  paymentProvider?: string;
  paymentMethod?: string;

  fundraiserPhone?: string;

  programId?: string;
  programTitle?: string;

  programCreditedAt?: string;
  fundraiserCreditedAt?: string;
}

interface FundraiserDocument {
  _id: string;
  _rev?: string;

  name?: string;
  phone?: string;
  status?: string;

  feePercentage?: number;

  totalDanaDihimpun?: number;
  totalTransaksiSukses?: number;
  totalFee?: number;
  sisaSaldoFee?: number;
  feePaid?: number;
}

// ============================================================================
// GROQ PROJECTION
// ============================================================================

const DONATION_PROJECTION = `
  _id,
  _rev,
  orderId,
  transactionId,
  donorName,
  donorPhone,
  donorEmail,
  amount,
  paymentAmount,
  paidAmount,
  status,
  paidAt,
  paymentVerified,
  paymentProvider,
  paymentMethod,
  fundraiserPhone,
  programCreditedAt,
  fundraiserCreditedAt,
  "programId": programName->_id,
  "programTitle": programName->title
`;

// ============================================================================
// HELPERS
// ============================================================================

function cleanText(
  value: unknown,
  maxLength = 500
): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

function safeNumber(
  value: unknown
): number {
  const number = Number(value ?? 0);

  return Number.isFinite(number)
    ? number
    : 0;
}

function normalizePhone(
  value: unknown
): string {
  let phone = cleanText(value, 30).replace(/\D/g, "");

  if (!phone) {
    return "";
  }

  if (phone.startsWith("62")) {
    phone = `0${phone.slice(2)}`;
  }

  return phone;
}

function normalizeSignature(
  value: string
): string {
  return value
    .trim()
    .replace(/^hmac-sha256=/i, "")
    .trim();
}

function isValidHexSignature(
  value: string
): boolean {
  return /^[a-f0-9]{64}$/i.test(value);
}

// ============================================================================
// VERIFY HMAC SHA256
// ============================================================================

function verifySignature({
  rawBody,
  receivedSignature,
  secret,
}: {
  rawBody: string;
  receivedSignature: string;
  secret: string;
}): boolean {
  const signature = normalizeSignature(
    receivedSignature
  );

  if (
    !secret ||
    !signature ||
    !isValidHexSignature(signature)
  ) {
    return false;
  }

  const expectedSignature = createHmac(
    "sha256",
    secret
  )
    .update(rawBody, "utf8")
    .digest("hex");

  const receivedBuffer = Buffer.from(
    signature,
    "hex"
  );

  const expectedBuffer = Buffer.from(
    expectedSignature,
    "hex"
  );

  if (
    receivedBuffer.length !==
    expectedBuffer.length
  ) {
    return false;
  }

  return timingSafeEqual(
    receivedBuffer,
    expectedBuffer
  );
}

// ============================================================================
// DATE FORMAT
// ============================================================================

function formatDonationDate(
  isoDate: string
): string {
  try {
    const date = new Date(isoDate);

    if (Number.isNaN(date.getTime())) {
      return isoDate;
    }

    return new Intl.DateTimeFormat(
      "id-ID",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }
    ).format(date);
  } catch {
    return isoDate;
  }
}

// ============================================================================
// GET DONATION TRANSACTION
// ============================================================================

async function getDonationByTransactionId(
  transactionId: string
): Promise<SanityDonationTransaction | null> {
  return sanityClient.fetch<SanityDonationTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      transactionId == $transactionId
    ][0]{
      ${DONATION_PROJECTION}
    }`,
    {
      transactionId,
    }
  );
}

async function getDonationById(
  id: string
): Promise<SanityDonationTransaction | null> {
  return sanityClient.fetch<SanityDonationTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      ${DONATION_PROJECTION}
    }`,
    {
      id,
    }
  );
}

// ============================================================================
// SUPABASE MIRROR
// ============================================================================

async function syncSupabaseSuccess(
  orderId?: string
): Promise<void> {
  if (!orderId) {
    return;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Supabase hanya mirror.
  // Tidak menggunakan anon key sebagai fallback.

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      "⚠️ Supabase tidak dikonfigurasi. Sinkronisasi dilewati."
    );

    return;
  }

  try {
    const supabaseAdmin = createSupabaseClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { error } = await supabaseAdmin
      .from("donations")
      .update({
        status: "success",
      })
      .eq("invoice_id", orderId);

    if (error) {
      console.error(
        "⚠️ Gagal sinkron status Supabase:",
        error.message
      );
    }
  } catch (error) {
    console.error(
      "⚠️ Error sinkronisasi Supabase:",
      error
    );
  }
}

// ============================================================================
// CREDIT PROGRAM
// ============================================================================

async function creditProgram({
  transaction,
  donationAmount,
  paidAt,
}: {
  transaction: SanityDonationTransaction;
  donationAmount: number;
  paidAt: string;
}) {
  if (transaction.programCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  if (!transaction.programId) {
    console.warn(
      "⚠️ Transaksi tidak memiliki reference program:",
      transaction.orderId
    );

    return {
      credited: false,
      reason: "no_program",
    };
  }

  if (!transaction._rev) {
    throw new Error(
      "Revision transaksi tidak ditemukan untuk credit program."
    );
  }

  const donorName =
    cleanText(transaction.donorName, 150) ||
    "Hamba Allah";

  const donor = {
    _key: randomUUID(),
    _type: "verifiedDonor",
    name: donorName,
    amount: donationAmount,
    date: formatDonationDate(paidAt),
    transactionId: transaction.transactionId,
    orderId: transaction.orderId,
  };

  const programPatch = sanityClient
    .patch(transaction.programId)
    .setIfMissing({
      collectedAmount: 0,
      collectedRaw: 0,
      donors: [],
    })
    .inc({
      collectedAmount: donationAmount,
      collectedRaw: donationAmount,
    })
    .append("donors", [donor]);

  const transactionPatch = sanityClient
    .patch(transaction._id)
    .ifRevisionId(transaction._rev)
    .set({
      programCreditedAt: new Date().toISOString(),
    });

  try {
    await sanityClient
      .transaction()
      .patch(programPatch)
      .patch(transactionPatch)
      .commit();

    console.log(
      "✅ Program berhasil dikredit:",
      {
        programId: transaction.programId,
        orderId: transaction.orderId,
        donationAmount,
      }
    );

    return {
      credited: true,
      reason: "credited",
    };
  } catch (error) {
    // Periksa apakah webhook paralel sudah lebih dahulu
    // menyelesaikan kredit program.

    const fresh = await sanityClient.fetch<{
      programCreditedAt?: string;
    } | null>(
      `*[
        _type == "donationTransaction" &&
        _id == $id
      ][0]{
        programCreditedAt
      }`,
      {
        id: transaction._id,
      }
    );

    if (fresh?.programCreditedAt) {
      return {
        credited: false,
        reason: "already_credited",
      };
    }

    throw error;
  }
}

// ============================================================================
// CREDIT FUNDRAISER
// ============================================================================

async function creditFundraiser({
  transaction,
  donationAmount,
}: {
  transaction: SanityDonationTransaction;
  donationAmount: number;
}) {
  if (transaction.fundraiserCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  const fundraiserPhone = normalizePhone(
    transaction.fundraiserPhone
  );

  if (!fundraiserPhone) {
    return {
      credited: false,
      reason: "no_fundraiser",
    };
  }

  const phone0 = fundraiserPhone;

  const phone62 = fundraiserPhone.startsWith("0")
    ? `62${fundraiserPhone.slice(1)}`
    : fundraiserPhone;

  const phonePlus62 = `+${phone62}`;

  const fundraiser =
    await sanityClient.fetch<FundraiserDocument | null>(
      `*[
        _type == "fundraiser" &&
        (
          phone == $phone0 ||
          phone == $phone62 ||
          phone == $phonePlus62
        )
      ][0]{
        _id,
        _rev,
        name,
        phone,
        status,
        feePercentage,
        totalDanaDihimpun,
        totalTransaksiSukses,
        totalFee,
        sisaSaldoFee,
        feePaid
      }`,
      {
        phone0,
        phone62,
        phonePlus62,
      }
    );

  if (!fundraiser) {
    console.warn(
      "⚠️ Fundraiser tidak ditemukan:",
      fundraiserPhone
    );

    return {
      credited: false,
      reason: "fundraiser_not_found",
    };
  }

  if (
    fundraiser.status &&
    fundraiser.status !== "active"
  ) {
    console.warn(
      "⚠️ Fundraiser tidak aktif:",
      {
        fundraiserId: fundraiser._id,
        status: fundraiser.status,
      }
    );

    return {
      credited: false,
      reason: "fundraiser_inactive",
    };
  }

  const feePercentage = Math.max(
    0,
    Math.min(
      100,
      safeNumber(fundraiser.feePercentage)
    )
  );

  const feeAmount = Math.round(
    donationAmount * (feePercentage / 100)
  );

  // Ambil revision transaksi terbaru.
  // Credit program mungkin sudah mengubah revision.

  const freshTransaction =
    await sanityClient.fetch<{
      _rev?: string;
      fundraiserCreditedAt?: string;
    } | null>(
      `*[
        _type == "donationTransaction" &&
        _id == $id
      ][0]{
        _rev,
        fundraiserCreditedAt
      }`,
      {
        id: transaction._id,
      }
    );

  if (freshTransaction?.fundraiserCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  if (!freshTransaction?._rev) {
    throw new Error(
      "Revision transaksi tidak ditemukan untuk credit fundraiser."
    );
  }

  if (!fundraiser._rev) {
    throw new Error(
      "Revision fundraiser tidak ditemukan."
    );
  }

  const fundraiserPatch = sanityClient
    .patch(fundraiser._id)
    .ifRevisionId(fundraiser._rev)
    .setIfMissing({
      totalDanaDihimpun: 0,
      totalTransaksiSukses: 0,
      totalFee: 0,
      sisaSaldoFee: 0,
      feePaid: 0,
    })
    .inc({
      totalDanaDihimpun: donationAmount,
      totalTransaksiSukses: 1,
      totalFee: feeAmount,
      sisaSaldoFee: feeAmount,
    })
    .set({
      updatedAt: new Date().toISOString(),
    });

  const transactionPatch = sanityClient
    .patch(transaction._id)
    .ifRevisionId(freshTransaction._rev)
    .set({
      fundraiserCreditedAt: new Date().toISOString(),
    });

  try {
    await sanityClient
      .transaction()
      .patch(fundraiserPatch)
      .patch(transactionPatch)
      .commit();

    console.log(
      "✅ Fundraiser berhasil dikredit:",
      {
        fundraiserId: fundraiser._id,
        orderId: transaction.orderId,
        donationAmount,
        feePercentage,
        feeAmount,
      }
    );

    return {
      credited: true,
      reason: "credited",
      feeAmount,
    };
  } catch (error) {
    const fresh = await sanityClient.fetch<{
      fundraiserCreditedAt?: string;
    } | null>(
      `*[
        _type == "donationTransaction" &&
        _id == $id
      ][0]{
        fundraiserCreditedAt
      }`,
      {
        id: transaction._id,
      }
    );

    if (fresh?.fundraiserCreditedAt) {
      return {
        credited: false,
        reason: "already_credited",
      };
    }

    throw error;
  }
}

// ============================================================================
// POST WEBHOOK
// ============================================================================

export async function POST(
  request: Request
) {
  try {
    // ========================================================================
    // 1. CHECK ENVIRONMENT
    // ========================================================================

    const webhookSecret =
      process.env.CASAKU_WEBHOOK_SECRET?.trim();

    const sanityToken = (
      process.env.SANITY_API_WRITE_TOKEN ||
      process.env.SANITY_API_TOKEN ||
      ""
    ).trim();

    if (!webhookSecret) {
      console.error(
        "❌ CASAKU_WEBHOOK_SECRET belum dikonfigurasi."
      );

      return NextResponse.json(
        {
          success: false,
          message: "Server configuration error: webhook secret missing.",
        },
        {
          status: 500,
        }
      );
    }

    if (!sanityToken) {
      console.error(
        "❌ SANITY_API_WRITE_TOKEN / SANITY_API_TOKEN belum dikonfigurasi."
      );

      return NextResponse.json(
        {
          success: false,
          message: "Server configuration error: Sanity write token missing.",
        },
        {
          status: 500,
        }
      );
    }

    // ========================================================================
    // 2. READ SIGNATURE HEADER
    // ========================================================================

    const receivedSignature =
      request.headers.get("x-casaku-signature")?.trim() || "";

    if (!receivedSignature) {
      console.warn(
        "⚠️ Webhook Casaku tidak menyertakan signature."
      );

      return NextResponse.json(
        {
          success: false,
          message: "Missing signature.",
        },
        {
          status: 401,
        }
      );
    }

    // ========================================================================
    // 3. READ RAW BODY
    //
    // Jangan parse JSON sebelum signature diverifikasi.
    // ========================================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return NextResponse.json(
        {
          success: false,
          message: "Empty webhook payload.",
        },
        {
          status: 400,
        }
      );
    }

    // ========================================================================
    // 4. VERIFY HMAC SHA256
    // ========================================================================

    const signatureValid = verifySignature({
      rawBody,
      receivedSignature,
      secret: webhookSecret,
    });

    if (!signatureValid) {
      console.warn(
        "⚠️ Signature webhook Casaku tidak valid."
      );

      return NextResponse.json(
        {
          success: false,
          message: "Invalid signature.",
        },
        {
          status: 401,
        }
      );
    }

    // ========================================================================
    // 5. PARSE JSON
    // ========================================================================

    let payload: CasakuWebhookPayload;

    try {
      payload = JSON.parse(rawBody) as CasakuWebhookPayload;
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON payload.",
        },
        {
          status: 400,
        }
      );
    }

    // ========================================================================
    // 6. VALIDATE PAYLOAD
    // ========================================================================

    const transactionId = cleanText(
      payload.transactionId,
      250
    );

    const webhookStatus = cleanText(
      payload.status,
      30
    ).toLowerCase();

    const webhookAmount = Number(
      payload.amount ?? 0
    );

    const packageName = cleanText(
      payload.packageName,
      150
    );

    const appName = cleanText(
      payload.appName,
      150
    );

    const paidAt = cleanText(
      payload.paidAt,
      100
    );

    if (!transactionId) {
      return NextResponse.json(
        {
          success: false,
          message: "transactionId tidak ditemukan.",
        },
        {
          status: 400,
        }
      );
    }

    // Webhook non-paid tidak mengubah transaksi.
    // Respons 200 agar tidak dilakukan retry yang tidak diperlukan.

    if (webhookStatus !== "paid") {
      console.log(
        "ℹ️ Webhook non-paid diabaikan:",
        {
          transactionId,
          status: webhookStatus,
        }
      );

      return NextResponse.json(
        {
          success: true,
          ignored: true,
          message: "Webhook bukan status paid.",
          transactionId,
          status: webhookStatus,
        },
        {
          status: 200,
        }
      );
    }

    if (
      !Number.isFinite(webhookAmount) ||
      webhookAmount <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Nominal webhook tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    // ========================================================================
    // 7. FIND SANITY TRANSACTION
    // ========================================================================

    let transaction =
      await getDonationByTransactionId(transactionId);

    if (!transaction) {
      console.error(
        "❌ Transaksi Casaku tidak ditemukan di Sanity:",
        transactionId
      );

      // Non-2xx agar Casaku dapat melakukan retry.
      return NextResponse.json(
        {
          success: false,
          message: "Transaction not found.",
          transactionId,
        },
        {
          status: 404,
        }
      );
    }

    // ========================================================================
    // 8. VERIFY PAYMENT AMOUNT
    //
    // amount dari webhook harus cocok dengan paymentAmount.
    // paymentAmount adalah nominal QRIS yang benar-benar dibayar.
    // ========================================================================

    const expectedPaymentAmount = safeNumber(
      transaction.paymentAmount ??
      transaction.amount
    );

    if (
      expectedPaymentAmount <= 0 ||
      expectedPaymentAmount !== webhookAmount
    ) {
      console.error(
        "❌ Nominal pembayaran Casaku tidak cocok:",
        {
          transactionId,
          expected: expectedPaymentAmount,
          received: webhookAmount,
          orderId: transaction.orderId,
        }
      );

      return NextResponse.json(
        {
          success: false,
          message: "Payment amount mismatch.",
          transactionId,
          expectedAmount: expectedPaymentAmount,
          receivedAmount: webhookAmount,
        },
        {
          status: 409,
        }
      );
    }

    // ========================================================================
    // 9. GET ORIGINAL DONATION AMOUNT
    //
    // Gunakan amount, bukan paymentAmount.
    // Kode unik QRIS tidak ikut menjadi donasi.
    // ========================================================================

    const donationAmount = safeNumber(
      transaction.amount
    );

    if (
      !Number.isFinite(donationAmount) ||
      donationAmount <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Donation amount invalid.",
          transactionId,
        },
        {
          status: 409,
        }
      );
    }

    const verifiedPaidAt =
      paidAt ||
      transaction.paidAt ||
      new Date().toISOString();

    // ========================================================================
    // 10. ENSURE PAYMENT SUCCESS
    //
    // Tetap lengkapi paymentVerified meskipun status sudah success.
    // Ini penting jika status sebelumnya diubah oleh endpoint lain.
    // ========================================================================

    const needsPaymentUpdate =
      transaction.status !== "success" ||
      transaction.paymentVerified !== true ||
      transaction.paymentProvider !== "casaku" ||
      transaction.paymentMethod !== "qris" ||
      safeNumber(transaction.paidAmount) !== webhookAmount ||
      !transaction.paidAt;

    if (needsPaymentUpdate) {
      const paymentPatch: Record<string, unknown> = {
        status: "success",
        paymentProvider: "casaku",
        paymentMethod: "qris",
        paymentVerified: true,
        paidAt: verifiedPaidAt,
        paidAmount: webhookAmount,
        updatedAt: new Date().toISOString(),
      };

      if (packageName) {
        paymentPatch.paymentPackageName = packageName;
      }

      if (appName) {
        paymentPatch.paymentAppName = appName;
      }

      await sanityClient
        .patch(transaction._id)
        .set(paymentPatch)
        .commit();

      transaction = await getDonationById(
        transaction._id
      );

      if (!transaction) {
        throw new Error(
          "Transaksi tidak ditemukan setelah update status success."
        );
      }
    }

    // ========================================================================
    // 11. CREDIT PROGRAM
    // ========================================================================

    const programResult = await creditProgram({
      transaction,
      donationAmount,
      paidAt: verifiedPaidAt,
    });

    // ========================================================================
    // 12. REFRESH TRANSACTION
    //
    // Credit program mengubah revision transaksi.
    // Ambil ulang sebelum kredit fundraiser.
    // ========================================================================

    transaction = await getDonationById(
      transaction._id
    );

    if (!transaction) {
      throw new Error(
        "Transaksi tidak ditemukan setelah credit program."
      );
    }

    // ========================================================================
    // 13. CREDIT FUNDRAISER
    // ========================================================================

    const fundraiserResult = await creditFundraiser({
      transaction,
      donationAmount,
    });

    // ========================================================================
    // 14. SYNC SUPABASE
    // ========================================================================

    await syncSupabaseSuccess(
      transaction.orderId
    );

    // ========================================================================
    // 15. SUCCESS RESPONSE
    // ========================================================================

    console.log(
      "✅ Webhook Casaku berhasil diproses:",
      {
        transactionId,
        orderId: transaction.orderId,
        donationAmount,
        paymentAmount: webhookAmount,
        program: programResult,
        fundraiser: fundraiserResult,
      }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Webhook processed.",
        transactionId,
        orderId: transaction.orderId || null,
        status: "success",
        donationAmount,
        paymentAmount: webhookAmount,
        program: programResult,
        fundraiser: fundraiserResult,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "🔥 Error webhook Casaku:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Internal server error.",
      },
      {
        // Non-2xx agar Casaku dapat retry.
        status: 500,
      }
    );
  }
}
