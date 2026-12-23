// app/api/payments/casaku/reconcile/route.ts

import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { retryFundraiserNotifications } from "@/lib/fundraiser/push";

import {
  paymentSanityClient,
  verifyAndSyncCasakuTransaction,
  type DonationTransaction,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export const maxDuration = 60;

// ============================================================================
// CONFIG
// ============================================================================

const MAX_PENDING_PER_RUN = 25;
const MAX_SUCCESS_REPAIR_PER_RUN = 15;

const RUN_BUDGET_MS = 48_000;

const DONATION_PROJECTION = `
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
  totalAmount,
  paidAmount,

  status,

  paymentProvider,
  gateway,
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
`;

// ============================================================================
// SECURITY
// ============================================================================

function safeCompare(
  received: string,
  expected: string
): boolean {
  const receivedBuffer = Buffer.from(
    received,
    "utf8"
  );

  const expectedBuffer = Buffer.from(
    expected,
    "utf8"
  );

  if (
    receivedBuffer.length !== expectedBuffer.length
  ) {
    return false;
  }

  return timingSafeEqual(
    receivedBuffer,
    expectedBuffer
  );
}

function isAuthorized(
  request: Request
): boolean {
  const secret =
    process.env.CRON_SECRET?.trim();

  // Production wajib memiliki CRON_SECRET.
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const authorization =
    request.headers.get("authorization")?.trim() ?? "";

  const customSecret =
    request.headers.get("x-cron-secret")?.trim() ?? "";

  // Mendukung query parameter ?secret=... untuk cron-job.org
  const url = new URL(request.url);
  const querySecret = url.searchParams.get("secret")?.trim() ?? "";

  const bearerMatch = authorization.match(
    /^Bearer\s+(.+)$/i
  );

  const bearerToken =
    bearerMatch?.[1]?.trim() ?? "";

  const bearerValid =
    bearerToken !== "" &&
    safeCompare(bearerToken, secret);

  const customValid =
    customSecret !== "" &&
    safeCompare(customSecret, secret);

  const queryValid =
    querySecret !== "" &&
    safeCompare(querySecret, secret);

  return bearerValid || customValid || queryValid;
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

function getErrorMessage(
  error: unknown
): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

function isCasakuTransaction(
  transaction: DonationTransaction
): boolean {
  const provider = cleanText(
    transaction.paymentProvider,
    50
  ).toLowerCase();

  const gateway = cleanText(
    transaction.gateway,
    50
  ).toLowerCase();

  return (
    provider === "casaku" ||
    gateway === "casaku"
  );
}

function getCasakuTransactionId(
  transaction: DonationTransaction
): string {
  return cleanText(
    transaction.casakuTransactionId ||
      transaction.transactionId,
    250
  );
}

// ============================================================================
// GET PENDING TRANSACTIONS
// ============================================================================

async function getPendingTransactions(): Promise<
  DonationTransaction[]
> {
  return paymentSanityClient.fetch<
    DonationTransaction[]
  >(
    `*[
      _type == "donationTransaction" &&
      status == "pending" &&
      (
        lower(paymentProvider) == "casaku" ||
        lower(gateway) == "casaku"
      ) &&
      (
        defined(casakuTransactionId) ||
        defined(transactionId)
      )
    ]
    | order(_createdAt asc)
    [0...$limit] {
      ${DONATION_PROJECTION}
    }`,
    {
      limit: MAX_PENDING_PER_RUN,
    }
  );
}

// ============================================================================
// GET SUCCESS TRANSACTIONS NEEDING CREDIT REPAIR
// ============================================================================

async function getSuccessTransactions(): Promise<
  DonationTransaction[]
> {
  return paymentSanityClient.fetch<
    DonationTransaction[]
  >(
    `*[
      _type == "donationTransaction" &&
      status == "success" &&
      (
        lower(paymentProvider) == "casaku" ||
        lower(gateway) == "casaku"
      ) &&
      (
        !defined(programCreditedAt) ||
        (
          defined(fundraiserPhone) &&
          fundraiserPhone != "" &&
          !defined(fundraiserCreditedAt)
        )
      )
    ]
    | order(_createdAt asc)
    [0...$limit] {
      ${DONATION_PROJECTION}
    }`,
    {
      limit: MAX_SUCCESS_REPAIR_PER_RUN,
    }
  );
}

// ============================================================================
// RESULT TYPES
// ============================================================================

interface ProcessStats {
  checked: number;
  paid: number;
  pending: number;
  failed: number;
  errors: number;

  recoveredPrograms: number;
  recoveredFundraisers: number;

  errorDetails: Array<{
    orderId: string;
    transactionId: string;
    message: string;
  }>;
}

// ============================================================================
// PROCESS ONE TRANSACTION
// ============================================================================

async function processTransaction(
  transaction: DonationTransaction,
  stats: ProcessStats
): Promise<void> {
  const orderId = cleanText(
    transaction.orderId,
    250
  );

  const transactionId =
    getCasakuTransactionId(transaction);

  if (!isCasakuTransaction(transaction)) {
    throw new Error(
      "Transaksi bukan milik provider Casaku."
    );
  }

  if (!transactionId) {
    throw new Error(
      "ID transaksi Casaku tidak ditemukan."
    );
  }

  console.info(
    "[CASAKU RECONCILE] Memeriksa transaksi:",
    {
      orderId,
      transactionId,
      status: transaction.status,
    }
  );

  const result = await verifyAndSyncCasakuTransaction(
    transaction
  );

  stats.checked++;

  if (result.status === "success") {
    stats.paid++;
  } else if (result.status === "pending") {
    stats.pending++;
  } else if (result.status === "failed") {
    stats.failed++;
  }

  if (
    result.credits?.program?.credited === true
  ) {
    stats.recoveredPrograms++;
  }

  if (
    result.credits?.fundraiser?.credited === true
  ) {
    stats.recoveredFundraisers++;
  }

  console.info(
    "[CASAKU RECONCILE] Transaksi selesai:",
    {
      orderId,
      transactionId,
      status: result.status,
      casakuStatus: result.casakuStatus,
      programCredit:
        result.credits?.program?.reason,
      fundraiserCredit:
        result.credits?.fundraiser?.reason,
    }
  );
}

// ============================================================================
// PROCESS TRANSACTION LIST
// ============================================================================

async function processTransactions(
  transactions: DonationTransaction[],
  stats: ProcessStats,
  startedAt: number
): Promise<number> {
  let skipped = 0;

  for (
    let index = 0;
    index < transactions.length;
    index++
  ) {
    // Sisakan waktu sebelum fungsi Vercel dihentikan.
    if (
      Date.now() - startedAt >= RUN_BUDGET_MS
    ) {
      skipped += transactions.length - index;

      console.warn(
        "[CASAKU RECONCILE] Batas waktu tercapai. Sisa transaksi akan diproses pada eksekusi berikutnya."
      );

      break;
    }

    const transaction = transactions[index];

    try {
      await processTransaction(
        transaction,
        stats
      );
    } catch (error) {
      stats.checked++;
      stats.errors++;

      const message = getErrorMessage(error);

      const orderId = cleanText(
        transaction.orderId,
        250
      );

      const transactionId =
        getCasakuTransactionId(transaction);

      console.error(
        "[CASAKU RECONCILE] Gagal memproses transaksi:",
        {
          orderId,
          transactionId,
          message,
        }
      );

      stats.errorDetails.push({
        orderId,
        transactionId,
        message: message.slice(0, 300),
      });
    }
  }

  return skipped;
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
    // 2. VALIDASI ENVIRONMENT
    // ======================================================================

    if (!process.env.CASAKU_LICENSE_KEY?.trim()) {
      return jsonResponse(
        {
          success: false,
          code: "CASAKU_LICENSE_KEY_MISSING",
          message:
            "CASAKU_LICENSE_KEY belum dikonfigurasi di Vercel.",
        },
        500
      );
    }

    if (!process.env.CRON_SECRET?.trim()) {
      if (process.env.NODE_ENV === "production") {
        return jsonResponse(
          {
            success: false,
            code: "CRON_SECRET_MISSING",
            message:
              "CRON_SECRET wajib dikonfigurasi di Vercel.",
          },
          500
        );
      }
    }

    // ======================================================================
    // 3. STATISTICS
    // ======================================================================

    const stats: ProcessStats = {
      checked: 0,
      paid: 0,
      pending: 0,
      failed: 0,
      errors: 0,

      recoveredPrograms: 0,
      recoveredFundraisers: 0,

      errorDetails: [],
    };

    let skippedDueToTime = 0;
    const pushRetry = await retryFundraiserNotifications();

    // ======================================================================
    // 4. PENDING TRANSACTIONS
    // ======================================================================

    const pendingTransactions =
      await getPendingTransactions();

    console.info(
      "[CASAKU RECONCILE] Pending ditemukan:",
      pendingTransactions.length
    );

    skippedDueToTime +=
      await processTransactions(
        pendingTransactions,
        stats,
        startedAt
      );

    // ======================================================================
    // 5. SUCCESS TRANSACTIONS NEEDING REPAIR
    // ======================================================================

    const elapsed = Date.now() - startedAt;

    const timeRemaining =
      RUN_BUDGET_MS - elapsed;

    if (
      timeRemaining > 2_000 &&
      skippedDueToTime === 0
    ) {
      const successTransactions =
        await getSuccessTransactions();

      console.info(
        "[CASAKU RECONCILE] Success perlu perbaikan kredit:",
        successTransactions.length
      );

      skippedDueToTime +=
        await processTransactions(
          successTransactions,
          stats,
          startedAt
        );
    }

    // ======================================================================
    // 6. RESPONSE
    // ======================================================================

    const durationMs = Date.now() - startedAt;

    const responseData = {
      success: stats.errors === 0,

      message:
        stats.errors === 0
          ? "Reconciliation selesai."
          : "Reconciliation selesai dengan beberapa error.",

      pendingFound: pendingTransactions.length,

      checked: stats.checked,
      paid: stats.paid,
      pending: stats.pending,
      failed: stats.failed,

      recoveredPrograms:
        stats.recoveredPrograms,

      recoveredFundraisers:
        stats.recoveredFundraisers,

      errorCount: stats.errors,

      errors: stats.errorDetails.slice(0, 10),

      skippedDueToTime,
      pushRetry,

      durationMs,

      timestamp: new Date().toISOString(),
    };

    console.info(
      "[CASAKU RECONCILE] Ringkasan:",
      responseData
    );

    return jsonResponse(
      responseData,
      stats.errors > 0 ? 207 : 200
    );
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

        timestamp: new Date().toISOString(),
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
