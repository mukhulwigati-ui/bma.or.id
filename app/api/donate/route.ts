import { NextResponse } from "next/server";
import { createClient as createSanityClient } from "@sanity/client";
import {
  createClient as createSupabaseAdminClient,
} from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { resolveReferral } from "@/lib/fundraiser/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { newDonationStorageFields } from "@/lib/private-storage-stage2";
import {issuePaymentCapability} from "@/lib/payment-authority";
import {isCanonicalPaymentRequest} from "@/lib/payment-host";

// ============================================================================
// NEXT CONFIG
// ============================================================================

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

// ============================================================================
// CONFIG BMA
// ============================================================================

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
// SANITY CONFIG
// ============================================================================

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim() ||
  "im4qx3kd";

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() ||
  "production";

const SANITY_API_TOKEN =
  process.env.SANITY_API_TOKEN?.trim();

const sanityClient = createSanityClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  useCdn: false,
  apiVersion: "2024-01-01",
  token: SANITY_API_TOKEN,
});

// ============================================================================
// SUPABASE CONFIG
// ============================================================================

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      )
    : null;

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
  status?: unknown;
  createdAt?: string;
  expiredAt?: string;
  expiresAt?: string;
  message?: string;
  [key: string]: unknown;
}

interface CasakuGenerateResponse {
  status?: unknown;
  success?: boolean;
  message?: string;
  data?: CasakuGenerateData | null;
  transactionId?: string;
  amount?: number | string;
  totalAmount?: number | string;
  qr_string?: string;
  qrString?: string;
  createdAt?: string;
  expiredAt?: string;
  expiresAt?: string;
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

interface SupabaseUserContext {
  userId: string | null;
  userEmail: string | null;
  authenticatedClient: any | null;
}

// ============================================================================
// GENERAL HELPERS
// ============================================================================

function cleanAmountValue(value: unknown): number {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : 0;
  }

  const cleaned = String(value ?? "").replace(/[^0-9]/g, "");
  const amount = Number(cleaned);

  return Number.isSafeInteger(amount) ? amount : 0;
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

// ============================================================================
// ENVIRONMENT VALIDATION
// ============================================================================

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

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Konfigurasi Supabase URL atau ANON KEY belum lengkap."
    );
  }

  return {
    licenseKey,
    qrisId,
  };
}

// ============================================================================
// CASAKU ERROR HELPER
// ============================================================================

function getCasakuErrorMessage(
  json: CasakuGenerateResponse | null,
  rawText: string
): string {
  if (json?.message) {
    return cleanText(json.message, 500);
  }

  if (
    json?.data &&
    typeof json.data === "object" &&
    json.data.message
  ) {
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
          packageIds: CASAKU_PACKAGE_IDS,
          expiredInMinutes: CASAKU_EXPIRED_MINUTES,
          qrType: "dynamic",
          paymentMethod: "qris",
          useQris: true,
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
      console.error(
        "[BMA CASAKU] Respons bukan JSON:",
        rawText.slice(0, 1000)
      );

      throw new Error(
        "Respons Casaku bukan JSON yang valid."
      );
    }

    if (!response.ok) {
      console.error("[BMA CASAKU] API error:", {
        status: response.status,
        body: rawText.slice(0, 1000),
      });

      throw new Error(
        getCasakuErrorMessage(json, rawText)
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
      json.data &&
      typeof json.data === "object"
        ? json.data
        : {
            transactionId: json.transactionId,
            amount: json.amount,
            totalAmount: json.totalAmount,
            qr_string: json.qr_string,
            qrString: json.qrString,
            status: json.status,
            createdAt: json.createdAt,
            expiredAt: json.expiredAt,
            expiresAt: json.expiresAt,
            message: json.message,
          };

    const transactionId = cleanText(
      data.transactionId,
      200
    );

    const qrString = cleanText(
      data.qr_string || data.qrString,
      10_000
    );

    const returnedAmount = cleanAmountValue(
      data.totalAmount ??
        data.amount ??
        amount
    );

    const totalAmount =
      returnedAmount > 0
        ? returnedAmount
        : amount;

    if (!transactionId) {
      throw new Error(
        "Casaku tidak mengembalikan transactionId."
      );
    }

    if (!qrString) {
      throw new Error(
        "Casaku tidak mengembalikan QRIS."
      );
    }

    return {
      transactionId,
      qrString,
      totalAmount,
      status: "pending",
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
// GET AUTHENTICATED SUPABASE USER
// ============================================================================

async function getSupabaseUser(): Promise<SupabaseUserContext> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Konfigurasi Supabase belum lengkap."
    );
  }

  const cookieStore = await cookies();

  const authenticatedClient = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(
              ({ name, value, options }) => {
                cookieStore.set(
                  name,
                  value,
                  options
                );
              }
            );
          } catch {}
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await authenticatedClient.auth.getUser();

  return {
    userId: user?.id || null,
    userEmail: user?.email || null,
    authenticatedClient: user
      ? authenticatedClient
      : null,
  };
}

// ============================================================================
// INSERT DONATION INTO SUPABASE (DENGAN EMAIL FALLBACK & SAFE COLUMN INSERT)
// ============================================================================

async function insertSupabaseDonation({
  userId,
  authenticatedClient,
  donorName,
  programTitle,
  category,
  amount,
  orderId,
  casakuTransactionId,
  donorEmail,
}: {
  userId: string | null;
  authenticatedClient: any;
  donorName: string;
  programTitle: string;
  category: string;
  amount: number;
  orderId: string;
  casakuTransactionId: string;
  donorEmail?: string | null;
}): Promise<string | null> {
  let resolvedUserId = userId;

  // Fallback: Jika userId kosong tapi donatur mengisi email, cari ID-nya via Admin API
  if (!resolvedUserId && donorEmail && supabaseAdmin) {
    try {
      // listUsers() hanya mengembalikan 50 user per halaman; telusuri semua halaman.
      let matchedUser: { id: string } | undefined;

      for (let page = 1; page <= 50 && !matchedUser; page++) {
        const { data: pageData, error: pageError } =
          await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });

        if (pageError) throw pageError;

        const users = pageData?.users ?? [];

        matchedUser = users.find(
          (u) => u.email?.toLowerCase() === donorEmail.toLowerCase()
        );

        if (users.length < 200) break;
      }
      if (matchedUser) {
        resolvedUserId = matchedUser.id;
      }
    } catch (err) {
      console.warn("[BMA SUPABASE] Gagal mencocokkan email:", err);
    }
  }

  const databaseClient =
    supabaseAdmin || authenticatedClient;

  if (!databaseClient) {
    throw new Error("Supabase client tidak tersedia (cek SUPABASE_SERVICE_ROLE_KEY).");
  }

  const basePayload: Record<string, any> = {
    user_id: resolvedUserId || null,
    donor_name: donorName,
    program_name: programTitle,
    category,
    amount,
    status: "pending",
    payment_url: casakuTransactionId || "",
  };

  // Coba insert dengan invoice_id terlebih dahulu
  let { error } = await databaseClient
    .from("donations")
    .insert({ ...basePayload, invoice_id: orderId });

  // Jika gagal karena kolom invoice_id tidak ada, coba gunakan order_id
  if (error && error.message.includes("invoice_id")) {
    const retryOrder = await databaseClient
      .from("donations")
      .insert({ ...basePayload, order_id: orderId });
    error = retryOrder.error;
  }

  // Jika masih gagal, gunakan kolom standar dasar
  if (error && error.message.includes("order_id")) {
    const retryBase = await databaseClient
      .from("donations")
      .insert(basePayload);
    error = retryBase.error;
  }

  if (error) {
    console.error(
      "[BMA SUPABASE] Gagal menyimpan donasi:",
      error.message
    );

    throw new Error(
      `Gagal mencatat riwayat donasi ke Supabase: ${error.message}`
    );
  }

  return resolvedUserId;
}

// ============================================================================
// ROLLBACK SANITY
// ============================================================================

async function rollbackSanityTransaction(
  sanityId: string
): Promise<void> {
  try {
    await sanityClient.delete(sanityId);
  } catch (error) {
    console.error(
      "[BMA SANITY] Gagal rollback transaksi:",
      error
    );
  }
}

// ============================================================================
// POST /api/donate
// ============================================================================

export async function POST(request: Request) {
  let createdSanityId: string | null = null;

  try {
    const storageFields=newDonationStorageFields();
    if(storageFields._id&&!isCanonicalPaymentRequest(request.url,process.env.NEXT_PUBLIC_SITE_URL)) return jsonResponse({success:false,message:"Silakan buka halaman program di www.bma.or.id sebelum membuat transaksi."},409);
    const {
      licenseKey,
      qrisId,
    } = getRequiredEnvironment();

    let body: DonateRequestBody;

    try {
      const parsed = await request.json();
      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return jsonResponse(
          {
            success: false,
            message: "Payload transaksi tidak valid.",
          },
          400
        );
      }
      body = parsed as DonateRequestBody;
    } catch {
      return jsonResponse(
        {
          success: false,
          message: "Payload transaksi tidak valid.",
        },
        400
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

    const cleanAmount = cleanAmountValue(amount);

    if (cleanAmount < MIN_DONATION_AMOUNT) {
      return jsonResponse(
        {
          success: false,
          message: "Nominal donasi minimal Rp1.000.",
        },
        400
      );
    }

    if (cleanAmount > MAX_DONATION_AMOUNT) {
      return jsonResponse(
        {
          success: false,
          message:
            "Nominal transaksi QRIS maksimal Rp10.000.000.",
        },
        400
      );
    }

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

    // Kode referral (?ref=budi) diterjemahkan ke nomor fundraiser.
    let normalizedFundraiserPhone = "";

    try {
      normalizedFundraiserPhone = await resolveReferral(
        request,
        fundraiserPhone,
        normalizedPhone
      );
    } catch (referralError) {
      console.error(
        "[BMA] Gagal membaca referral:",
        referralError
      );
    }

    const normalizedSlug =
      cleanText(slug, 300);

    if (normalizedPhone.length < 9) {
      return jsonResponse(
        {
          success: false,
          message:
            "Nomor WhatsApp wajib diisi dengan benar.",
        },
        400
      );
    }

    if (!normalizedProgramId) {
      return jsonResponse(
        {
          success: false,
          message: "Program donasi tidak ditemukan.",
        },
        400
      );
    }

    const orderId = generateOrderId();
    const capability=storageFields._id?await issuePaymentCapability(orderId):{};

    const {
      userId,
      userEmail,
      authenticatedClient,
    } = await getSupabaseUser();

    const activeEmail = normalizedEmail || userEmail;

    const casaku = await createCasakuTransaction({
      licenseKey,
      qrisId,
      amount: cleanAmount,
    });

    const paymentAmount = casaku.totalAmount;

    const sanityTransaction = await sanityClient.create({
      ...storageFields,...capability,
      _type: "donationTransaction",
      orderId,
      transactionId: casaku.transactionId,
      casakuTransactionId: casaku.transactionId,
      donorName: normalizedDonorName,
      donorPhone: normalizedPhone,
      donorEmail: activeEmail,
      amount: cleanAmount,
      paymentAmount,
      totalAmount: paymentAmount,
      fundraiserPhone: normalizedFundraiserPhone,
      programName: {
        _type: "reference",
        _ref: normalizedProgramId,
      },
      status: "pending",
      paymentProvider: "casaku",
      gateway: "casaku",
      paymentMethod: "qris",
      qrString: casaku.qrString,
      paymentUrl: "",
      expiresAt: casaku.expiredAt,
      createdAt: new Date().toISOString(),
      campaignSlug: normalizedSlug,
      paymentVerified: false,
    });

    createdSanityId = sanityTransaction._id;

    // ========================================================================
    // SYNC DONATION TO SUPABASE
    // ========================================================================

    let supabaseSynced = false;
    let linkedUserId: string | null = null;

    try {
      linkedUserId = await insertSupabaseDonation({
        userId,
        authenticatedClient,
        donorName: normalizedDonorName,
        programTitle: normalizedProgramTitle,
        category: normalizedCategory,
        amount: cleanAmount,
        orderId,
        casakuTransactionId: casaku.transactionId,
        donorEmail: activeEmail,
      });

      supabaseSynced = true;
    } catch (syncError) {
      await rollbackSanityTransaction(createdSanityId);
      createdSanityId = null;
      throw syncError;
    }

    return jsonResponse(
      {
        success: true,
        site: SITE_NAME,
        siteUrl: SITE_URL,
        provider: "casaku",
        orderId,
        transactionId: casaku.transactionId,
        amount: cleanAmount,
        totalAmount: paymentAmount,
        paymentAmount,
        qrString: casaku.qrString,
        status: "pending",
        expiredAt: casaku.expiredAt,
        expiredInMinutes: CASAKU_EXPIRED_MINUTES,
        donorAccountLinked: Boolean(linkedUserId),
        supabaseSynced,
        message: linkedUserId
          ? "Transaksi berhasil dibuat dan dicatat pada akun donatur."
          : "Transaksi berhasil dibuat sebagai donasi tamu.",
      },
      200
    );
  } catch (error) {
    console.error(
      `[BMA] Error API /api/donate (${SITE_NAME}):`,
      error
    );

    if (createdSanityId) {
      await rollbackSanityTransaction(createdSanityId);
    }

    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan sistem.";

    return jsonResponse(
      {
        success: false,
        message,
        transactionId: null,
      },
      500
    );
  }
}