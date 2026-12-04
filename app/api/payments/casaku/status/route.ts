
import { NextResponse } from "next/server";

import {
  getDonationByTransactionId,
  reconcileDonation,
} from "@/lib/payments/casaku-settlement";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================
// RESPONSE
// ============================================================

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

// ============================================================
// HELPERS
// ============================================================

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

function normalizeStatus(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function getPaymentStatus(value: unknown): string {
  const status = normalizeStatus(value);

  if (
    [
      "success",
      "paid",
      "completed",
      "settlement",
      "settled",
    ].includes(status)
  ) {
    return "success";
  }

  if (["expired", "expire"].includes(status)) {
    return "expired";
  }

  if (
    [
      "cancel",
      "cancelled",
      "canceled",
      "failed",
      "failure",
    ].includes(status)
  ) {
    return "failed";
  }

  return "pending";
}

// ============================================================
// POST
// ============================================================

export async function POST(request: Request) {
  try {
    // --------------------------------------------------------
    // 1. READ REQUEST
    // --------------------------------------------------------

    let body: {
      transactionId?: string;
      casakuTransactionId?: string;
    };

    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        {
          success: false,
          code: "INVALID_REQUEST",
          message: "Format permintaan tidak valid.",
        },
        400
      );
    }

    const transactionId = cleanText(
      body?.casakuTransactionId ||
        body?.transactionId,
      250
    );

    if (!transactionId) {
      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_ID_REQUIRED",
          message: "ID transaksi Casaku wajib diisi.",
        },
        400
      );
    }

    // --------------------------------------------------------
    // 2. FIND DONATION IN SANITY
    // --------------------------------------------------------

    const transaction =
      await getDonationByTransactionId(transactionId);

    if (!transaction) {
      console.error(
        "[CASAKU STATUS] Transaksi tidak ditemukan:",
        transactionId
      );

      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_NOT_FOUND",
          message:
            "Transaksi tidak ditemukan di database BMA.",
          transactionId,
        },
        404
      );
    }

    // --------------------------------------------------------
    // 3. VALIDATE CASAKU TRANSACTION ID
    // --------------------------------------------------------

    const storedCasakuId = cleanText(
      transaction.casakuTransactionId ||
        transaction.transactionId,
      250
    );

    if (
      !storedCasakuId ||
      storedCasakuId !== transactionId
    ) {
      console.error(
        "[CASAKU STATUS] ID tidak cocok:",
        {
          requestedId: transactionId,
          storedId: storedCasakuId,
          orderId: transaction.orderId,
        }
      );

      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_ID_MISMATCH",
          message:
            "ID transaksi tidak cocok dengan data pembayaran BMA.",
        },
        409
      );
    }

    // --------------------------------------------------------
    // 4. RECONCILE DONATION
    // --------------------------------------------------------
    //
    // reconcileDonation bertanggung jawab untuk:
    // - Memeriksa status langsung ke Casaku.
    // - Memverifikasi nominal pembayaran.
    // - Memperbarui status Sanity.
    // - Mengkredit program satu kali.
    // - Mengkredit fundraiser satu kali.
    // - Sinkronisasi status Supabase.
    //
    // Jangan melakukan settlement kedua di route ini.

    const result = await reconcileDonation(transaction);

    const latestTransaction = result.transaction;

    // --------------------------------------------------------
    // 5. NORMALIZE FINAL BMA STATUS
    // --------------------------------------------------------

    const paymentStatus = getPaymentStatus(
      result.status
    );

    const providerStatus = normalizeStatus(
      result.casakuStatus
    );

    let message =
      "Status transaksi berhasil diperiksa.";

    if (paymentStatus === "success") {
      message = "Pembayaran berhasil dikonfirmasi.";
    } else if (paymentStatus === "pending") {
      message =
        "Pembayaran masih menunggu konfirmasi Casaku.";
    } else if (paymentStatus === "expired") {
      message = "Transaksi telah kedaluwarsa.";
    } else if (paymentStatus === "failed") {
      message =
        "Transaksi dibatalkan atau gagal.";
    }

    // --------------------------------------------------------
    // 6. LOG RESULT
    // --------------------------------------------------------

    console.log(
      "[CASAKU STATUS] Reconciliation selesai:",
      {
        orderId:
          latestTransaction?.orderId ||
          transaction.orderId,

        transactionId,

        providerStatus,

        paymentStatus,

        programCredit:
          result.credits?.program?.reason,

        fundraiserCredit:
          result.credits?.fundraiser?.reason,
      }
    );

    // --------------------------------------------------------
    // 7. RESPONSE
    // --------------------------------------------------------

    return jsonResponse({
      success: true,

      transactionId,

      orderId:
        latestTransaction?.orderId ||
        transaction.orderId ||
        null,

      // STATUS UTAMA:
      // Status final internal BMA.
      // Poller membaca properti ini.
      status: paymentStatus,

      // Status asli yang dikembalikan Casaku.
      // Dipisahkan agar tidak tertukar dengan status BMA.
      providerStatus,

      paymentStatus,

      paidAt:
        latestTransaction?.paidAt || null,

      expiredAt:
        latestTransaction?.expiredAt ||
        latestTransaction?.expiresAt ||
        null,

      amount:
        latestTransaction?.paidAmount ??
        latestTransaction?.totalAmount ??
        latestTransaction?.paymentAmount ??
        latestTransaction?.amount ??
        null,

      credits: result.credits
        ? {
            program: result.credits.program,
            fundraiser: result.credits.fundraiser,
          }
        : null,

      message,
    });
  } catch (error) {
    const errorMessage = getErrorMessage(error);

    console.error(
      "[CASAKU STATUS] Gagal memeriksa transaksi:",
      errorMessage
    );

    const normalizedError =
      errorMessage.toLowerCase();

    // --------------------------------------------------------
    // AMOUNT VERIFICATION ERROR
    // --------------------------------------------------------

    if (
      normalizedError.includes("nominal pembayaran") ||
      normalizedError.includes("amount")
    ) {
      return jsonResponse(
        {
          success: false,
          code: "AMOUNT_VERIFICATION_FAILED",
          message: errorMessage,
        },
        409
      );
    }

    // --------------------------------------------------------
    // TRANSACTION VERIFICATION ERROR
    // --------------------------------------------------------

    if (
      normalizedError.includes("id transaksi") ||
      normalizedError.includes("transaction id")
    ) {
      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_VERIFICATION_FAILED",
          message: errorMessage,
        },
        409
      );
    }

    // --------------------------------------------------------
    // GENERAL ERROR
    // --------------------------------------------------------

    return jsonResponse(
      {
        success: false,
        code: "STATUS_CHECK_FAILED",
        message: errorMessage,
      },
      500
    );
  }
}
