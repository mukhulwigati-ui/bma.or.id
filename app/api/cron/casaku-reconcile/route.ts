import { NextRequest, NextResponse } from "next/server";
import { reconcilePendingCasakuDonations } from "@/lib/payments/casaku-settlement";

// ============================================================================
// NEXT.JS CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";
export const maxDuration = 60; // Diperpanjang hingga 60 detik agar aman jika memproses banyak transaksi

// Dinaikkan dari 10 menjadi 25 transaksi agar cron lebih agresif memeriksa status pending
const BATCH_LIMIT = 25;

// ============================================================================
// AUTHENTICATION
// ============================================================================

function isAuthorized(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;

  // Jika CRON_SECRET tidak diset di env, izinkan akses (atau tolak jika ingin super ketat)
  if (!cronSecret) {
    console.warn(
      "[CASAKU CRON] Peringatan: CRON_SECRET belum diatur di environment variable."
    );
    return true; 
  }

  const authorization = request.headers.get("authorization");
  const urlParams = request.nextUrl.searchParams;
  const secretParam = urlParams.get("secret");

  // Mendukung Bearer Token (standar Vercel) atau query parameter ?secret=... (untuk cron-job.org)
  return (
    authorization === `Bearer ${cronSecret}` ||
    secretParam === cronSecret
  );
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
      console.warn("[CASAKU CRON] Akses ditolak: Unauthorized request.");
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized - Secret token tidak valid.",
        },
        {
          status: 401,
        }
      );
    }

    console.log(
      "[CASAKU CRON] Memulai pemeriksaan batch transaksi pending..."
    );

    // --------------------------------------------------------
    // 2. Periksa transaksi pending Casaku
    // --------------------------------------------------------

    const result = await reconcilePendingCasakuDonations(
      BATCH_LIMIT
    );

    // --------------------------------------------------------
    // 3. Catat hasil pemeriksaan di log server
    // --------------------------------------------------------

    console.log("[CASAKU CRON] Pemeriksaan selesai:", {
      checked: result.checked,
      paid: result.paid,
      pending: result.pending,
      failed: result.failed,
      errors: result.errors,
    });

    // --------------------------------------------------------
    // 4. Kirim hasil sukses dengan header no-store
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
        results: result.results || [],
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan yang tidak diketahui.";

    console.error(
      "[CASAKU CRON] Reconciliation gagal secara fatal:",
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