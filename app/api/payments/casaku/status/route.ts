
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

// ============================================================
// POST
// ============================================================

export async function POST(request: Request) {
  try {
    // 1. READ REQUEST

    let body: {
      transactionId?: string;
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
      body?.transactionId,
      250
    );

    if (!transactionId) {
      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_ID_REQUIRED",
          message: "transactionId wajib diisi.",
        },
        400
      );
    }

    // 2. FIND DONATION IN SANITY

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

    // 3. VALIDATE CASAKU TRANSACTION ID

    const storedCasakuId = cleanText(
      transaction.casakuTransactionId ||
        transaction.transactionId,
      250
    );

    if (
      !storedCasakuId ||
      storedCasakuId !== transactionId
    ) {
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

    // 4. RECONCILE USING SHARED SETTLEMENT MODULE
    //
    // Fungsi ini menangani:
    // - Pemeriksaan status langsung ke Casaku.
    // - Validasi nominal pembayaran.
    // - Pembaruan status transaksi di Sanity.
    // - Kredit program satu kali.
    // - Kredit fundraiser satu kali.
    // - Sinkronisasi status Supabase.
    //
    // Jangan membuat settlement kedua di route ini.

    const result = await reconcileDonation(transaction);

    const latestTransaction = result.transaction;

    // 5. BUILD RESPONSE

    const paymentStatus = result.status;

    const casakuStatus = result.casakuStatus;

    let message = "Status transaksi berhasil diperiksa.";

    if (paymentStatus === "success") {
      message =
        "Pembayaran berhasil dikonfirmasi.";
    } else if (paymentStatus === "pending") {
      message =
        "Pembayaran masih menunggu konfirmasi Casaku.";
    } else if (paymentStatus === "failed") {
      message =
        "Transaksi telah dibatalkan atau kedaluwarsa.";
    }

    console.log("[CASAKU STATUS] Reconciliation selesai:", {
      orderId: transaction.orderId,
      transactionId,
      casakuStatus,
      paymentStatus,
      programCredit: result.credits?.program?.reason,
      fundraiserCredit: result.credits?.fundraiser?.reason,
    });

    return jsonResponse({
      success: true,

      transactionId,

      orderId:
        latestTransaction?.orderId ||
        transaction.orderId ||
        null,

      // Status dari hasil pemeriksaan Casaku.
      status: casakuStatus,

      // Status internal BMA.
      paymentStatus,

      paidAt:
        latestTransaction?.paidAt || null,

      expiredAt:
        latestTransaction?.expiredAt ||
        latestTransaction?.expiresAt ||
        null,

      amount:
        latestTransaction?.paidAmount ||
        latestTransaction?.totalAmount ||
        latestTransaction?.paymentAmount ||
        latestTransaction?.amount ||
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

    // Nominal tidak cocok atau tidak dapat diverifikasi.
    if (
      errorMessage.toLowerCase().includes("nominal pembayaran")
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

    // ID transaksi dari Casaku tidak cocok.
    if (
      errorMessage.toLowerCase().includes("id transaksi")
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
