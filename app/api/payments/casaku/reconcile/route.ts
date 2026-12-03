// app/api/payments/casaku/reconcile/route.ts

import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

import {
  paymentSanityClient,
  reconcileDonation,
  type DonationTransaction,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// Batas transaksi yang diperiksa dalam satu kali cron.
export const maxDuration = 60;

const MAX_TRANSACTIONS_PER_RUN = 40;

// Batas waktu menunggu hasil satu transaksi.
const TRANSACTION_TIMEOUT_MS = 25_000;

// ============================================================================
// SECURITY
// ============================================================================

function safeCompare(
  received: string,
  expected: string
): boolean {
  const receivedBuffer = Buffer.from(received, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(receivedBuffer, expectedBuffer);
}

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();

  // Production wajib menggunakan CRON_SECRET.
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const authorization =
    request.headers.get("authorization")?.trim() ?? "";

  const customSecret =
    request.headers.get("x-cron-secret")?.trim() ?? "";

  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);

  const bearerToken = bearerMatch?.[1]?.trim() ?? "";

  return (
    (bearerToken !== "" && safeCompare(bearerToken, secret)) ||
    (customSecret !== "" && safeCompare(customSecret, secret))
  );
}

// ============================================================================
// RESPONSE HELPER
// ============================================================================

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

// ============================================================================
// TIMEOUT HELPER
// ============================================================================

async function reconcileWithTimeout(
  transaction: DonationTransaction
) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      reconcileDonation(transaction),

      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              `Proses transaksi melewati batas waktu ${TRANSACTION_TIMEOUT_MS / 1000} detik.`
            )
          );
        }, TRANSACTION_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

// ============================================================================
// GET - VERCEL CRON
// ============================================================================

export async function GET(request: Request) {
  const startedAt = Date.now();

  try {
    // ========================================================================
    // 1. SECURITY CHECK
    // ========================================================================

    if (!isAuthorized(request)) {
      return jsonResponse(
        {
          success: false,
          code: "UNAUTHORIZED",
          message: "Akses tidak diizinkan.",
        },
        401
      );
    }

    // ========================================================================
    // 2. VALIDASI KONFIGURASI
    // ========================================================================

    if (!process.env.CASAKU_LICENSE_KEY?.trim()) {
      console.error(
        "[CASAKU RECONCILE] CASAKU_LICENSE_KEY belum tersedia."
      );

      return jsonResponse(
        {
          success: false,
          code: "CASAKU_LICENSE_KEY_MISSING",
          message: "Konfigurasi Casaku belum lengkap.",
        },
        500
      );
    }

    // ========================================================================
    // 3. AMBIL TRANSAKSI DARI SANITY
    //
    // Transaksi yang diperiksa:
    //
    // A. Pembayaran Casaku yang masih pending.
    //
    // B. Pembayaran sukses yang belum mengkredit program.
    //
    // C. Pembayaran sukses yang fundraiser-nya belum dikredit.
    //
    // ID transaksi Casaku dapat tersimpan pada:
    // - casakuTransactionId
    // - transactionId (format lama CSK-*)
    //
    // orderId bukan ID transaksi Casaku.
    // ========================================================================

    const transactions =
      await paymentSanityClient.fetch<DonationTransaction[]>(
        `*[
          _type == "donationTransaction"

          && (
            paymentProvider == "casaku"

            || defined(casakuTransactionId)

            || transactionId match "CSK-*"
          )

          && (
            status == "pending"

            ||

            (
              status == "success"

              && (
                !defined(programCreditedAt)

                ||

                (
                  defined(fundraiserPhone)

                  && fundraiserPhone != ""

                  && !defined(fundraiserCreditedAt)
                )
              )
            )
          )
        ]
        | order(_updatedAt asc)
        [0...$limit]{
          _id,
          _rev,

          orderId,
          transactionId,
          casakuTransactionId,

          donorName,
          donorPhone,
          donorEmail,

          amount,
          paymentAmount,
          paidAmount,
          totalAmount,

          status,

          paymentProvider,
          paymentMethod,
          gatewayPaymentMethod,
          paymentVerified,

          paidAt,
          expiresAt,

          fundraiserPhone,

          campaignSlug,
          programSlug,

          programCreditedAt,
          fundraiserCreditedAt,

          "programId": programName->_id,
          "programTitle": programName->title
        }`,
        {
          limit: MAX_TRANSACTIONS_PER_RUN,
        }
      );

    // ========================================================================
    // 4. INISIALISASI STATISTIK
    // ========================================================================

    let checked = 0;
    let paid = 0;
    let pending = 0;
    let failed = 0;

    let recoveredPrograms = 0;
    let recoveredFundraisers = 0;

    const errors: Array<{
      orderId?: string;
      transactionId?: string;
      casakuTransactionId?: string;
      message: string;
    }> = [];

    // ========================================================================
    // 5. PROSES TRANSAKSI SATU PER SATU
    // ========================================================================

    for (const transaction of transactions) {
      checked += 1;

      try {
        const result = await reconcileWithTimeout(transaction);

        // --------------------------------------------------------------
        // STATUS PEMBAYARAN
        // --------------------------------------------------------------

        if (result.status === "success") {
          paid += 1;
        } else if (result.status === "failed") {
          failed += 1;
        } else {
          pending += 1;
        }

        // --------------------------------------------------------------
        // STATUS KREDIT PROGRAM
        // --------------------------------------------------------------

        if (result.credits?.program?.credited === true) {
          recoveredPrograms += 1;
        }

        // --------------------------------------------------------------
        // STATUS KREDIT FUNDRAISER
        // --------------------------------------------------------------

        if (result.credits?.fundraiser?.credited === true) {
          recoveredFundraisers += 1;
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan yang tidak diketahui.";

        console.error(
          "[CASAKU RECONCILE] Gagal memproses transaksi:",
          {
            orderId: transaction.orderId,
            transactionId: transaction.transactionId,
            casakuTransactionId:
              transaction.casakuTransactionId,
            message,
          }
        );

        errors.push({
          orderId: transaction.orderId,
          transactionId: transaction.transactionId,
          casakuTransactionId:
            transaction.casakuTransactionId,
          message: message.slice(0, 300),
        });
      }
    }

    // ========================================================================
    // 6. HASIL RECONCILIATION
    // ========================================================================

    const durationMs = Date.now() - startedAt;

    console.info("[CASAKU RECONCILE] Selesai:", {
      checked,
      paid,
      pending,
      failed,
      recoveredPrograms,
      recoveredFundraisers,
      errorCount: errors.length,
      durationMs,
    });

    return jsonResponse({
      success: true,
      message: "Reconciliation selesai.",

      checked,
      paid,
      pending,
      failed,

      recoveredPrograms,
      recoveredFundraisers,

      errorCount: errors.length,
      errors: errors.slice(0, 10),

      durationMs,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan sistem.";

    const durationMs = Date.now() - startedAt;

    console.error(
      "[CASAKU RECONCILE] Fatal error:",
      {
        message,
        durationMs,
      }
    );

    return jsonResponse(
      {
        success: false,
        code: "RECONCILE_FATAL_ERROR",
        message: "Reconciliation gagal dijalankan. Periksa log server.",
        durationMs,
      },
      500
    );
  }
}