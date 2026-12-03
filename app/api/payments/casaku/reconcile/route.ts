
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

// Batas maksimum durasi fungsi di Vercel.
export const maxDuration = 60;

// Maksimum transaksi yang diambil dari Sanity.
const MAX_TRANSACTIONS_PER_RUN = 40;

// Sisakan waktu untuk menyelesaikan response sebelum fungsi dihentikan.
const RUN_BUDGET_MS = 48_000;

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

  return timingSafeEqual(
    receivedBuffer,
    expectedBuffer
  );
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

  const bearerMatch = authorization.match(
    /^Bearer\s+(.+)$/i
  );

  const bearerToken =
    bearerMatch?.[1]?.trim() ?? "";

  return (
    (bearerToken !== "" &&
      safeCompare(bearerToken, secret)) ||
    (customSecret !== "" &&
      safeCompare(customSecret, secret))
  );
}

// ============================================================================
// RESPONSE
// ============================================================================

function jsonResponse(
  data: Record<string, unknown>,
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

// ============================================================================
// TRANSACTION QUERY
// ============================================================================

async function getTransactionsToReconcile(): Promise<
  DonationTransaction[]
> {
  return paymentSanityClient.fetch<DonationTransaction[]>(
    `*[
      _type == "donationTransaction"

      && (
        (
          status == "pending"

          && (
            paymentProvider == "casaku"
            || gateway == "casaku"
            || defined(casakuTransactionId)
            || transactionId match "CSK-*"
          )

          && (
            defined(casakuTransactionId)
            || defined(transactionId)
          )
        )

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
    | order(_createdAt asc)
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
      expiredAt,

      fundraiserPhone,

      campaignSlug,
      programSlug,
      slug,

      programCreditedAt,
      fundraiserCreditedAt,

      "programId": programName->_id,
      "programTitle": programName->title
    }`,
    {
      limit: MAX_TRANSACTIONS_PER_RUN,
    }
  );
}

// ============================================================================
// ERROR HELPER
// ============================================================================

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

// ============================================================================
// RECONCILIATION HANDLER
// ============================================================================

async function handleReconciliation(
  request: Request
) {
  const startedAt = Date.now();

  // ========================================================================
  // 1. SECURITY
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

  try {
    // ======================================================================
    // 2. VALIDASI KONFIGURASI
    // ======================================================================

    if (!process.env.CASAKU_LICENSE_KEY?.trim()) {
      console.error(
        "[CASAKU RECONCILE] CASAKU_LICENSE_KEY belum tersedia."
      );

      return jsonResponse(
        {
          success: false,
          code: "CASAKU_LICENSE_KEY_MISSING",
          message:
            "CASAKU_LICENSE_KEY belum dikonfigurasi di environment Vercel.",
        },
        500
      );
    }

    // ======================================================================
    // 3. AMBIL TRANSAKSI
    // ======================================================================

    const transactions =
      await getTransactionsToReconcile();

    // ======================================================================
    // 4. STATISTIK
    // ======================================================================

    let checked = 0;
    let paid = 0;
    let pending = 0;
    let failed = 0;

    let recoveredPrograms = 0;
    let recoveredFundraisers = 0;

    let skippedDueToTime = 0;

    const errors: Array<{
      orderId?: string;
      transactionId?: string;
      casakuTransactionId?: string;
      message: string;
    }> = [];

    // ======================================================================
    // 5. PROSES TRANSAKSI
    // ======================================================================

    for (const transaction of transactions) {
      // Jangan memulai transaksi baru jika waktu eksekusi
      // sudah mendekati batas maksimum Vercel.
      if (Date.now() - startedAt >= RUN_BUDGET_MS) {
        skippedDueToTime +=
          transactions.length - checked;

        console.warn(
          "[CASAKU RECONCILE] Batas waktu proses tercapai. Sisa transaksi dilanjutkan pada eksekusi berikutnya."
        );

        break;
      }

      checked += 1;

      try {
        console.info(
          "[CASAKU RECONCILE] Memeriksa transaksi:",
          {
            orderId: transaction.orderId,
            transactionId: transaction.transactionId,
            casakuTransactionId:
              transaction.casakuTransactionId,
            status: transaction.status,
          }
        );

        // Fungsi ini melakukan:
        // 1. Pemeriksaan status ke API Casaku.
        // 2. Verifikasi nominal pembayaran.
        // 3. Update status Sanity menjadi success/failed.
        // 4. Kredit saldo program.
        // 5. Kredit fundraiser.
        // 6. Sinkronisasi status Supabase.

        const result = await reconcileDonation(
          transaction
        );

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
        // KREDIT PROGRAM
        // --------------------------------------------------------------

        if (
          result.credits?.program?.credited === true
        ) {
          recoveredPrograms += 1;
        }

        // --------------------------------------------------------------
        // KREDIT FUNDRAISER
        // --------------------------------------------------------------

        if (
          result.credits?.fundraiser?.credited === true
        ) {
          recoveredFundraisers += 1;
        }

        console.info(
          "[CASAKU RECONCILE] Transaksi selesai:",
          {
            orderId: transaction.orderId,
            status: result.status,
            casakuStatus: result.casakuStatus,
            programCredit:
              result.credits?.program?.reason,
            fundraiserCredit:
              result.credits?.fundraiser?.reason,
          }
        );
      } catch (error) {
        const message = getErrorMessage(error);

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

    // ======================================================================
    // 6. RESPONSE
    // ======================================================================

    const durationMs = Date.now() - startedAt;

    const result = {
      success: true,
      message: "Reconciliation selesai.",

      totalFound: transactions.length,

      checked,
      paid,
      pending,
      failed,

      recoveredPrograms,
      recoveredFundraisers,

      skippedDueToTime,

      errorCount: errors.length,
      errors: errors.slice(0, 10),

      durationMs,
      timestamp: new Date().toISOString(),
    };

    console.info(
      "[CASAKU RECONCILE] Selesai:",
      result
    );

    return jsonResponse(result);
  } catch (error) {
    const message = getErrorMessage(error);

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
        message:
          "Reconciliation gagal dijalankan. Periksa log server Vercel.",
        error:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
        durationMs,
      },
      500
    );
  }
}

// ============================================================================
// GET - VERCEL CRON
// ============================================================================

export async function GET(request: Request) {
  return handleReconciliation(request);
}

// ============================================================================
// POST - EXTERNAL SCHEDULER / MANUAL TRIGGER
// ============================================================================

export async function POST(request: Request) {
  return handleReconciliation(request);
}
