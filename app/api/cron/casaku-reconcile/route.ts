
import { NextRequest, NextResponse } from "next/server";

import {
  reconcilePendingCasakuDonations,
} from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT.JS CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// Maksimal transaksi yang diperiksa setiap Cron berjalan.
const BATCH_LIMIT = 10;

// ============================================================================
// AUTHENTICATION
// ============================================================================

function isAuthorized(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;

  // Jangan izinkan akses publik jika CRON_SECRET belum diatur.
  if (!cronSecret) {
    console.error(
      "[CASAKU CRON] Environment variable CRON_SECRET belum diatur."
    );

    return false;
  }

  const authorization = request.headers.get("authorization");

  return authorization === `Bearer ${cronSecret}`;
}

// ============================================================================
// GET - CRON RECONCILIATION
// ============================================================================

export async function GET(request: NextRequest) {
  try {
    // --------------------------------------------------------
    // 1. Validasi akses Cron
    // --------------------------------------------------------

    if (!isAuthorized(request)) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    console.log(
      "[CASAKU CRON] Memulai pemeriksaan transaksi pending..."
    );

    // --------------------------------------------------------
    // 2. Periksa transaksi pending Casaku
    // --------------------------------------------------------

    const result = await reconcilePendingCasakuDonations(
      BATCH_LIMIT
    );

    // --------------------------------------------------------
    // 3. Catat hasil pemeriksaan
    // --------------------------------------------------------

    console.log("[CASAKU CRON] Pemeriksaan selesai:", {
      checked: result.checked,
      paid: result.paid,
      pending: result.pending,
      failed: result.failed,
      errors: result.errors,
    });

    // --------------------------------------------------------
    // 4. Kirim hasil
    // --------------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: "Casaku reconciliation selesai.",
        timestamp: new Date().toISOString(),
        summary: {
          checked: result.checked,
          paid: result.paid,
          pending: result.pending,
          failed: result.failed,
          errors: result.errors,
        },
        results: result.results,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan yang tidak diketahui.";

    console.error(
      "[CASAKU CRON] Reconciliation gagal:",
      message
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal memeriksa transaksi Casaku.",
        error: message,
        timestamp: new Date().toISOString(),
      },
      {
        status: 500,
      }
    );
  }
}
