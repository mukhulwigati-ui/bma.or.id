
import { NextResponse } from "next/server";
import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import {
  paymentSanityClient,
  getDonationByTransactionId,
  getDonationById,
  ensureDonationCredits,
  type DonationTransaction,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================================
// CONFIGURATION
// ============================================================================

const WEBHOOK_SECRET =
  process.env.CASAKU_WEBHOOK_SECRET?.trim() || "";

const FONNTE_TOKEN =
  process.env.FONNTE_API_TOKEN?.trim() || "";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://www.bma.or.id"
).replace(/\/$/, "");

const FONNTE_API_URL =
  "https://api.fonnte.com/send";

const FONNTE_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

// ============================================================================
// TYPES
// ============================================================================

interface WebhookPayload {
  transactionId?: string;
  amount?: number | string;
  packageName?: string;
  appName?: string;
  status?: string;
  paidAt?: string;
}

interface WebhookTransaction
  extends DonationTransaction {
  bankName?: string;
  slug?: string;
  programName?: string;
  fonnteNotificationStatus?: string;
  fonnteNotificationAttemptedAt?: string;
}

interface ProgramTitleResult {
  title?: string;
}

// ============================================================================
// RESPONSE
// ============================================================================

function response(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control":
        "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

// ============================================================================
// HELPERS
// ============================================================================

function str(
  value: unknown,
  fallback = ""
): string {
  const result = String(value ?? "").trim();

  return result || fallback;
}

function safeAmount(value: unknown): number {
  const result = Number(value);

  if (
    !Number.isFinite(result) ||
    result < 0
  ) {
    return 0;
  }

  return Math.floor(result);
}

function normalizePhone(value: unknown): string {
  let phone = String(value ?? "").replace(/\D/g, "");

  if (phone.startsWith("0")) {
    phone = `62${phone.slice(1)}`;
  } else if (phone.startsWith("8")) {
    phone = `62${phone}`;
  }

  return phone;
}

function jakartaDate(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function jakartaTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function isPaid(status: unknown): boolean {
  return [
    "success",
    "paid",
    "completed",
  ].includes(
    str(status).toLowerCase()
  );
}

function getPaymentLabel(
  transaction: WebhookTransaction
): string {
  const method = str(
    transaction.bankName ||
      transaction.paymentMethod ||
      transaction.gatewayPaymentMethod,
    "QRIS"
  );

  const normalized = method.toLowerCase();

  if (normalized === "qris") {
    return "QRIS";
  }

  if (
    normalized === "ewallet" ||
    normalized === "e-wallet"
  ) {
    return "E-Wallet";
  }

  return method.toUpperCase();
}

function parsePaidAt(value: unknown): Date {
  const raw = str(value);

  if (raw) {
    const parsed = new Date(raw);

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return new Date();
}

// ============================================================================
// CASAKU SIGNATURE
// ============================================================================

function verifySignature(
  rawBody: string,
  signature: string
): boolean {
  if (!WEBHOOK_SECRET || !signature) {
    return false;
  }

  try {
    // Mendukung format:
    // abcdef...
    // sha256=abcdef...
    const normalized = signature
      .trim()
      .replace(/^sha256=/i, "");

    if (!/^[a-fA-F0-9]{64}$/.test(normalized)) {
      return false;
    }

    const expected = createHmac(
      "sha256",
      WEBHOOK_SECRET
    )
      .update(rawBody, "utf8")
      .digest();

    const received = Buffer.from(
      normalized,
      "hex"
    );

    if (
      received.length !== expected.length
    ) {
      return false;
    }

    return timingSafeEqual(
      received,
      expected
    );
  } catch (error) {
    console.error(
      "[CASAKU WEBHOOK] Signature error:",
      error
    );

    return false;
  }
}

// ============================================================================
// FIND DONATION
// ============================================================================

async function findDonation(
  casakuTransactionId: string
): Promise<WebhookTransaction | null> {
  const transaction =
    await getDonationByTransactionId(
      casakuTransactionId
    );

  return transaction as WebhookTransaction | null;
}

// ============================================================================
// GET PROGRAM TITLE
// ============================================================================

async function getProgramTitle(
  transaction: WebhookTransaction
): Promise<string> {
  const fallback = str(
    transaction.programName,
    "Program Donasi BMA"
  );

  const slug = str(
    transaction.programSlug ||
      transaction.campaignSlug ||
      transaction.slug
  ).toLowerCase();

  if (!slug) {
    return fallback;
  }

  try {
    const result =
      await paymentSanityClient.fetch<ProgramTitleResult | null>(
        `*[
          _type in ["program", "campaign"] &&
          (
            slug.current == $slug ||
            _id == $slug
          )
        ][0]{
          title
        }`,
        { slug }
      );

    return str(result?.title, fallback);
  } catch (error) {
    console.error(
      "[CASAKU WEBHOOK] Program title error:",
      error
    );

    return fallback;
  }
}

// ============================================================================
// SEND FONNTE
// ============================================================================

async function sendFonnte(
  transaction: WebhookTransaction,
  paidAt: Date
): Promise<boolean> {
  if (!FONNTE_TOKEN) {
    console.warn(
      "[FONNTE] FONNTE_API_TOKEN belum dikonfigurasi."
    );

    return false;
  }

  const phone = normalizePhone(
    transaction.donorPhone
  );

  if (!phone || phone.length < 10) {
    console.warn(
      "[FONNTE] Nomor WhatsApp donatur tidak valid."
    );

    return false;
  }

  const donorName = str(
    transaction.donorName,
    "Hamba Allah"
  );

  const orderId = str(
    transaction.orderId,
    transaction._id
  );

  const donationAmount = safeAmount(
    transaction.amount
  );

  const programTitle =
    await getProgramTitle(transaction);

  const message =
    `*DONASI BERHASIL DITERIMA* 🎉\n\n` +
    `Alhamdulillah, jazakumullahu khairan *${donorName}*.\n\n` +
    `Donasi Anda telah berhasil kami verifikasi dan tercatat di sistem Baitul Maal Al Muttaqin.\n\n` +
    `📝 *No. Invoice:* ${orderId}\n` +
    `📌 *Program:* ${programTitle}\n` +
    `💰 *Nominal Donasi:* Rp ${donationAmount.toLocaleString("id-ID")}\n` +
    `💳 *Metode:* ${getPaymentLabel(transaction)}\n` +
    `⏰ *Tanggal:* ${jakartaDate(paidAt)} - ${jakartaTime(paidAt)} WIB\n\n` +
    `Jazakumullahu khairan atas kepercayaan dan kebaikan Anda. Semoga Allah menerima amal ini dan menjadikannya amal jariyah yang penuh keberkahan. Aamiin.\n\n` +
    `*Baitul Maal Al Muttaqin*\n${SITE_URL}`;

  try {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 10000);

    let res: Response;

    try {
      res = await fetch(FONNTE_API_URL, {
        method: "POST",

        headers: {
          Authorization: FONNTE_TOKEN,
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          target: phone,
          message,
          countryCode: "62",
        }),

        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const result = await res
      .json()
      .catch(() => null);

    if (
      !res.ok ||
      result?.status === false
    ) {
      console.error(
        "[FONNTE] Pengiriman gagal:",
        {
          httpStatus: res.status,
          result,
        }
      );

      return false;
    }

    return true;
  } catch (error) {
    console.error(
      "[FONNTE] Pengiriman error:",
      error
    );

    return false;
  }
}

// ============================================================================
// PROCESS WHATSAPP NOTIFICATION
//
// Menggunakan status:
// pending -> sending -> sent / failed
//
// Status sending yang lebih lama dari 5 menit dapat dicoba kembali.
// ============================================================================

async function processNotification(
  transactionId: string,
  paidAt: Date
): Promise<boolean> {
  try {
    let transaction =
      await getDonationById(
        transactionId
      ) as WebhookTransaction | null;

    if (!transaction) {
      console.warn(
        "[FONNTE] Transaksi tidak ditemukan:",
        transactionId
      );

      return false;
    }

    if (!isPaid(transaction.status)) {
      return false;
    }

    const currentStatus = str(
      transaction.fonnteNotificationStatus,
      "pending"
    ).toLowerCase();

    if (
      currentStatus === "sent" ||
      currentStatus === "skipped"
    ) {
      return true;
    }

    if (!str(transaction.donorPhone)) {
      await paymentSanityClient
        .patch(transaction._id)
        .set({
          fonnteNotificationStatus: "skipped",
          fonnteNotificationError:
            "Nomor WhatsApp donatur kosong.",
          fonnteNotificationUpdatedAt:
            new Date().toISOString(),
        })
        .commit();

      return true;
    }

    // ------------------------------------------------------------------------
    // Hindari pengiriman ganda.
    // Jika status sending masih baru, proses lain mungkin sedang mengirim.
    // Jika sudah lebih dari 5 menit, izinkan percobaan ulang.
    // ------------------------------------------------------------------------

    if (
      currentStatus === "sending" &&
      transaction.fonnteNotificationAttemptedAt
    ) {
      const attemptedAt = new Date(
        transaction.fonnteNotificationAttemptedAt
      ).getTime();

      const age = Date.now() - attemptedAt;

      if (
        Number.isFinite(age) &&
        age >= 0 &&
        age < FONNTE_LOCK_TIMEOUT_MS
      ) {
        return false;
      }
    }

    const claimedAt = new Date().toISOString();

    // Klaim pengiriman berdasarkan revision terbaru.
    await paymentSanityClient
      .patch(transaction._id)
      .ifRevisionId(transaction._rev!)
      .set({
        fonnteNotificationStatus: "sending",
        fonnteNotificationAttemptedAt: claimedAt,
        fonnteNotificationError: "",
      })
      .commit();

    const sent = await sendFonnte(
      transaction,
      paidAt
    );

    const latest = await getDonationById(
      transaction._id
    );

    if (!latest) {
      return false;
    }

    await paymentSanityClient
      .patch(latest._id)
      .ifRevisionId(latest._rev!)
      .set({
        fonnteNotificationStatus: sent
          ? "sent"
          : "failed",

        fonnteNotificationSentAt: sent
          ? new Date().toISOString()
          : null,

        fonnteNotificationError: sent
          ? ""
          : "Pengiriman WhatsApp gagal. Perlu percobaan ulang.",

        fonnteNotificationUpdatedAt:
          new Date().toISOString(),
      })
      .commit();

    return sent;
  } catch (error) {
    console.error(
      "[FONNTE] Notification processing error:",
      error
    );

    return false;
  }
}

// ============================================================================
// SETTLE PAYMENT
//
// Status transaksi dan payment verification disimpan terlebih dahulu.
// Kredit program/fundraiser menggunakan ensureDonationCredits().
//
// Fungsi kredit yang sama juga digunakan oleh Cron reconcile.
// ============================================================================

async function settlePayment(
  transaction: WebhookTransaction,
  casakuTransactionId: string,
  paidAmount: number,
  paidAt: Date,
  packageName: string,
  appName: string
) {
  const donationAmount = safeAmount(
    transaction.amount
  );

  const expectedAmount = safeAmount(
    transaction.totalAmount ??
      transaction.paymentAmount ??
      transaction.amount
  );

  if (donationAmount <= 0) {
    throw new Error(
      "Nominal donasi pada transaksi tidak valid."
    );
  }

  if (expectedAmount <= 0) {
    throw new Error(
      "Nominal pembayaran pada transaksi tidak valid."
    );
  }

  if (paidAmount !== expectedAmount) {
    throw new Error(
      `Nominal pembayaran tidak cocok. Tersimpan ${expectedAmount}, diterima ${paidAmount}.`
    );
  }

  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan sebelum settlement."
    );
  }

  // Jika sudah sukses, jangan menulis status lagi.
  // Cukup lanjutkan pemeriksaan kredit.
  if (!isPaid(latest.status)) {
    const patch: Record<string, unknown> = {
      status: "success",
      paymentProvider: "casaku",
      paymentVerified: true,
      paidAt: paidAt.toISOString(),
      paidAmount,
      updatedAt: new Date().toISOString(),
      webhookProcessedAt: new Date().toISOString(),
    };

    // Simpan ID Casaku utama untuk data lama.
    if (!latest.casakuTransactionId) {
      patch.casakuTransactionId =
        casakuTransactionId;
    }

    if (packageName) {
      patch.paymentPackageName = packageName;
    }

    if (appName) {
      patch.paymentAppName = appName;
    }

    await paymentSanityClient
      .patch(latest._id)
      .ifRevisionId(latest._rev!)
      .set(patch)
      .commit();
  }

  // Ambil dokumen terbaru setelah status success.
  const paidTransaction =
    await getDonationById(
      transaction._id
    );

  if (!paidTransaction) {
    throw new Error(
      "Transaksi tidak ditemukan setelah status pembayaran diperbarui."
    );
  }

  if (!isPaid(paidTransaction.status)) {
    throw new Error(
      "Status pembayaran belum berhasil tersimpan."
    );
  }

  // Kredit program dan fundraiser menggunakan fungsi settlement bersama.
  const credits = await ensureDonationCredits(
    paidTransaction
  );

  return {
    transaction: paidTransaction,
    credits,
  };
}

// ============================================================================
// CASAKU WEBHOOK POST
// ============================================================================

export async function POST(request: Request) {
  try {
    // ========================================================================
    // 1. VALIDATE CONFIGURATION
    // ========================================================================

    if (!WEBHOOK_SECRET) {
      console.error(
        "[CASAKU WEBHOOK] CASAKU_WEBHOOK_SECRET belum dikonfigurasi."
      );

      return response(
        {
          success: false,
          error: "Webhook configuration error.",
        },
        500
      );
    }

    // ========================================================================
    // 2. READ RAW BODY
    // ========================================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return response(
        {
          success: false,
          error: "Empty webhook payload.",
        },
        400
      );
    }

    // ========================================================================
    // 3. VERIFY SIGNATURE
    // ========================================================================

    const signature =
      request.headers.get(
        "x-casaku-signature"
      ) || "";

    if (
      !verifySignature(
        rawBody,
        signature
      )
    ) {
      console.warn(
        "[CASAKU WEBHOOK] Signature tidak valid."
      );

      return response(
        {
          success: false,
          error: "Invalid signature.",
        },
        401
      );
    }

    // ========================================================================
    // 4. PARSE JSON
    // ========================================================================

    let body: WebhookPayload;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return response(
        {
          success: false,
          error: "Invalid JSON payload.",
        },
        400
      );
    }

    const casakuId = str(
      body.transactionId
    );

    const webhookStatus = str(
      body.status
    ).toLowerCase();

    const webhookAmount = safeAmount(
      body.amount
    );

    if (!casakuId) {
      return response(
        {
          success: false,
          error: "Casaku transaction ID is missing.",
        },
        400
      );
    }

    // ========================================================================
    // 5. HANDLE STATUS
    // ========================================================================

    if (
      ![
        "paid",
        "success",
        "completed",
      ].includes(webhookStatus)
    ) {
      console.info(
        "[CASAKU WEBHOOK] Status diabaikan:",
        {
          casakuId,
          webhookStatus,
        }
      );

      // Status selain paid tidak perlu diproses sebagai pembayaran sukses.
      return response({
        success: true,
        ignored: true,
        transactionId: casakuId,
        status: webhookStatus || "unknown",
      });
    }

    if (webhookAmount <= 0) {
      return response(
        {
          success: false,
          error: "Invalid payment amount.",
        },
        422
      );
    }

    // ========================================================================
    // 6. FIND TRANSACTION
    //
    // Mendukung:
    // - casakuTransactionId (field utama)
    // - transactionId (kompatibilitas data lama)
    // ========================================================================

    const transaction = await findDonation(
      casakuId
    );

    if (!transaction) {
      console.error(
        "[CASAKU WEBHOOK] Transaksi tidak ditemukan:",
        casakuId
      );

      // 404 agar Casaku dapat mencoba mengirim ulang webhook.
      return response(
        {
          success: false,
          error: "Transaction not found in BMA.",
          transactionId: casakuId,
        },
        404
      );
    }

    // ========================================================================
    // 7. VALIDATE PAYMENT AMOUNT
    // ========================================================================

    const donationAmount = safeAmount(
      transaction.amount
    );

    const expectedAmount = safeAmount(
      transaction.totalAmount ??
        transaction.paymentAmount ??
        transaction.amount
    );

    if (
      donationAmount <= 0 ||
      expectedAmount <= 0 ||
      webhookAmount !== expectedAmount
    ) {
      console.error(
        "[CASAKU WEBHOOK] Nominal pembayaran tidak cocok:",
        {
          orderId: transaction.orderId,
          casakuId,
          donationAmount,
          expectedAmount,
          webhookAmount,
        }
      );

      return response(
        {
          success: false,
          error: "Payment amount mismatch.",
        },
        422
      );
    }

    // ========================================================================
    // 8. SETTLEMENT
    // ========================================================================

    const paidAt = parsePaidAt(
      body.paidAt
    );

    const settlement = await settlePayment(
      transaction,
      casakuId,
      webhookAmount,
      paidAt,
      str(body.packageName),
      str(body.appName)
    );

    // ========================================================================
    // 9. WHATSAPP NOTIFICATION
    //
    // Kegagalan Fonnte tidak membatalkan pembayaran.
    // ========================================================================

    const notificationSent =
      await processNotification(
        transaction._id,
        paidAt
      );

    // ========================================================================
    // 10. LOG RESULT
    // ========================================================================

    console.info(
      "[CASAKU WEBHOOK] Settlement berhasil:",
      {
        orderId: transaction.orderId,
        casakuId,
        donationAmount,
        webhookAmount,
        programCredited:
          settlement.credits.program.credited,
        programReason:
          settlement.credits.program.reason,
        fundraiserCredited:
          settlement.credits.fundraiser.credited,
        fundraiserReason:
          settlement.credits.fundraiser.reason,
        notificationSent,
      }
    );

    // ========================================================================
    // 11. SUCCESS RESPONSE
    // ========================================================================

    return response({
      success: true,
      message: "Payment successfully settled.",

      orderId: transaction.orderId,
      transactionId: casakuId,

      amount: donationAmount,
      totalAmount: webhookAmount,

      status: "success",

      credits: {
        program: settlement.credits.program,
        fundraiser: settlement.credits.fundraiser,
      },

      notification: notificationSent
        ? "sent"
        : "pending",
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown webhook error.";

    console.error(
      "[CASAKU WEBHOOK] Critical error:",
      message,
      error
    );

    // HTTP 500 membuat provider berkesempatan mengirim ulang webhook.
    return response(
      {
        success: false,
        error: "Webhook processing failed.",
        message,
      },
      500
    );
  }
}
