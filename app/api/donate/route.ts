
// app/api/donate/route.ts

import { NextResponse } from "next/server";
import { createClient } from "@sanity/client";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

// ============================================================================
// CONFIG BMA
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const SITE_NAME = "BMA";
const SITE_URL = "https://www.bma.or.id";

const CASAKU_API_BASE_URL = "https://api.casaku.id";
const CASAKU_GENERATE_ENDPOINT =
  `${CASAKU_API_BASE_URL}/api/generate/v2/qris`;

const CASAKU_EXPIRED_MINUTES = 15;
const CASAKU_PREFIX = "BMA";
const CASAKU_PACKAGE_IDS = ["id.dana"];

const MIN_DONATION_AMOUNT = 1_000;
const MAX_DONATION_AMOUNT = 10_000_000;

// ============================================================================
// SANITY CLIENT BMA
// ============================================================================

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim() ||
  "im4qx3kd";

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() ||
  "production";

const SANITY_API_TOKEN =
  process.env.SANITY_API_TOKEN?.trim();

const serverClient = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  useCdn: false,
  apiVersion: "2024-01-01",
  token: SANITY_API_TOKEN,
});

// ============================================================================
// TYPES
// ============================================================================

interface DonateRequestBody {
  donorName?: string;
  amount?: number | string;

  programId?: string;
  programTitle?: string;

  phone?: string;
  email?: string;

  fundraiserPhone?: string | null;

  category?: string;
  slug?: string;
}

interface CasakuGenerateData {
  transactionId?: string;

  amount?: number | string;
  totalAmount?: number | string;

  qr_string?: string;
  qrString?: string;

  status?: string;

  createdAt?: string;
  expiredAt?: string;
  expiresAt?: string;

  message?: string;

  [key: string]: unknown;
}

interface CasakuGenerateResponse {
  status?: number | string;
  success?: boolean;
  message?: string;

  data?: CasakuGenerateData;

  transactionId?: string;
  amount?: number | string;
  totalAmount?: number | string;
  qr_string?: string;
  qrString?: string;

  [key: string]: unknown;
}

interface CasakuTransactionResult {
  transactionId: string;
  qrString: string;
  totalAmount: number;
  status: string;
  createdAt: string | null;
  expiredAt: string | null;
}

// ============================================================================
// HELPERS
// ============================================================================

function cleanAmountValue(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? Math.floor(value)
      : 0;
  }

  return (
    Number(
      String(value ?? "").replace(/[^0-9]/g, "")
    ) || 0
  );
}

function cleanText(
  value: unknown,
  maxLength = 255
): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

function normalizePhone(value: unknown): string {
  return String(value ?? "").replace(/[^0-9]/g, "");
}

function generateOrderId(): string {
  return `BMA-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function getRequiredEnvironment() {
  const licenseKey =
    process.env.CASAKU_LICENSE_KEY?.trim();

  const qrisId =
    process.env.CASAKU_QRIS_ID?.trim();

  if (!licenseKey) {
    throw new Error(
      "CASAKU_LICENSE_KEY belum dikonfigurasi."
    );
  }

  if (!qrisId) {
    throw new Error(
      "CASAKU_QRIS_ID belum dikonfigurasi."
    );
  }

  if (!SANITY_API_TOKEN) {
    throw new Error(
      "SANITY_API_TOKEN belum dikonfigurasi."
    );
  }

  return {
    licenseKey,
    qrisId,
  };
}

// ============================================================================
// CASAKU ERROR HANDLER
// ============================================================================

function getCasakuErrorMessage(
  json: CasakuGenerateResponse | null,
  rawText: string
): string {
  if (json?.message) {
    return cleanText(json.message, 500);
  }

  if (json?.data?.message) {
    return cleanText(json.data.message, 500);
  }

  if (rawText) {
    return rawText.slice(0, 500);
  }

  return "Casaku gagal membuat transaksi QRIS.";
}

// ============================================================================
// CREATE CASAKU QRIS TRANSACTION
// ============================================================================

async function createCasakuTransaction({
  licenseKey,
  qrisId,
  amount,
}: {
  licenseKey: string;
  qrisId: string;
  amount: number;
}): Promise<CasakuTransactionResult> {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 20_000);

  try {
    const response = await fetch(
      CASAKU_GENERATE_ENDPOINT,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-license-key": licenseKey,
          Accept: "application/json",
        },

        body: JSON.stringify({
          qr_id: qrisId,

          amount,

          useUniqueCode: true,

          // Sumber pembayaran QRIS BMA.
          packageIds: CASAKU_PACKAGE_IDS,

          expiredInMinutes: CASAKU_EXPIRED_MINUTES,

          qrType: "dynamic",

          paymentMethod: "qris",

          useQris: true,

          // Prefix transaksi untuk BMA.
          prefix: CASAKU_PREFIX,
        }),

        cache: "no-store",

        signal: controller.signal,
      }
    );

    const rawText = await response.text();

    let json: CasakuGenerateResponse | null = null;

    try {
      json = rawText
        ? (JSON.parse(rawText) as CasakuGenerateResponse)
        : null;
    } catch {
      throw new Error(
        "Respons Casaku bukan JSON yang valid."
      );
    }

    if (!response.ok) {
      console.error("Casaku API error BMA:", {
        status: response.status,
        body: rawText.slice(0, 1000),
      });

      throw new Error(
        getCasakuErrorMessage(json, rawText) ||
          `Casaku API gagal dengan HTTP ${response.status}.`
      );
    }

    if (!json) {
      throw new Error(
        "Casaku tidak memberikan respons transaksi."
      );
    }

    if (json.success === false) {
      throw new Error(
        getCasakuErrorMessage(json, rawText)
      );
    }

    const data: CasakuGenerateData =
      json.data && typeof json.data === "object"
        ? json.data
        : json;

    const transactionId = cleanText(
      data.transactionId,
      200
    );

    const qrString = cleanText(
      data.qr_string || data.qrString,
      10_000
    );

    const returnedAmount = Number(
      data.totalAmount ??
        data.amount ??
        amount
    );

    const totalAmount =
      Number.isFinite(returnedAmount) &&
      returnedAmount > 0
        ? Math.round(returnedAmount)
        : amount;

    if (!transactionId) {
      console.error(
        "Respons Casaku tidak memiliki transactionId:",
        json
      );

      throw new Error(
        "Casaku tidak mengembalikan transactionId."
      );
    }

    if (!qrString) {
      console.error(
        "Respons Casaku tidak memiliki QRIS:",
        json
      );

      throw new Error(
        "Casaku tidak mengembalikan QRIS."
      );
    }

    if (totalAmount < amount) {
      throw new Error(
        "Nominal pembayaran Casaku lebih kecil dari nominal donasi."
      );
    }

    return {
      transactionId,
      qrString,
      totalAmount,

      status:
        cleanText(data.status || "pending", 50).toLowerCase() ||
        "pending",

      createdAt:
        cleanText(data.createdAt, 100) || null,

      expiredAt:
        cleanText(
          data.expiredAt || data.expiresAt,
          100
        ) || null,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      throw new Error(
        "Koneksi ke Casaku timeout. Silakan coba kembali."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// SUPABASE USER
// ============================================================================

async function getSupabaseUser() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      userId: null as string | null,
      supabase: null,
    };
  }

  try {
    const cookieStore = await cookies();

    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },

          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(
                ({ name, value, options }) => {
                  cookieStore.set(name, value, options);
                }
              );
            } catch {
              // Tidak semua konteks Next.js
              // mengizinkan perubahan cookie.
            }
          },
        },
      }
    );

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      console.warn(
        "Supabase getUser error:",
        error.message
      );
    }

    return {
      userId: user?.id || null,
      supabase,
    };
  } catch (error) {
    console.warn(
      "Gagal membaca user Supabase:",
      error
    );

    return {
      userId: null as string | null,
      supabase: null,
    };
  }
}

// ============================================================================
// POST /api/donate
// ============================================================================

export async function POST(request: Request) {
  let createdSanityId: string | null = null;

  try {
    // ------------------------------------------------------------------------
    // 1. VALIDASI ENVIRONMENT
    // ------------------------------------------------------------------------

    const {
      licenseKey,
      qrisId,
    } = getRequiredEnvironment();

    // ------------------------------------------------------------------------
    // 2. BACA REQUEST
    // ------------------------------------------------------------------------

    let body: DonateRequestBody;

    try {
      body = (await request.json()) as DonateRequestBody;
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Payload transaksi tidak valid.",
        },
        { status: 400 }
      );
    }

    const {
      donorName,
      amount,
      programId,
      phone,
      email,
      fundraiserPhone,
      programTitle,
      category,
      slug,
    } = body;

    // ------------------------------------------------------------------------
    // 3. VALIDASI NOMINAL
    // ------------------------------------------------------------------------

    const cleanAmount = cleanAmountValue(amount);

    if (cleanAmount < MIN_DONATION_AMOUNT) {
      return NextResponse.json(
        {
          success: false,
          message: "Nominal donasi minimal Rp1.000.",
        },
        { status: 400 }
      );
    }

    if (cleanAmount > MAX_DONATION_AMOUNT) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Nominal transaksi QRIS maksimal Rp10.000.000.",
        },
        { status: 400 }
      );
    }

    // ------------------------------------------------------------------------
    // 4. NORMALISASI DATA DONATUR
    // ------------------------------------------------------------------------

    const normalizedDonorName =
      cleanText(donorName, 150) || "Hamba Allah";

    const normalizedPhone =
      normalizePhone(phone);

    const normalizedEmail =
      cleanText(email, 200);

    const normalizedProgramId =
      cleanText(programId, 200);

    const normalizedProgramTitle =
      cleanText(programTitle, 200) || "Donasi Umum";

    const normalizedCategory =
      cleanText(category, 100) || "Kemanusiaan";

    const normalizedFundraiserPhone =
      normalizePhone(fundraiserPhone);

    const normalizedSlug =
      cleanText(slug, 300);

    if (normalizedPhone.length < 9) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Nomor WhatsApp wajib diisi dengan benar.",
        },
        { status: 400 }
      );
    }

    if (!normalizedProgramId) {
      return NextResponse.json(
        {
          success: false,
          message: "Program donasi tidak ditemukan.",
        },
        { status: 400 }
      );
    }

    // ------------------------------------------------------------------------
    // 5. ORDER ID INTERNAL BMA
    // ------------------------------------------------------------------------

    const orderId = generateOrderId();

    // ------------------------------------------------------------------------
    // 6. USER SUPABASE JIKA LOGIN
    // ------------------------------------------------------------------------

    const {
      userId,
      supabase,
    } = await getSupabaseUser();

    // ------------------------------------------------------------------------
    // 7. GENERATE QRIS CASAKU
    // ------------------------------------------------------------------------

    const casaku = await createCasakuTransaction({
      licenseKey,
      qrisId,
      amount: cleanAmount,
    });

    const paymentAmount = casaku.totalAmount;

    // ------------------------------------------------------------------------
    // 8. SIMPAN TRANSAKSI UTAMA KE SANITY BMA
    // ------------------------------------------------------------------------

    const sanityTransaction = await serverClient.create({
      _type: "donationTransaction",

      // ID internal BMA.
      orderId,

      // ID transaksi dari Casaku.
      transactionId: casaku.transactionId,

      donorName: normalizedDonorName,

      donorPhone: normalizedPhone,

      donorEmail: normalizedEmail,

      // Nominal donasi asli.
      amount: cleanAmount,

      // Nominal yang harus dibayar melalui QRIS.
      paymentAmount,

      fundraiserPhone: normalizedFundraiserPhone,

      programName: {
        _type: "reference",
        _ref: normalizedProgramId,
      },

      status: "pending",

      paymentProvider: "casaku",

      paymentMethod: "qris",

      qrString: casaku.qrString,

      paymentUrl: "",

      expiresAt: casaku.expiredAt,

      createdAt: new Date().toISOString(),

      campaignSlug: normalizedSlug,
    });

    createdSanityId = sanityTransaction._id;

    // ------------------------------------------------------------------------
    // 9. SINKRONISASI SUPABASE
    // ------------------------------------------------------------------------

    if (supabase) {
      try {
        const { error: supabaseError } =
          await supabase
            .from("donations")
            .insert([
              {
                user_id: userId,

                donor_name: normalizedDonorName,

                program_name: normalizedProgramTitle,

                category: normalizedCategory,

                amount: cleanAmount,

                status: "pending",

                payment_url: "",

                invoice_id: orderId,
              },
            ]);

        if (supabaseError) {
          console.warn(
            "Supabase BMA gagal mencatat transaksi:",
            supabaseError.message
          );
        }
      } catch (error) {
        console.warn(
          "Error sinkronisasi Supabase BMA:",
          error
        );
      }
    }

    // ------------------------------------------------------------------------
    // 10. RESPONSE KE FRONTEND BMA
    // ------------------------------------------------------------------------

    return NextResponse.json(
      {
        success: true,

        site: SITE_NAME,

        provider: "casaku",

        orderId,

        transactionId: casaku.transactionId,

        amount: cleanAmount,

        totalAmount: paymentAmount,

        qrString: casaku.qrString,

        status: casaku.status || "pending",

        expiredAt: casaku.expiredAt,

        expiredInMinutes: CASAKU_EXPIRED_MINUTES,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error(
      `Error API /api/donate (${SITE_NAME}):`,
      error
    );

    if (createdSanityId) {
      console.error(
        "Transaksi BMA sudah tersimpan di Sanity:",
        createdSanityId
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan sistem.";

    return NextResponse.json(
      {
        success: false,
        message,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
