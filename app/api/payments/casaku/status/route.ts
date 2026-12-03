
import { NextResponse } from "next/server";
import { createClient } from "@sanity/client";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================
// CONFIGURATION
// ============================================================

const CASAKU_STATUS_URL =
  "https://api.casaku.id/api/generate/check-status";

const SANITY_TOKEN =
  process.env.SANITY_API_WRITE_TOKEN ||
  process.env.SANITY_API_TOKEN ||
  "";

const CASAKU_LICENSE_KEY =
  process.env.CASAKU_LICENSE_KEY || "";

const sanityClient = createClient({
  projectId:
    process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "im4qx3kd",
  dataset:
    process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2026-09-24",
  useCdn: false,
  token: SANITY_TOKEN,
});

// ============================================================
// TYPES
// ============================================================

type CasakuStatus =
  | "pending"
  | "paid"
  | "cancel"
  | "expired";

interface CasakuData {
  transactionId?: string;
  status?: string;
  amount?: number | string;
  totalAmount?: number | string;
  paidAt?: string | null;
  expiredAt?: string | null;
  [key: string]: unknown;
}

interface CasakuResponse {
  status?: number | string;
  success?: boolean;
  message?: string;
  data?: CasakuData;
  transactionId?: string;
  amount?: number | string;
  totalAmount?: number | string;
  paidAt?: string | null;
  expiredAt?: string | null;
  [key: string]: unknown;
}

interface DonationTransaction {
  _id: string;
  _rev: string;
  orderId?: string;
  transactionId?: string;
  casakuTransactionId?: string;
  status?: string;
  amount?: number;
  totalAmount?: number;
  paymentAmount?: number;
  paidAt?: string;
  expiresAt?: string;
  paymentProvider?: string;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  bankName?: string;
  donorName?: string;
  slug?: string;
  programSlug?: string;
  programName?: string;
}

interface DonationProgram {
  _id: string;
  title?: string;
}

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
  return String(value ?? "").trim().slice(0, maxLength);
}

function cleanAmount(value: unknown): number {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.floor(number)
    : 0;
}

function normalizeCasakuStatus(
  value: unknown
): CasakuStatus | null {
  const status = cleanText(value, 30).toLowerCase();

  if (
    status === "pending" ||
    status === "paid" ||
    status === "cancel" ||
    status === "expired"
  ) {
    return status;
  }

  return null;
}

function internalStatus(
  status: CasakuStatus
): "pending" | "success" | "failed" {
  if (status === "paid") return "success";

  if (status === "cancel" || status === "expired") {
    return "failed";
  }

  return "pending";
}

function isAlreadyPaid(status?: string): boolean {
  return ["success", "paid", "completed"].includes(
    cleanText(status).toLowerCase()
  );
}

function getCasakuLicense(): string {
  if (!CASAKU_LICENSE_KEY.trim()) {
    throw new Error(
      "CASAKU_LICENSE_KEY belum dikonfigurasi di Vercel."
    );
  }

  return CASAKU_LICENSE_KEY.trim();
}

// ============================================================
// OPTIONAL SUPABASE SYNC
// ============================================================

async function syncSupabaseStatus(
  orderId: string | undefined,
  status: "pending" | "success" | "failed"
) {
  if (!orderId) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) return;

  try {
    const supabase = createSupabaseClient(
      url,
      serviceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { error } = await supabase
      .from("donations")
      .update({ status })
      .eq("invoice_id", orderId);

    if (error) {
      console.error(
        "[Casaku Status] Supabase sync error:",
        error.message
      );
    }
  } catch (error) {
    console.error(
      "[Casaku Status] Supabase error:",
      error
    );
  }
}

// ============================================================
// UPDATE SANITY WHEN PAID
//
// Status transaksi dan akumulasi program diperbarui
// dalam satu transaksi Sanity.
// ============================================================

async function settlePayment(
  transaction: DonationTransaction,
  paidAt: string | null
) {
  if (isAlreadyPaid(transaction.status)) {
    return {
      alreadyPaid: true,
      orderId: transaction.orderId,
    };
  }

  const orderId = cleanText(transaction.orderId);

  if (!orderId) {
    throw new Error(
      "Nomor invoice transaksi tidak ditemukan."
    );
  }

  const donationAmount = cleanAmount(transaction.amount);

  if (donationAmount < 1) {
    throw new Error(
      "Nominal donasi pada database tidak valid."
    );
  }

  const programSlug = cleanText(
    transaction.programSlug || transaction.slug
  ).toLowerCase();

  if (!programSlug) {
    throw new Error(
      "Program donasi pada transaksi tidak ditemukan."
    );
  }

  const program = await sanityClient.fetch<DonationProgram | null>(
    `*[
      _type in ["program", "campaign"] &&
      (
        slug.current == $slug ||
        _id == $slug
      )
    ][0]{
      _id,
      title
    }`,
    { slug: programSlug }
  );

  if (!program) {
    throw new Error(
      "Program donasi tidak ditemukan di Sanity: " + programSlug
    );
  }

  const finalPaidAt =
    paidAt && Number.isFinite(Date.parse(paidAt))
      ? new Date(paidAt).toISOString()
      : new Date().toISOString();

  const donorName = cleanText(
    transaction.donorName,
    150
  ) || "Hamba Allah";

  const donorKey = `donor-${orderId}`
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 120);

  const donorEntry = {
    _key: donorKey,
    name: donorName,
    amount: donationAmount,
    date: new Date(finalPaidAt).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }),
    orderId,
  };

  const now = new Date().toISOString();

  const sanityTransaction = sanityClient.transaction();

  // Update status transaksi.
  sanityTransaction.patch(
    transaction._id,
    (patch) =>
      patch
        .ifRevisionId(transaction._rev)
        .set({
          status: "success",
          gateway: "casaku",
          paymentProvider: "casaku",
          paidAt: finalPaidAt,
          paymentVerified: true,
          webhookProcessedAt: now,
          updatedAt: now,
        })
  );

  // Tambahkan donasi ke program dalam transaksi yang sama.
  sanityTransaction.patch(
    program._id,
    (patch) =>
      patch
        .setIfMissing({
          collectedAmount: 0,
          donors: [],
        })
        .inc({
          collectedAmount: donationAmount,
        })
        .append("donors", [donorEntry])
  );

  await sanityTransaction.commit();

  await syncSupabaseStatus(orderId, "success");

  console.log("[Casaku Status] Payment settled:", {
    orderId,
    transactionId: transaction.casakuTransactionId,
    donationAmount,
    programSlug,
  });

  return {
    alreadyPaid: false,
    orderId,
  };
}

// ============================================================
// POST
// ============================================================

export async function POST(request: Request) {
  try {
    // 1. CHECK CONFIGURATION

    if (!SANITY_TOKEN) {
      return jsonResponse({
        success: false,
        code: "SANITY_TOKEN_MISSING",
        message: "SANITY_API_WRITE_TOKEN belum dikonfigurasi.",
      }, 500);
    }

    const licenseKey = getCasakuLicense();

    // 2. READ REQUEST

    let body: {
      transactionId?: string;
    };

    try {
      body = await request.json();
    } catch {
      return jsonResponse({
        success: false,
        message: "Format permintaan tidak valid.",
      }, 400);
    }

    const transactionId = cleanText(
      body?.transactionId,
      250
    );

    if (!transactionId) {
      return jsonResponse({
        success: false,
        message: "transactionId wajib diisi.",
      }, 400);
    }

    // 3. FIND TRANSACTION IN SANITY
    //
    // Checkout/webhook BMA menggunakan casakuTransactionId.
    // transactionId disertakan sebagai fallback untuk data lama.

    const transaction =
      await sanityClient.fetch<DonationTransaction | null>(
        `*[
          _type == "donationTransaction" &&
          (
            casakuTransactionId == $transactionId ||
            transactionId == $transactionId
          )
        ][0]{
          _id,
          _rev,
          orderId,
          transactionId,
          casakuTransactionId,
          status,
          amount,
          totalAmount,
          paymentAmount,
          paidAt,
          expiresAt,
          paymentProvider,
          paymentMethod,
          gatewayPaymentMethod,
          bankName,
          donorName,
          slug,
          programSlug,
          programName
        }`,
        { transactionId }
      );

    if (!transaction) {
      console.error(
        "[Casaku Status] Transaction not found:",
        transactionId
      );

      return jsonResponse({
        success: false,
        code: "TRANSACTION_NOT_FOUND",
        message:
          "Transaksi tidak ditemukan di database BMA.",
        transactionId,
      }, 404);
    }

    // 4. CHECK DIRECTLY TO CASAKU

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 12000);

    let casakuResponse: Response;

    try {
      casakuResponse = await fetch(
        CASAKU_STATUS_URL,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "x-license-key": licenseKey,
          },
          body: JSON.stringify({
            transactionId,
          }),
          cache: "no-store",
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const rawResponse = await casakuResponse.text();

    let casakuJson: CasakuResponse | null = null;

    try {
      casakuJson = rawResponse
        ? JSON.parse(rawResponse)
        : null;
    } catch {
      casakuJson = null;
    }

    if (!casakuResponse.ok || !casakuJson) {
      console.error(
        "[Casaku Status] API request failed:",
        {
          httpStatus: casakuResponse.status,
          response: rawResponse.slice(0, 1500),
        }
      );

      return jsonResponse({
        success: false,
        code: "CASAKU_API_ERROR",
        message:
          casakuJson?.message ||
          `Casaku gagal memeriksa status (HTTP ${casakuResponse.status}).`,
        httpStatus: casakuResponse.status,
      }, 502);
    }

    // 5. READ CASAKU RESPONSE
    //
    // Format dapat berupa:
    // { status: 200, data: { transactionId, status, amount } }

    const data =
      casakuJson.data &&
      typeof casakuJson.data === "object"
        ? casakuJson.data
        : casakuJson;

    const returnedTransactionId = cleanText(
      data.transactionId || transactionId,
      250
    );

    if (returnedTransactionId !== transactionId) {
      return jsonResponse({
        success: false,
        code: "TRANSACTION_ID_MISMATCH",
        message: "ID transaksi dari Casaku tidak cocok.",
      }, 409);
    }

    const casakuStatus = normalizeCasakuStatus(data.status);

    if (!casakuStatus) {
      console.error(
        "[Casaku Status] Unknown response:",
        casakuJson
      );

      return jsonResponse({
        success: false,
        code: "UNKNOWN_CASAKU_STATUS",
        message:
          "Casaku mengembalikan status yang tidak dikenali.",
      }, 502);
    }

    // 6. VALIDATE AMOUNT

    const returnedAmount = cleanAmount(
      data.totalAmount ?? data.amount ??
      casakuJson.totalAmount ?? casakuJson.amount
    );

    const expectedAmount = cleanAmount(
      transaction.totalAmount ??
      transaction.paymentAmount ??
      transaction.amount
    );

    if (
      returnedAmount > 0 &&
      expectedAmount > 0 &&
      returnedAmount !== expectedAmount
    ) {
      console.error(
        "[Casaku Status] Amount mismatch:",
        {
          transactionId,
          returnedAmount,
          expectedAmount,
        }
      );

      return jsonResponse({
        success: false,
        code: "AMOUNT_MISMATCH",
        message: "Nominal pembayaran tidak cocok.",
      }, 409);
    }

    // 7. UPDATE SANITY IF PAID

    const paidAt = cleanText(
      data.paidAt || casakuJson.paidAt,
      100
    ) || null;

    const expiredAt = cleanText(
      data.expiredAt || casakuJson.expiredAt,
      100
    ) || null;

    if (casakuStatus === "paid") {
      if (!isAlreadyPaid(transaction.status)) {
        try {
          await settlePayment(transaction, paidAt);
        } catch (settlementError) {
          // Bisa terjadi callback webhook dan polling berjalan
          // bersamaan. Periksa ulang status sebelum menganggap gagal.

          const latest = await sanityClient.fetch<{
            status?: string;
          } | null>(
            `*[
              _type == "donationTransaction" &&
              _id == $id
            ][0]{status}`,
            { id: transaction._id }
          );

          if (!isAlreadyPaid(latest?.status)) {
            throw settlementError;
          }

          console.log(
            "[Casaku Status] Transaction already settled by another process:",
            transaction.orderId
          );

          await syncSupabaseStatus(
            transaction.orderId,
            "success"
          );
        }
      } else {
        await syncSupabaseStatus(
          transaction.orderId,
          "success"
        );
      }
    }

    // 8. UPDATE CANCEL / EXPIRED / PENDING

    if (
      casakuStatus === "cancel" ||
      casakuStatus === "expired"
    ) {
      if (!isAlreadyPaid(transaction.status)) {
        const failedStatus = internalStatus(casakuStatus);

        const patch: Record<string, unknown> = {
          status: failedStatus,
          paymentProvider: "casaku",
          updatedAt: new Date().toISOString(),
        };

        if (casakuStatus === "expired" && expiredAt) {
          patch.expiresAt = expiredAt;
        }

        await sanityClient
          .patch(transaction._id)
          .ifRevisionId(transaction._rev)
          .set(patch)
          .commit();

        await syncSupabaseStatus(
          transaction.orderId,
          failedStatus
        );
      }
    }

    // 9. RESPONSE TO FRONTEND

    return jsonResponse({
      success: true,
      transactionId,
      orderId: transaction.orderId || null,

      // Status asli dari Casaku.
      status: casakuStatus,

      // Status internal BMA.
      paymentStatus: internalStatus(casakuStatus),

      paidAt,
      expiredAt,

      amount:
        expectedAmount ||
        returnedAmount ||
        null,

      message:
        casakuStatus === "paid"
          ? "Pembayaran berhasil dikonfirmasi."
          : casakuStatus === "pending"
            ? "Pembayaran masih menunggu."
            : casakuStatus === "expired"
              ? "Transaksi telah kedaluwarsa."
              : "Transaksi dibatalkan.",
    });
  } catch (error) {
    console.error(
      "[Casaku Status] Critical error:",
      error
    );

    const message =
      error instanceof Error
        ? error.name === "AbortError"
          ? "Koneksi ke Casaku timeout."
          : error.message
        : "Terjadi kesalahan internal.";

    return jsonResponse({
      success: false,
      code: "STATUS_CHECK_FAILED",
      message,
    }, 500);
  }
}
