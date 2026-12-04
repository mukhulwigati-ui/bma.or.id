
import { NextResponse } from "next/server";
import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import {
  paymentSanityClient,
  settleCasakuWebhook,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// RUNTIME CONFIGURATION
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const FONNTE_TOKEN =
  process.env.FONNTE_TOKEN?.trim() ||
  process.env.FONNTE_API_TOKEN?.trim() ||
  "";

const FONNTE_SEND_URL =
  "https://api.fonnte.com/send";

const WHATSAPP_LOCK_TIMEOUT_MS =
  5 * 60 * 1000;

const FONNTE_TIMEOUT_MS = 15_000;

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

interface WhatsappTransaction {
  _id: string;
  _rev?: string;

  orderId?: string;

  donorName?: string;
  donorPhone?: string;

  amount?: number;
  programTitle?: string;
  paidAt?: string;

  thankYouWhatsappStatus?: string;
  thankYouWhatsappSentAt?: string;
  thankYouWhatsappSendingAt?: string;
}

interface FonnteResponse {
  status?: boolean;
  detail?: string;
  reason?: string;
  id?: string;
}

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

function safeAmount(value: unknown): number {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(amount)
  ) {
    return 0;
  }

  return amount;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

// ============================================================================
// SIGNATURE HELPERS
// ============================================================================

function normalizeSignature(
  value: string
): string {
  return value
    .trim()
    .replace(/^(hmac-sha256|sha256)=/i, "")
    .trim();
}

function isValidHexSignature(
  value: string
): boolean {
  return /^[a-f0-9]{64}$/i.test(value);
}

// ============================================================================
// VERIFY CASAKU HMAC SHA256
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

  const expected = createHmac(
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
    expected,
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
// FORMATTERS
// ============================================================================

function formatDonationDate(
  value: string
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatRupiah(
  amount: number
): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function toFonntePhone(
  value: unknown
): string {
  let phone = cleanText(
    value,
    30
  ).replace(/\D/g, "");

  if (!phone) {
    return "";
  }

  if (phone.startsWith("0")) {
    phone = `62${phone.slice(1)}`;
  } else if (phone.startsWith("8")) {
    phone = `62${phone}`;
  } else if (!phone.startsWith("62")) {
    return "";
  }

  return phone;
}

// ============================================================================
// GET TRANSACTION FOR WHATSAPP
// ============================================================================

async function getWhatsappTransaction(
  id: string
): Promise<WhatsappTransaction | null> {
  return paymentSanityClient.fetch<WhatsappTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      _id,
      _rev,

      orderId,

      donorName,
      donorPhone,

      amount,
      paidAt,

      "programTitle": programName->title,

      thankYouWhatsappStatus,
      thankYouWhatsappSentAt,
      thankYouWhatsappSendingAt
    }`,
    {
      id,
    }
  );
}

// ============================================================================
// BUILD WHATSAPP THANK YOU MESSAGE
// ============================================================================

function buildThankYouMessage(
  transaction: WhatsappTransaction,
  amount: number,
  paidAt: string
): string {
  const donorName =
    cleanText(
      transaction.donorName,
      100
    ) || "Hamba Allah";

  const programTitle = cleanText(
    transaction.programTitle,
    150
  );

  const lines = [
    "Assalamu'alaikum warahmatullahi wabarakatuh.",
    "",
    `Yth. Bapak/Ibu ${donorName},`,
    "",
    "Alhamdulillah, donasi Anda telah kami terima dengan baik.",
    "",
    "Terima kasih atas kepercayaan dan kepedulian Anda untuk mendukung program kebaikan BMA.",
    "",
    "*Rincian donasi:*",
    `Nominal: ${formatRupiah(amount)}`,
  ];

  if (programTitle) {
    lines.push(
      `Program: ${programTitle}`
    );
  }

  lines.push(
    `Tanggal: ${formatDonationDate(paidAt)}`
  );

  if (transaction.orderId) {
    lines.push(
      `ID transaksi: ${transaction.orderId}`
    );
  }

  lines.push(
    "",
    "Semoga Allah SWT menerima amal kebaikan Anda, melipatgandakan pahala, serta memberikan keberkahan pada harta dan keluarga.",
    "",
    "Jazakumullahu khairan.",
    "",
    "Hormat kami,",
    "*BMA*"
  );

  return lines.join("\n");
}

// ============================================================================
// SAVE WHATSAPP FAILURE
// ============================================================================

async function saveWhatsappFailure(
  transactionId: string,
  errorMessage: string
): Promise<void> {
  try {
    await paymentSanityClient
      .patch(transactionId)
      .set({
        thankYouWhatsappStatus: "failed",
        thankYouWhatsappSendingAt: "",
        thankYouWhatsappError:
          cleanText(errorMessage, 500),
      })
      .commit();
  } catch (error) {
    console.error(
      "[CASAKU WEBHOOK] Gagal menyimpan status WhatsApp:",
      getErrorMessage(error)
    );
  }
}

// ============================================================================
// SEND THANK YOU WHATSAPP
// ============================================================================

async function sendThankYouWhatsapp(
  transactionId: string,
  donationAmount: number,
  paidAt: string
): Promise<{
  sent: boolean;
  reason: string;
  phone?: string;
}> {
  // WhatsApp bersifat tambahan.
  // Jika token tidak tersedia, pembayaran tetap berhasil.

  if (!FONNTE_TOKEN) {
    return {
      sent: false,
      reason: "fonnte_token_missing",
    };
  }

  let transaction =
    await getWhatsappTransaction(transactionId);

  if (!transaction) {
    return {
      sent: false,
      reason: "transaction_not_found",
    };
  }

  // Pastikan pesan hanya dikirim untuk pembayaran sukses.
  // Status pembayaran sudah diperbarui oleh settlement.
  const phone = toFonntePhone(
    transaction.donorPhone
  );

  if (!phone) {
    return {
      sent: false,
      reason: "donor_phone_empty",
    };
  }

  // Jangan kirim ulang jika sudah pernah terkirim.
  if (transaction.thankYouWhatsappSentAt) {
    return {
      sent: false,
      reason: "already_sent",
      phone,
    };
  }

  // Periksa lock pengiriman sebelumnya.
  const sendingAt = transaction.thankYouWhatsappSendingAt
    ? new Date(
        transaction.thankYouWhatsappSendingAt
      ).getTime()
    : 0;

  const lockActive =
    transaction.thankYouWhatsappStatus === "sending" &&
    sendingAt > 0 &&
    Date.now() - sendingAt <
      WHATSAPP_LOCK_TIMEOUT_MS;

  if (lockActive) {
    return {
      sent: false,
      reason: "sending_in_progress",
      phone,
    };
  }

  if (!transaction._rev) {
    return {
      sent: false,
      reason: "revision_missing",
      phone,
    };
  }

  // ========================================================================
  // CLAIM WHATSAPP LOCK
  // ========================================================================

  const sendingTimestamp =
    new Date().toISOString();

  try {
    await paymentSanityClient
      .patch(transaction._id)
      .ifRevisionId(transaction._rev)
      .set({
        thankYouWhatsappStatus: "sending",
        thankYouWhatsappSendingAt:
          sendingTimestamp,
        thankYouWhatsappError: "",
      })
      .commit();
  } catch (error) {
    transaction = (
      await getWhatsappTransaction(
        transaction._id
      )
    ) as WhatsappTransaction;

    if (transaction?.thankYouWhatsappSentAt) {
      return {
        sent: false,
        reason: "already_sent",
        phone,
      };
    }

    return {
      sent: false,
      reason: "whatsapp_lock_conflict",
      phone,
    };
  }

  // ========================================================================
  // BUILD MESSAGE
  // ========================================================================

  const message = buildThankYouMessage(
    transaction,
    donationAmount,
    paidAt
  );

  // ========================================================================
  // SEND TO FONNTE
  // ========================================================================

  try {
    const formData = new URLSearchParams();

    formData.set("target", phone);
    formData.set("message", message);

    const response = await fetch(
      FONNTE_SEND_URL,
      {
        method: "POST",

        headers: {
          Authorization: FONNTE_TOKEN,
          "Content-Type":
            "application/x-www-form-urlencoded",
        },

        body: formData.toString(),

        cache: "no-store",

        signal: AbortSignal.timeout(
          FONNTE_TIMEOUT_MS
        ),
      }
    );

    const responseText =
      await response.text();

    let result: FonnteResponse;

    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Respons Fonnte bukan JSON valid: ${responseText.slice(0, 300)}`
      );
    }

    if (
      !response.ok ||
      result.status !== true
    ) {
      throw new Error(
        cleanText(
          result.detail ||
            result.reason ||
            responseText ||
            `HTTP ${response.status}`,
          500
        )
      );
    }

    // ======================================================================
    // SAVE WHATSAPP SUCCESS
    // ======================================================================

    await paymentSanityClient
      .patch(transaction._id)
      .set({
        thankYouWhatsappStatus: "sent",
        thankYouWhatsappSentAt:
          new Date().toISOString(),
        thankYouWhatsappSendingAt: "",
        thankYouWhatsappError: "",
        thankYouWhatsappMessageId:
          cleanText(result.id, 150),
        thankYouWhatsappTarget: phone,
      })
      .commit();

    return {
      sent: true,
      reason: "sent",
      phone,
    };
  } catch (error) {
    const errorMessage =
      getErrorMessage(error);

    console.error(
      "[CASAKU WEBHOOK] WhatsApp gagal:",
      {
        orderId: transaction.orderId,
        error: errorMessage,
      }
    );

    await saveWhatsappFailure(
      transaction._id,
      errorMessage
    );

    // Jangan throw error.
    // Kegagalan WhatsApp tidak boleh membatalkan
    // pembayaran yang sudah sukses.
    return {
      sent: false,
      reason: "fonnte_send_failed",
      phone,
    };
  }
}

// ============================================================================
// VALIDATE WEBHOOK PAYLOAD
// ============================================================================

function isWebhookPayload(
  value: unknown
): value is CasakuWebhookPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// ============================================================================
// POST CASAKU WEBHOOK
// ============================================================================

export async function POST(
  request: Request
) {
  try {
    // ======================================================================
    // 1. CHECK WEBHOOK SECRET
    // ======================================================================

    const webhookSecret =
      process.env.CASAKU_WEBHOOK_SECRET?.trim();

    if (!webhookSecret) {
      console.error(
        "[CASAKU WEBHOOK] CASAKU_WEBHOOK_SECRET belum dikonfigurasi."
      );

      return jsonResponse(
        {
          success: false,
          code: "WEBHOOK_SECRET_MISSING",
          message:
            "CASAKU_WEBHOOK_SECRET belum dikonfigurasi.",
        },
        500
      );
    }

    // ======================================================================
    // 2. READ RAW BODY
    // ======================================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return jsonResponse(
        {
          success: false,
          code: "EMPTY_PAYLOAD",
          message: "Payload webhook kosong.",
        },
        400
      );
    }

    // ======================================================================
    // 3. VERIFY SIGNATURE
    // ======================================================================

    const signature =
      request.headers.get(
        "x-casaku-signature"
      ) || "";

    const signatureValid = verifySignature({
      rawBody,
      receivedSignature: signature,
      secret: webhookSecret,
    });

    if (!signatureValid) {
      console.warn(
        "[CASAKU WEBHOOK] Signature tidak valid."
      );

      return jsonResponse(
        {
          success: false,
          code: "INVALID_SIGNATURE",
          message:
            "Signature webhook tidak valid.",
        },
        401
      );
    }

    // ======================================================================
    // 4. PARSE JSON
    // ======================================================================

    let parsedPayload: unknown;

    try {
      parsedPayload = JSON.parse(rawBody);
    } catch {
      return jsonResponse(
        {
          success: false,
          code: "INVALID_JSON",
          message: "JSON webhook tidak valid.",
        },
        400
      );
    }

    if (!isWebhookPayload(parsedPayload)) {
      return jsonResponse(
        {
          success: false,
          code: "INVALID_PAYLOAD",
          message:
            "Format payload webhook tidak valid.",
        },
        400
      );
    }

    const payload = parsedPayload;

    // ======================================================================
    // 5. NORMALIZE PAYLOAD
    // ======================================================================

    const transactionId = cleanText(
      payload.transactionId,
      250
    );

    const webhookStatus = cleanText(
      payload.status,
      50
    ).toLowerCase();

    const webhookAmount = safeAmount(
      payload.amount
    );

    const paidAt = cleanText(
      payload.paidAt,
      100
    );

    const packageName = cleanText(
      payload.packageName,
      150
    );

    const appName = cleanText(
      payload.appName,
      150
    );

    if (!transactionId) {
      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_ID_MISSING",
          message:
            "transactionId tidak ditemukan.",
        },
        400
      );
    }

    // ======================================================================
    // 6. IGNORE NON-PAID EVENT
    // ======================================================================

    if (webhookStatus !== "paid") {
      console.log(
        "[CASAKU WEBHOOK] Event non-paid diabaikan:",
        {
          transactionId,
          status: webhookStatus,
        }
      );

      return jsonResponse({
        success: true,
        ignored: true,
        transactionId,
        status: webhookStatus,
        message:
          "Webhook bukan status paid.",
      });
    }

    // ======================================================================
    // 7. VALIDATE PAYMENT AMOUNT
    // ======================================================================

    if (webhookAmount <= 0) {
      return jsonResponse(
        {
          success: false,
          code: "INVALID_AMOUNT",
          message:
            "Nominal pembayaran webhook tidak valid.",
        },
        400
      );
    }

    // ======================================================================
    // 8. SETTLE PAYMENT
    // ======================================================================
    //
    // Settlement dilakukan oleh shared module:
    //
    // - Cari transaksi di Sanity.
    // - Cocokkan transactionId.
    // - Cocokkan nominal pembayaran.
    // - Update status menjadi success.
    // - Sinkronkan status Supabase.
    // - Kredit program.
    // - Kredit fundraiser.
    //
    // Tidak ada proses kredit kedua di file webhook ini.
    // ======================================================================

    const settlement = await settleCasakuWebhook({
      transactionId,
      amount: webhookAmount,
      paidAt: paidAt || null,
      packageName,
      appName,
    });

    const transaction =
      settlement.transaction;

    if (!transaction) {
      throw new Error(
        "Transaksi tidak ditemukan setelah settlement."
      );
    }

    const donationAmount = Number(
      transaction.amount || 0
    );

    const finalPaidAt =
      transaction.paidAt ||
      paidAt ||
      new Date().toISOString();

    // ======================================================================
    // 9. SEND WHATSAPP
    // ======================================================================
    //
    // WhatsApp adalah notifikasi tambahan.
    // Jika Fonnte gagal, pembayaran tetap success.
    // ======================================================================

    let whatsapp: {
      sent: boolean;
      reason: string;
      phone?: string;
    };

    try {
      whatsapp = await sendThankYouWhatsapp(
        transaction._id,
        donationAmount,
        finalPaidAt
      );
    } catch (error) {
      console.error(
        "[CASAKU WEBHOOK] Kesalahan WhatsApp:",
        getErrorMessage(error)
      );

      whatsapp = {
        sent: false,
        reason: "whatsapp_internal_error",
      };
    }

    // ======================================================================
    // 10. LOG SUCCESS
    // ======================================================================

    console.log(
      "[CASAKU WEBHOOK] Pembayaran berhasil diproses:",
      {
        transactionId,
        orderId: transaction.orderId,
        donationAmount,
        paymentAmount: webhookAmount,
        credits: settlement.credits,
        whatsapp,
      }
    );

    // ======================================================================
    // 11. RETURN SUCCESS
    // ======================================================================

    return jsonResponse({
      success: true,
      message:
        "Webhook pembayaran berhasil diproses.",

      transactionId,

      orderId:
        transaction.orderId || null,

      status: "success",

      donationAmount,

      paymentAmount: webhookAmount,

      credits: settlement.credits,

      whatsapp,
    });
  } catch (error) {
    const message =
      getErrorMessage(error);

    console.error(
      "[CASAKU WEBHOOK] Processing error:",
      message
    );

    return jsonResponse(
      {
        success: false,
        code: "WEBHOOK_PROCESSING_FAILED",
        message,
      },
      500
    );
  }
}
