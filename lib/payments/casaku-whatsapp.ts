import { paymentSanityClient } from "./casaku-settlement";

// ============================================================================
// NOTIFIKASI WHATSAPP TERIMA KASIH (FONNTE)
//
// Dipindahkan dari route webhook agar bisa dipanggil dari SEMUA jalur
// pembayaran sukses: webhook, polling halaman bayar, dan cron.
// Idempoten: thankYouWhatsappSentAt + lock "sending" mencegah kirim ganda.
// ============================================================================

const FONNTE_TOKEN =
  process.env.FONNTE_TOKEN?.trim() ||
  process.env.FONNTE_API_TOKEN?.trim() ||
  "";

const FONNTE_SEND_URL =
  "https://api.fonnte.com/send";

const WHATSAPP_LOCK_TIMEOUT_MS =
  5 * 60 * 1000;

const FONNTE_TIMEOUT_MS = 15_000;

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://www.bma.or.id"
).replace(/\/+$/, "");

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


function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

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
  const rawName = cleanText(
    transaction.donorName,
    100
  );

  // "Hamba Allah" adalah nama anonim, bukan nama panggilan,
  // jadi disapa sebagai "Donatur" agar terdengar wajar.
  const isAnonymous =
    !rawName ||
    rawName.toLowerCase() === "hamba allah";

  const greetingName = isAnonymous
    ? "Donatur"
    : rawName;

  const programTitle = cleanText(
    transaction.programTitle,
    150
  );

  const lines = [
    "Assalamu'alaikum warahmatullahi wabarakatuh.",
    "",
    `Yth. Bapak/Ibu *${greetingName}*,`,
    "",
    "Alhamdulillah, donasi Anda telah kami terima dengan baik. Terima kasih atas kepercayaan dan kepedulian Anda kepada *Baitul Maal Al Muttaqin (BMA)*.",
    "",
    "*RINCIAN DONASI*",
    `• Nominal: *${formatRupiah(amount)}*`,
  ];

  if (programTitle) {
    lines.push(`• Program: ${programTitle}`);
  }

  lines.push(
    `• Tanggal: ${formatDonationDate(paidAt)}`
  );

  if (transaction.orderId) {
    lines.push(
      `• No. Transaksi: ${transaction.orderId}`
    );
  }

  lines.push(
    "• Status: Berhasil",
    "",
    "Semoga Allah SWT menerima amal kebaikan Anda, melipatgandakan pahalanya, serta melimpahkan keberkahan pada harta dan keluarga Anda. Aamiin.",
    "",
    "_Pesan ini dikirim otomatis sebagai konfirmasi donasi. Mohon simpan sebagai arsip Anda._",
    "",
    "Jazakumullahu khairan katsiran.",
    "Wassalamu'alaikum warahmatullahi wabarakatuh.",
    "",
    "Hormat kami,",
    "*Baitul Maal Al Muttaqin (BMA)*",
    SITE_URL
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


// ============================================================================
// PEMBUNGKUS: KIRIM NOTIFIKASI UNTUK TRANSAKSI YANG SUDAH SUKSES
// ============================================================================

export async function notifyDonationSuccess(
  transactionDocId: string
): Promise<{ sent: boolean; reason: string; phone?: string }> {
  try {
    const tx = await getWhatsappTransaction(transactionDocId);

    if (!tx) {
      return { sent: false, reason: "transaction_not_found" };
    }

    const amount = Number(tx.amount || 0);
    const paidAt = tx.paidAt || new Date().toISOString();

    return await sendThankYouWhatsapp(
      transactionDocId,
      amount,
      paidAt
    );
  } catch (error) {
    console.error(
      "[CASAKU WHATSAPP] Gagal mengirim notifikasi:",
      getErrorMessage(error)
    );

    return { sent: false, reason: "whatsapp_internal_error" };
  }
}
