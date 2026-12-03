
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

const FONNTE_TOKEN =
  process.env.FONNTE_TOKEN ||
  process.env.FONNTE_API_TOKEN ||
  "";

const FONNTE_SEND_URL = "https://api.fonnte.com/send";

// Jika status sending lebih dari 5 menit, callback berikutnya
// boleh mengambil alih dan mencoba mengirim ulang.
const WHATSAPP_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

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

  thankYouWhatsappStatus?: string;
  thankYouWhatsappSentAt?: string;
  thankYouWhatsappSendingAt?: string;
  thankYouWhatsappError?: string;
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

interface FonnteResponse {
  status?: boolean;
  detail?: string;
  reason?: string;
  id?: string;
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
  thankYouWhatsappStatus,
  thankYouWhatsappSentAt,
  thankYouWhatsappSendingAt,
  thankYouWhatsappError,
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

function safeNumber(value: unknown): number {
  const number = Number(value ?? 0);

  return Number.isFinite(number) ? number : 0;
}

function normalizePhone(value: unknown): string {
  let phone = cleanText(value, 30).replace(/\D/g, "");

  if (!phone) return "";

  if (phone.startsWith("62")) {
    phone = `0${phone.slice(2)}`;
  }

  return phone;
}

// Format nomor untuk Fonnte: 08xxxx menjadi 628xxxx.
function toFonntePhone(value: unknown): string {
  let phone = cleanText(value, 30).replace(/\D/g, "");

  if (!phone) return "";

  if (phone.startsWith("0")) {
    phone = `62${phone.slice(1)}`;
  } else if (!phone.startsWith("62")) {
    phone = `62${phone}`;
  }

  return phone;
}

function normalizeSignature(value: string): string {
  return value
    .trim()
    .replace(/^(hmac-sha256|sha256)=/i, "")
    .trim();
}

function isValidHexSignature(value: string): boolean {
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
  const signature = normalizeSignature(receivedSignature);

  if (
    !secret ||
    !signature ||
    !isValidHexSignature(signature)
  ) {
    return false;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const receivedBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(receivedBuffer, expectedBuffer);
}

// ============================================================================
// DATE AND CURRENCY FORMAT
// ============================================================================

function formatDonationDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);

    if (Number.isNaN(date.getTime())) {
      return isoDate;
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(date);
  } catch {
    return isoDate;
  }
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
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
    { transactionId }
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
    { id }
  );
}

// ============================================================================
// SUPABASE MIRROR
// ============================================================================

async function syncSupabaseSuccess(
  orderId?: string
): Promise<void> {
  if (!orderId) return;

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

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
      .update({ status: "success" })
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
    cleanText(transaction.donorName, 150) || "Hamba Allah";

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

    console.log("✅ Program berhasil dikredit:", {
      programId: transaction.programId,
      orderId: transaction.orderId,
      donationAmount,
    });

    return {
      credited: true,
      reason: "credited",
    };
  } catch (error) {
    const fresh = await sanityClient.fetch<{
      programCreditedAt?: string;
    } | null>(
      `*[
        _type == "donationTransaction" &&
        _id == $id
      ][0]{
        programCreditedAt
      }`,
      { id: transaction._id }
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
    Math.min(100, safeNumber(fundraiser.feePercentage))
  );

  const feeAmount = Math.round(
    donationAmount * (feePercentage / 100)
  );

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
      { id: transaction._id }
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

    console.log("✅ Fundraiser berhasil dikredit:", {
      fundraiserId: fundraiser._id,
      orderId: transaction.orderId,
      donationAmount,
      feePercentage,
      feeAmount,
    });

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
      { id: transaction._id }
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
// BUILD THANK YOU MESSAGE
// ============================================================================

function buildThankYouMessage({
  transaction,
  donationAmount,
  paidAt,
}: {
  transaction: SanityDonationTransaction;
  donationAmount: number;
  paidAt: string;
}): string {
  const donorName =
    cleanText(transaction.donorName, 100) || "Hamba Allah";

  const programTitle =
    cleanText(transaction.programTitle, 150);

  const orderId =
    cleanText(transaction.orderId, 100);

  const dateText = formatDonationDate(paidAt);

  const lines = [
    `Assalamu'alaikum warahmatullahi wabarakatuh.`,
    ``,
    `Yth. Bapak/Ibu ${donorName},`,
    ``,
    `Alhamdulillah, donasi Anda telah kami terima dengan baik.`,
    ``,
    `Terima kasih atas kepercayaan dan kepedulian Anda untuk mendukung program kebaikan BMA.`,
    ``,
    `*Rincian donasi:*`,
    `Nominal: ${formatRupiah(donationAmount)}`,
  ];

  if (programTitle) {
    lines.push(`Program: ${programTitle}`);
  }

  lines.push(`Tanggal: ${dateText}`);

  if (orderId) {
    lines.push(`ID transaksi: ${orderId}`);
  }

  lines.push(
    ``,
    `Semoga Allah SWT menerima amal kebaikan Anda, melipatgandakan pahala, serta memberikan keberkahan pada harta dan keluarga.`,
    ``,
    `Jazakumullahu khairan.`,
    ``,
    `Hormat kami,`,
    `*BMA*`
  );

  return lines.join("\n");
}

// ============================================================================
// SEND WHATSAPP THANK YOU VIA FONNTE
// ============================================================================

async function sendThankYouWhatsapp({
  transaction,
  donationAmount,
  paidAt,
}: {
  transaction: SanityDonationTransaction;
  donationAmount: number;
  paidAt: string;
}): Promise<{
  sent: boolean;
  reason: string;
  phone?: string;
}> {
  const token = (
    process.env.FONNTE_TOKEN ||
    process.env.FONNTE_API_TOKEN ||
    ""
  ).trim();

  if (!token) {
    throw new Error(
      "Token Fonnte belum dikonfigurasi. Isi FONNTE_TOKEN di Vercel."
    );
  }

  const phone = toFonntePhone(transaction.donorPhone);

  if (!phone) {
    console.warn(
      "⚠️ WhatsApp tidak dikirim: nomor donorPhone kosong.",
      transaction.orderId
    );

    return {
      sent: false,
      reason: "donor_phone_empty",
    };
  }

  // Ambil dokumen terbaru agar revision dan status pengiriman akurat.
  const fresh = await getDonationById(transaction._id);

  if (!fresh) {
    throw new Error(
      "Transaksi tidak ditemukan saat menyiapkan WhatsApp."
    );
  }

  if (fresh.thankYouWhatsappSentAt) {
    return {
      sent: false,
      reason: "already_sent",
      phone,
    };
  }

  const sendingAt = fresh.thankYouWhatsappSendingAt
    ? new Date(fresh.thankYouWhatsappSendingAt).getTime()
    : 0;

  const lockIsActive =
    fresh.thankYouWhatsappStatus === "sending" &&
    sendingAt > 0 &&
    Date.now() - sendingAt < WHATSAPP_LOCK_TIMEOUT_MS;

  if (lockIsActive) {
    console.log(
      "ℹ️ WhatsApp sedang diproses callback lain:",
      fresh.orderId
    );

    return {
      sent: false,
      reason: "sending_in_progress",
      phone,
    };
  }

  if (!fresh._rev) {
    throw new Error(
      "Revision transaksi tidak ditemukan untuk penguncian WhatsApp."
    );
  }

  // Claim pengiriman menggunakan revision Sanity.
  // Mencegah dua callback normal mengirim pesan bersamaan.
  try {
    await sanityClient
      .patch(fresh._id)
      .ifRevisionId(fresh._rev)
      .set({
        thankYouWhatsappStatus: "sending",
        thankYouWhatsappSendingAt: new Date().toISOString(),
        thankYouWhatsappError: "",
      })
      .commit();
  } catch (error) {
    const latest = await getDonationById(fresh._id);

    if (latest?.thankYouWhatsappSentAt) {
      return {
        sent: false,
        reason: "already_sent",
        phone,
      };
    }

    if (
      latest?.thankYouWhatsappStatus === "sending"
    ) {
      return {
        sent: false,
        reason: "sending_in_progress",
        phone,
      };
    }

    throw error;
  }

  const message = buildThankYouMessage({
    transaction: fresh,
    donationAmount,
    paidAt,
  });

  try {
    const formData = new URLSearchParams();

    formData.set("target", phone);
    formData.set("message", message);

    const response = await fetch(FONNTE_SEND_URL, {
      method: "POST",
      headers: {
        Authorization: token,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const responseText = await response.text();

    let result: FonnteResponse = {};

    try {
      result = JSON.parse(responseText) as FonnteResponse;
    } catch {
      throw new Error(
        `Respons Fonnte bukan JSON: ${responseText.slice(0, 300)}`
      );
    }

    if (!response.ok || result.status !== true) {
      throw new Error(
        cleanText(
          result.detail || result.reason ||
          responseText ||
          `HTTP ${response.status}`,
          500
        )
      );
    }

    const sentAt = new Date().toISOString();

    await sanityClient
      .patch(fresh._id)
      .set({
        thankYouWhatsappStatus: "sent",
        thankYouWhatsappSentAt: sentAt,
        thankYouWhatsappSendingAt: "",
        thankYouWhatsappError: "",
        thankYouWhatsappMessageId: cleanText(result.id, 150),
        thankYouWhatsappTarget: phone,
      })
      .commit();

    console.log("✅ WhatsApp ucapan terima kasih berhasil dikirim:", {
      orderId: fresh.orderId,
      phone,
      messageId: result.id || null,
    });

    return {
      sent: true,
      reason: "sent",
      phone,
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Gagal mengirim WhatsApp.";

    console.error(
      "❌ Gagal mengirim WhatsApp Fonnte:",
      {
        orderId: fresh.orderId,
        phone,
        error: errorMessage,
      }
    );

    // Tandai gagal. Callback berikutnya dapat mencoba ulang.
    try {
      await sanityClient
        .patch(fresh._id)
        .set({
          thankYouWhatsappStatus: "failed",
          thankYouWhatsappSendingAt: "",
          thankYouWhatsappError: errorMessage.slice(0, 500),
        })
        .commit();
    } catch (patchError) {
      console.error(
        "❌ Gagal menyimpan status WhatsApp failed:",
        patchError
      );
    }

    throw new Error(
      `Pembayaran sukses, tetapi pengiriman WhatsApp Fonnte gagal: ${errorMessage}`
    );
  }
}

// ============================================================================
// POST WEBHOOK
// ============================================================================

export async function POST(request: Request) {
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
        { status: 500 }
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
        { status: 500 }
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
        { status: 401 }
      );
    }

    // ========================================================================
    // 3. READ RAW BODY
    // ========================================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return NextResponse.json(
        {
          success: false,
          message: "Empty webhook payload.",
        },
        { status: 400 }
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
        { status: 401 }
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
        { status: 400 }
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

    const webhookAmount = Number(payload.amount ?? 0);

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
        { status: 400 }
      );
    }

    if (webhookStatus !== "paid") {
      console.log("ℹ️ Webhook non-paid diabaikan:", {
        transactionId,
        status: webhookStatus,
      });

      return NextResponse.json(
        {
          success: true,
          ignored: true,
          message: "Webhook bukan status paid.",
          transactionId,
          status: webhookStatus,
        },
        { status: 200 }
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
        { status: 400 }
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

      return NextResponse.json(
        {
          success: false,
          message: "Transaction not found.",
          transactionId,
        },
        { status: 404 }
      );
    }

    // ========================================================================
    // 8. VERIFY PAYMENT AMOUNT
    // ========================================================================

    const expectedPaymentAmount = safeNumber(
      transaction.paymentAmount ?? transaction.amount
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
        { status: 409 }
      );
    }

    // ========================================================================
    // 9. GET ORIGINAL DONATION AMOUNT
    // ========================================================================

    const donationAmount = safeNumber(transaction.amount);

    if (donationAmount <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Donation amount invalid.",
          transactionId,
        },
        { status: 409 }
      );
    }

    const verifiedPaidAt =
      paidAt || transaction.paidAt || new Date().toISOString();

    // ========================================================================
    // 10. ENSURE PAYMENT SUCCESS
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

      transaction = await getDonationById(transaction._id);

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
    // ========================================================================

    transaction = await getDonationById(transaction._id);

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

    await syncSupabaseSuccess(transaction.orderId);

    // ========================================================================
    // 15. SEND WHATSAPP THANK YOU
    // ========================================================================

    // Ambil transaksi terbaru sebelum memproses WhatsApp.
    transaction = await getDonationById(transaction._id);

    if (!transaction) {
      throw new Error(
        "Transaksi tidak ditemukan sebelum pengiriman WhatsApp."
      );
    }

    const whatsappResult = await sendThankYouWhatsapp({
      transaction,
      donationAmount,
      paidAt: verifiedPaidAt,
    });

    // ========================================================================
    // 16. SUCCESS RESPONSE
    // ========================================================================

    console.log("✅ Webhook Casaku selesai:", {
      transactionId,
      orderId: transaction.orderId,
      donationAmount,
      paymentAmount: webhookAmount,
      program: programResult,
      fundraiser: fundraiserResult,
      whatsapp: whatsappResult,
    });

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
        whatsapp: whatsappResult,
      },
      { status: 200 }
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
        // Non-2xx agar Casaku dapat melakukan retry.
        status: 500,
      }
    );
  }
}
