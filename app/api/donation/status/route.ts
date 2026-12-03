
// app/api/donation/status/route.ts

import { NextResponse } from "next/server";

import {
  getDonationByOrderId,
  reconcileDonation,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================================
// TYPES
// ============================================================================

interface CasakuDetectionInput {
  paymentProvider?: string | null;
  gateway?: string | null;
  transactionId?: string | null;
  casakuTransactionId?: string | null;
}

// ============================================================================
// HELPERS
// ============================================================================

function cleanText(
  value: unknown,
  maxLength = 300
): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

function jsonResponse(
  data: unknown,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control":
        "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

function getErrorMessage(
  error: unknown
): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan yang tidak diketahui.";
}

// ============================================================================
// DETECT CASAKU TRANSACTION
// ============================================================================

function isCasakuTransaction(
  transaction: CasakuDetectionInput
): boolean {
  const provider = cleanText(
    transaction.paymentProvider,
    50
  ).toLowerCase();

  const gateway = cleanText(
    transaction.gateway,
    50
  ).toLowerCase();

  const transactionId = cleanText(
    transaction.transactionId,
    250
  ).toUpperCase();

  const casakuTransactionId = cleanText(
    transaction.casakuTransactionId,
    250
  );

  return (
    provider === "casaku" ||
    gateway === "casaku" ||
    Boolean(casakuTransactionId) ||
    transactionId.startsWith("CSK-") ||
    transactionId.startsWith("ISLAMI-") ||
    transactionId.startsWith("BMA-")
  );
}

// ============================================================================
// GET DONATION STATUS
// ============================================================================

export async function GET(
  request: Request
) {
  try {
    // ========================================================================
    // 1. VALIDATE ORDER ID
    // ========================================================================

    const url = new URL(request.url);

    const orderId = cleanText(
      url.searchParams.get("orderId"),
      250
    );

    if (!orderId) {
      return jsonResponse(
        {
          success: false,
          message: "orderId wajib diisi.",
          transaction: null,
        },
        400
      );
    }

    // ========================================================================
    // 2. FIND TRANSACTION IN SANITY
    // ========================================================================

    const transaction =
      await getDonationByOrderId(orderId);

    if (!transaction) {
      return jsonResponse(
        {
          success: false,
          message: "Transaksi tidak ditemukan.",
          transaction: null,
        },
        404
      );
    }

    // ========================================================================
    // 3. CHECK PAYMENT PROVIDER
    // ========================================================================

    const casakuTransaction =
      isCasakuTransaction({
        paymentProvider:
          transaction.paymentProvider,

        gateway:
          transaction.gateway,

        transactionId:
          transaction.transactionId,

        casakuTransactionId:
          transaction.casakuTransactionId,
      });

    // ========================================================================
    // 4. NON-CASAKU / LEGACY TRANSACTION
    // ========================================================================

    if (!casakuTransaction) {
      return jsonResponse({
        success: true,
        transaction,
        reconciliation: {
          processed: false,
          provider:
            transaction.paymentProvider ||
            transaction.gateway ||
            "legacy",
          message:
            "Transaksi bukan menggunakan Casaku.",
        },
      });
    }

    // ========================================================================
    // 5. RECONCILE CASAKU TRANSACTION
    // ========================================================================

    try {
      const result = await reconcileDonation(
        transaction
      );

      // ----------------------------------------------------------------------
      // Baca ulang data dari Sanity.
      // Jangan hanya mengandalkan data transaksi sebelum rekonsiliasi.
      // ----------------------------------------------------------------------

      const latestTransaction =
        await getDonationByOrderId(orderId);

      const finalTransaction =
        latestTransaction || transaction;

      return jsonResponse({
        success: true,

        transaction: finalTransaction,

        reconciliation: {
          processed: true,
          provider: "casaku",
          status: result.status,
          casakuStatus:
            result.casakuStatus ?? null,

          program:
            result.credits?.program ?? null,

          fundraiser:
            result.credits?.fundraiser ?? null,
        },
      });
    } catch (reconcileError) {
      // ======================================================================
      // 6. CASAKU API ERROR / TIMEOUT
      // ======================================================================

      console.warn(
        "[DONATION STATUS] Rekonsiliasi Casaku gagal:",
        {
          orderId,

          transactionId:
            transaction.casakuTransactionId ||
            transaction.transactionId ||
            null,

          error:
            getErrorMessage(reconcileError),
        }
      );

      // ----------------------------------------------------------------------
      // Ambil ulang status terakhir dari Sanity.
      // ----------------------------------------------------------------------

      let latestTransaction = transaction;

      try {
        const refreshed =
          await getDonationByOrderId(orderId);

        if (refreshed) {
          latestTransaction = refreshed;
        }
      } catch (refreshError) {
        console.error(
          "[DONATION STATUS] Gagal membaca ulang transaksi:",
          getErrorMessage(refreshError)
        );
      }

      return jsonResponse({
        success: true,

        transaction: latestTransaction,

        reconciliation: {
          processed: false,
          provider: "casaku",

          warning:
            "Status pembayaran belum dapat diperbarui dari Casaku.",

          message:
            getErrorMessage(reconcileError),
        },
      });
    }
  } catch (error) {
    // ========================================================================
    // 7. FATAL ERROR
    // ========================================================================

    console.error(
      "[DONATION STATUS] Fatal error:",
      error
    );

    return jsonResponse(
      {
        success: false,

        message:
          getErrorMessage(error),

        transaction: null,
      },
      500
    );
  }
}
