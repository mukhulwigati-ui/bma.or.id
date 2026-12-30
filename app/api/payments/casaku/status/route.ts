import { NextResponse } from "next/server";
import {authorizePaymentMutation} from "@/lib/payment-authority";

import {
  getDonationByTransactionId,
  verifyAndSyncCasakuTransaction,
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

  if (["cancel", "cancelled", "canceled"].includes(status)) {
    return "cancel";
  }

  if (["failed", "failure"].includes(status)) {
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
      const parsed = await request.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid body');
      body = parsed;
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

    const rawId = body.casakuTransactionId || body.transactionId;
    const transactionId = typeof rawId === 'string' && rawId.trim().length <= 250 ? rawId.trim() : '';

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
    // 4. VERIFY AND SYNC TRANSACTION (DARI SETTLEMENT MODULE)
    // --------------------------------------------------------

    if(!await authorizePaymentMutation(String(transaction.orderId||''))) {
      const status=getPaymentStatus(transaction.status);
      return jsonResponse({success:true,status,paymentStatus:status});
    }
    const result = await verifyAndSyncCasakuTransaction(transaction);

    // --------------------------------------------------------
    // 5. NORMALIZE FINAL BMA STATUS
    // --------------------------------------------------------

    // Status BMA (hasil sinkronisasi) dan status mentah Casaku adalah
    // dua hal berbeda. Untuk expired/cancel, tampilkan status aslinya
    // agar UI tidak salah membaca.
    const providerStatus = normalizeStatus(
      result.casakuStatus
    );

    let paymentStatus = getPaymentStatus(result.status);

    if (paymentStatus === "failed") {
      const providerNormalized =
        getPaymentStatus(providerStatus);

      if (
        providerNormalized === "expired" ||
        providerNormalized === "cancel"
      ) {
        paymentStatus = providerNormalized;
      }
    }

    let message =
      "Status transaksi berhasil diperiksa.";

    if (paymentStatus === "success") {
      message = "Pembayaran berhasil dikonfirmasi.";
    } else if (paymentStatus === "pending") {
      message =
        "Pembayaran masih menunggu konfirmasi Casaku.";
    } else if (paymentStatus === "expired") {
      message = "Transaksi telah kedaluwarsa.";
    } else if (
      paymentStatus === "failed" ||
      paymentStatus === "cancel"
    ) {
      message =
        "Transaksi dibatalkan atau gagal.";
    }

    // --------------------------------------------------------
    // 6. LOG RESULT
    // --------------------------------------------------------

    console.log(
      "[CASAKU STATUS] Sinkronisasi selesai:",
      {
        orderId: transaction.orderId,
        transactionId,
        providerStatus,
        paymentStatus,
        updated: result.updated,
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
      orderId: transaction.orderId || null,
      status: paymentStatus,
      casakuStatus: providerStatus,
      providerStatus,
      paymentStatus,
      paidAt: transaction.paidAt || null,
      expiredAt: transaction.expiredAt || transaction.expiresAt || null,
      amount:
        transaction.paidAmount ??
        transaction.totalAmount ??
        transaction.paymentAmount ??
        transaction.amount ??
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

    const normalizedError = errorMessage.toLowerCase();

    if (
      normalizedError.includes("nominal pembayaran") ||
      normalizedError.includes("amount")
    ) {
      return jsonResponse(
        {
          success: false,
          code: "AMOUNT_VERIFICATION_FAILED",
          message: "Nominal pembayaran tidak dapat diverifikasi.",
        },
        409
      );
    }

    if (
      normalizedError.includes("id transaksi") ||
      normalizedError.includes("transaction id")
    ) {
      return jsonResponse(
        {
          success: false,
          code: "TRANSACTION_VERIFICATION_FAILED",
          message: "ID transaksi tidak dapat diverifikasi.",
        },
        409
      );
    }

    return jsonResponse(
      {
        success: false,
        code: "STATUS_CHECK_FAILED",
        message: "Status pembayaran gagal diperiksa. Silakan coba lagi.",
      },
      500
    );
  }
}