import { readPrayerSubmission, saveDonationWithPrivatePrayer } from '@/lib/private-donor-prayer';
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { resolveReferral } from '@/lib/fundraiser/server';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';
export const maxDuration = 60;

// ============================================================
// KONFIGURASI UTAMA
// ============================================================

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.bma.or.id'
).replace(/\/+$/, '');

const CASAKU_API_URL = 'https://api.casaku.id';

const CASAKU_LICENSE_KEY =
  process.env.CASAKU_LICENSE_KEY?.trim() || '';

const CASAKU_QRIS_ID =
  process.env.CASAKU_QRIS_ID?.trim() || '';

const CASAKU_PACKAGE_IDS = (
  process.env.CASAKU_PACKAGE_IDS || 'id.dana'
)
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

// ============================================================
// REKENING BANK CASAKU & MANUAL FALLBACK
// ============================================================

const CASAKU_BANK_ACCOUNTS = {
  bri: {
    accountId:
      process.env.CASAKU_BRI_ACCOUNT_ID?.trim() ||
      'f973cc9c-43c3-45be-8f5e-467aabaa5ba2',
    bankName: 'BRI',
    accountNumber: '002201028443533',
    accountName: 'Baitul Maal Al Muttaqin',
  },

  bsi: {
    accountId:
      process.env.CASAKU_BSI_ACCOUNT_ID?.trim() ||
      'fd26cd98-72fc-4cc7-bcda-b02a76777868',
    bankName: 'BSI',
    accountNumber: '7120202043',
    accountName: 'Baitul Maal Al Muttaqin',
  },
} as const;

type BankProvider = keyof typeof CASAKU_BANK_ACCOUNTS;
type PaymentMethod = 'qris' | 'ewallet';
type AnyRecord = Record<string, unknown>;

type ProgramDocument = {
  _id: string;
  title: string;
  category?: string;
  slug: {
    current: string;
  };
};

type CasakuTransaction = {
  transactionId: string;
  qrString: string;
  totalAmount: number;
  expiredAt: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  paymentReference: string;
  paymentInstruction: string;
};

// ============================================================
// SANITY CONFIGURATION
// ============================================================

const SANITY_WRITE_TOKEN =
  process.env.SANITY_API_WRITE_TOKEN?.trim() ||
  process.env.SANITY_API_TOKEN?.trim() ||
  '';

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim() || 'im4qx3kd';

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || 'production';

const sanityClient = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: '2026-09-24',
  useCdn: false,
  token: SANITY_WRITE_TOKEN,
});

// ============================================================
// SUPABASE CONFIGURATION
// ============================================================

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';

const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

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

// ============================================================
// ERROR CASAKU
// ============================================================

class CasakuApiError extends Error {
  httpStatus: number;

  constructor(message: string, httpStatus = 502) {
    super(message);
    this.name = 'CasakuApiError';
    this.httpStatus = httpStatus;
  }
}

// ============================================================
// HELPER OBJECT & STRING
// ============================================================

function asRecord(value: unknown): AnyRecord | null {
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    return value as AnyRecord;
  }
  return null;
}

function cleanString(
  value: unknown,
  fallback = ''
): string {
  if (typeof value === 'string') {
    return value.trim() || fallback;
  }
  if (
    typeof value === 'number' &&
    Number.isFinite(value)
  ) {
    return String(value);
  }
  return fallback;
}

function firstString(
  source: AnyRecord,
  keys: string[]
): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return '';
}

function cleanNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0
      ? value
      : 0;
  }
  if (typeof value === 'string') {
    const normalized = value.replace(/[^0-9]/g, '');
    const parsed = Number(normalized);
    return Number.isSafeInteger(parsed) && parsed >= 0
      ? parsed
      : 0;
  }
  return 0;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  const record = asRecord(error);
  return cleanString(
    record?.message,
    'Terjadi kesalahan pada layanan pembayaran.'
  );
}

function getCasakuErrorMessage(data: unknown): string {
  const root = asRecord(data);
  if (!root) return '';

  const directMessage = firstString(root, [
    'message',
    'error',
    'detail',
    'description',
    'error_description',
  ]);
  if (directMessage) return directMessage;

  const nestedData =
    asRecord(root.data) ||
    asRecord(root.result);

  if (nestedData) {
    const nestedMessage = firstString(nestedData, [
      'message',
      'error',
      'detail',
      'description',
    ]);
    if (nestedMessage) return nestedMessage;
  }

  const nestedError = asRecord(root.error);
  if (nestedError) {
    return firstString(nestedError, [
      'message',
      'detail',
      'description',
    ]);
  }

  return '';
}

function cleanPhoneNumber(value: unknown): string {
  return String(value ?? '').replace(/[^0-9]/g, '');
}

// ============================================================
// SUPABASE AUTH & INSERT HELPER
// ============================================================

async function getSupabaseUserContext() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return {
      userId: null,
      userEmail: null,
      authenticatedClient: null,
    };
  }

  try {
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
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {}
          },
        },
      }
    );

    const {
      data: { user },
    } = await authenticatedClient.auth.getUser();

    return {
      userId: user?.id || null,
      userEmail: user?.email || null,
      authenticatedClient: user ? authenticatedClient : null,
    };
  } catch (err) {
    console.warn('[BMA Checkout] Gagal membaca sesi Supabase:', getErrorMessage(err));
    return {
      userId: null,
      userEmail: null,
      authenticatedClient: null,
    };
  }
}

async function syncDonationToSupabase({
  userId,
  authenticatedClient,
  donorName,
  donorEmail,
  programTitle,
  category,
  amount,
  orderId,
  paymentUrl,
}: {
  userId: string | null;
  authenticatedClient: any;
  donorName: string;
  donorEmail: string | null;
  programTitle: string;
  category: string;
  amount: number;
  orderId: string;
  paymentUrl: string;
}): Promise<{ synced: boolean; linkedUserId: string | null; error?: string }> {
  let resolvedUserId = userId;

  // Fallback: Cari user berdasarkan email jika sesi cookie tidak terbaca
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
      console.warn('[BMA Checkout] Gagal mencocokkan email user Supabase:', getErrorMessage(err));
    }
  }

  const databaseClient = supabaseAdmin || authenticatedClient;

  if (!databaseClient) {
    const msg = 'Supabase client tidak tersedia (cek SUPABASE_SERVICE_ROLE_KEY).';
    console.error('[BMA Checkout]', msg);
    return { synced: false, linkedUserId: resolvedUserId, error: msg };
  }

  const basePayload: Record<string, unknown> = {
    user_id: resolvedUserId || null,
    donor_name: donorName,
    program_name: programTitle,
    category,
    amount,
    status: 'pending',
    payment_url: paymentUrl,
  };

  // Coba insert dengan invoice_id terlebih dahulu
  let { error } = await databaseClient
    .from('donations')
    .insert({ ...basePayload, invoice_id: orderId });

  // Fallback jika kolom invoice_id tidak ada, coba order_id
  if (error && error.message.includes('invoice_id')) {
    const retryOrder = await databaseClient
      .from('donations')
      .insert({ ...basePayload, order_id: orderId });
    error = retryOrder.error;
  }

  // Fallback jika kolom order_id juga tidak ada, gunakan kolom dasar
  if (error && error.message.includes('order_id')) {
    const retryBase = await databaseClient
      .from('donations')
      .insert(basePayload);
    error = retryBase.error;
  }

  if (error) {
    console.error('[BMA Checkout] Gagal insert ke Supabase:', {
      orderId,
      message: error.message,
    });
    return { synced: false, linkedUserId: resolvedUserId, error: error.message };
  }

  return { synced: true, linkedUserId: resolvedUserId };
}

// ============================================================
// INVOICE GENERATOR
// ============================================================

function buildInvoicePrefix(slug: string): string {
  const normalized = slug
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-');

  const prefixes = [
    'BERAS',
    'ZAKAT',
    'YATIM',
    'DHUAFA',
    'WAKAF',
    'SUBUH',
    'FIDYAH',
    'MUALAF',
  ];

  for (const prefix of prefixes) {
    if (normalized.includes(prefix)) {
      return prefix;
    }
  }

  return 'DONASI';
}

function generateOrderId(slug: string): string {
  const random = randomBytes(5)
    .toString('hex')
    .toUpperCase();

  return (
    `INV-BMA-${buildInvoicePrefix(slug)}-` +
    `${Date.now()}-${random}`
  );
}

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    },
  });
}

// ============================================================
// NORMALISASI METODE & BANK
// ============================================================

function normalizePaymentMethod(
  value: unknown
): PaymentMethod | null {
  const method = cleanString(value).toLowerCase();
  if (method === 'qris') return 'qris';
  if (['ewallet', 'bank', 'bank_transfer'].includes(method)) {
    return 'ewallet';
  }
  return null;
}

function normalizeBankProvider(
  value: unknown
): BankProvider | null {
  const provider = cleanString(value).toLowerCase();
  if (provider === 'bri') return 'bri';
  if (provider === 'bsi') return 'bsi';
  return null;
}

// ============================================================
// NORMALISASI RESPONS CASAKU
// ============================================================

function normalizeCasakuResponse(
  response: unknown,
  amount: number,
  bankProvider: BankProvider | null
): CasakuTransaction | null {
  const root = asRecord(response);
  if (!root) return null;

  const data =
    asRecord(root.data) ||
    asRecord(root.result) ||
    root;

  const account =
    asRecord(data.account) ||
    asRecord(data.bankAccount) ||
    asRecord(data.bank_account) ||
    {};

  const payment =
    asRecord(data.payment) ||
    asRecord(data.paymentDetails) ||
    asRecord(data.payment_details) ||
    {};

  const transactionId = firstString(data, [
    'transactionId',
    'transaction_id',
    'txnId',
    'txn_id',
    'id',
  ]);

  const qrString =
    firstString(data, [
      'qr_string',
      'qrString',
      'qr_code',
      'qrCode',
      'qr_content',
      'qrContent',
    ]) ||
    firstString(payment, [
      'qr_string',
      'qrString',
      'qr_code',
      'qrCode',
      'qr_content',
      'qrContent',
    ]);

  const returnedTotalAmount = cleanNumber(
    data.totalAmount ??
    data.total_amount ??
    data.finalAmount ??
    data.final_amount ??
    data.paymentAmount ??
    data.payment_amount ??
    payment.totalAmount ??
    payment.total_amount
  );

  const configuredBank = bankProvider
    ? CASAKU_BANK_ACCOUNTS[bankProvider]
    : null;

  const accountNumber =
    firstString(data, [
      'account_number',
      'accountNumber',
      'bank_account_number',
      'bankAccountNumber',
      'destination_account',
    ]) ||
    firstString(account, [
      'account_number',
      'accountNumber',
      'number',
    ]) ||
    firstString(payment, [
      'account_number',
      'accountNumber',
    ]);

  const accountName =
    firstString(data, [
      'account_name',
      'accountName',
      'bank_account_name',
      'bankAccountName',
      'destination_name',
    ]) ||
    firstString(account, [
      'account_name',
      'accountName',
      'name',
    ]);

  const bankName =
    firstString(data, [
      'bank_name',
      'bankName',
      'provider_name',
      'providerName',
    ]) ||
    firstString(account, [
      'bank_name',
      'bankName',
      'name',
    ]);

  const paymentReference =
    firstString(data, [
      'reference',
      'reference_number',
      'referenceNumber',
      'payment_code',
      'paymentCode',
      'virtual_account',
      'virtualAccount',
    ]) ||
    firstString(payment, [
      'reference',
      'reference_number',
      'payment_code',
      'virtual_account',
    ]);

  const paymentInstruction =
    firstString(data, [
      'payment_instruction',
      'paymentInstruction',
      'instruction',
      'instructions',
    ]) ||
    firstString(payment, [
      'payment_instruction',
      'paymentInstruction',
      'instruction',
      'instructions',
    ]);

  return {
    transactionId,
    qrString,
    totalAmount: returnedTotalAmount || amount,
    expiredAt: firstString(data, [
      'expiredAt',
      'expired_at',
      'expiryTime',
      'expiry_time',
    ]),
    accountNumber:
      accountNumber || configuredBank?.accountNumber || '',
    accountName:
      accountName || configuredBank?.accountName || '',
    bankName:
      bankName || configuredBank?.bankName || '',
    paymentReference,
    paymentInstruction,
  };
}

// ============================================================
// REQUEST KE CASAKU
// ============================================================

async function generateCasakuTransaction(
  payload: Record<string, unknown>
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(
      `${CASAKU_API_URL}/api/generate/v2/qris`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-license-key': CASAKU_LICENSE_KEY,
        },
        body: JSON.stringify(payload),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch (error) {
    const message = getErrorMessage(error);

    if (
      message.toLowerCase().includes('timeout') ||
      message.toLowerCase().includes('aborted')
    ) {
      throw new CasakuApiError(
        'Koneksi ke Casaku mengalami timeout.',
        504
      );
    }

    throw new CasakuApiError(
      `Tidak dapat menghubungi server Casaku: ${message}`,
      502
    );
  }

  const responseText = await response.text();
  let responseData: unknown;

  try {
    responseData = responseText
      ? JSON.parse(responseText)
      : {};
  } catch {
    throw new CasakuApiError(
      `Casaku mengirim respons tidak valid (HTTP ${response.status}).`,
      response.status || 502
    );
  }

  const record = asRecord(responseData);

  if (!response.ok) {
    const message =
      getCasakuErrorMessage(responseData) ||
      `Casaku menolak transaksi dengan HTTP ${response.status}.`;

    throw new CasakuApiError(
      `${message} (HTTP ${response.status})`,
      response.status
    );
  }

  const apiStatus = record?.status;
  const apiFailed =
    apiStatus === false ||
    (typeof apiStatus === 'number' && apiStatus >= 400) ||
    (typeof apiStatus === 'string' &&
      ['error', 'failed', 'failure', 'rejected'].includes(
        apiStatus.toLowerCase()
      )) ||
    record?.success === false;

  if (apiFailed) {
    const message =
      getCasakuErrorMessage(responseData) ||
      'Casaku gagal memproses transaksi.';

    throw new CasakuApiError(message, 502);
  }

  return responseData;
}

// ============================================================
// AMBIL DOKUMEN PROGRAM BERDASARKAN SLUG
// ============================================================

async function getProgramBySlug(
  slug: string
): Promise<ProgramDocument | null> {
  const program = await sanityClient.fetch<ProgramDocument | null>(
    `*[
      _type == "program" &&
      slug.current == $slug
    ][0]{
      _id,
      title,
      category,
      slug
    }`,
    { slug }
  );

  return program?._id ? program : null;
}

function buildPaymentUrls(orderId: string) {
  return {
    paymentUrl: `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`,
    returnUrl: `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`,
  };
}

function getExpiryDate(value: string): string {
  const fallbackDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

  if (!value) {
    return fallbackDate.toISOString();
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return fallbackDate.toISOString();
  }

  return parsedDate.toISOString();
}

// ============================================================
// MAIN POST
// ============================================================

export async function POST(request: Request) {
  try {
    // --------------------------------------------------------
    // 1. VALIDASI ENVIRONMENT
    // --------------------------------------------------------

    if (!SANITY_WRITE_TOKEN) {
      return jsonResponse({
        success: false,
        error: 'SANITY_API_WRITE_TOKEN belum dikonfigurasi di Vercel.',
      }, 500);
    }

    // --------------------------------------------------------
    // 2. BACA REQUEST
    // --------------------------------------------------------

    let body: AnyRecord;

    try {
      const parsed: unknown = await request.json();

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        return jsonResponse({
          success: false,
          error: 'Format request checkout tidak valid.',
        }, 400);
      }

      body = parsed as AnyRecord;
    } catch {
      return jsonResponse({
        success: false,
        error: 'Request checkout tidak valid.',
      }, 400);
    }

    // --------------------------------------------------------
    // 3. DATA DONATUR
    // --------------------------------------------------------

    const {text: prayer, error: prayerWarning} = readPrayerSubmission(body);
    if (prayerWarning) {
      return jsonResponse({success:false,error:prayerWarning},400);
    }
    const slug = cleanString(body.slug);

    const donorName = cleanString(
      body.donorName || body.name,
      'Hamba Allah'
    ).slice(0, 120);

    const donorEmail = cleanString(
      body.donorEmail || body.email
    ).slice(0, 200);

    const donorPhone = cleanPhoneNumber(
      body.donorPhone ||
      body.phone ||
      body.whatsapp
    );

    // Link fundraiser memakai KODE referral (mis. ?ref=budi), bukan nomor HP.
    // Mengambil hanya angka dari kode membuat komisi tidak pernah tercatat,
    // jadi kode diterjemahkan ke nomor fundraiser lewat resolveReferral.
    let fundraiserPhone = '';

    try {
      fundraiserPhone = await resolveReferral(
        request,
        body.fundraiserPhone || body.referral,
        donorPhone
      );
    } catch (referralError) {
      console.error(
        '[BMA Checkout] Gagal membaca referral:',
        getErrorMessage(referralError)
      );
    }

    const amount = cleanNumber(
      body.amount ?? body.nominal
    );

    const paymentMethod = normalizePaymentMethod(
      body.paymentMethod
    );

    const bankProvider = normalizeBankProvider(
      body.bankProvider ||
      body.bank ||
      body.accountProvider
    );

    // --------------------------------------------------------
    // 4. VALIDASI DATA
    // --------------------------------------------------------

    if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
      return jsonResponse({
        success: false,
        error: 'Program donasi tidak valid.',
      }, 400);
    }

    if (!paymentMethod) {
      return jsonResponse({
        success: false,
        error: 'Pilih metode pembayaran QRIS atau transfer bank.',
      }, 400);
    }

    if (
      !Number.isSafeInteger(amount) ||
      amount < 1000 ||
      amount > 1000000000
    ) {
      return jsonResponse({
        success: false,
        error: 'Nominal donasi harus antara Rp1.000 sampai Rp1.000.000.000.',
      }, 400);
    }

    if (
      !donorPhone ||
      donorPhone.length < 9 ||
      donorPhone.length > 15
    ) {
      return jsonResponse({
        success: false,
        error: 'Nomor WhatsApp donatur tidak valid.',
      }, 400);
    }

    // --------------------------------------------------------
    // 5. AMBIL DOKUMEN PROGRAM
    // --------------------------------------------------------

    let program: ProgramDocument | null = null;

    try {
      program = await getProgramBySlug(slug);
    } catch (error) {
      console.error('[BMA Checkout] Pencarian program gagal:', {
        slug,
        message: getErrorMessage(error),
      });

      return jsonResponse({
        success: false,
        error: 'Tidak dapat memeriksa program donasi. Silakan coba kembali.',
      }, 503);
    }

    if (!program) {
      return jsonResponse({
        success: false,
        error: 'Program donasi tidak ditemukan atau sudah tidak tersedia.',
      }, 404);
    }

    // --------------------------------------------------------
    // 6. VALIDASI METODE PEMBAYARAN BANK
    // --------------------------------------------------------

    if (paymentMethod === 'ewallet' && !bankProvider) {
      return jsonResponse({
        success: false,
        error: 'Pilih rekening tujuan BRI atau BSI.',
      }, 400);
    }

    const bankConfig = bankProvider
      ? CASAKU_BANK_ACCOUNTS[bankProvider]
      : null;

    // --------------------------------------------------------
    // 7. GENERATE ORDER ID & CEK SESI SUPABASE
    // --------------------------------------------------------

    const orderId = generateOrderId(slug);
    const { userId, userEmail, authenticatedClient } =
      await getSupabaseUserContext();
    const activeEmail = donorEmail || userEmail || null;

    // --------------------------------------------------------
    // 8. COBA GENERATE TRANSAKSI CASAKU (DENGAN AUTO-FALLBACK)
    // --------------------------------------------------------

    let isFallbackMode = false;
    let fallbackReason = '';
    let casakuData: CasakuTransaction | null = null;

    const canCallCasaku =
      Boolean(CASAKU_LICENSE_KEY) &&
      CASAKU_PACKAGE_IDS.length > 0 &&
      (paymentMethod === 'qris'
        ? Boolean(CASAKU_QRIS_ID)
        : Boolean(bankConfig?.accountId));

    if (!canCallCasaku) {
      isFallbackMode = true;
      fallbackReason = 'Konfigurasi Casaku belum lengkap.';
    } else {
      const useUniqueCodeForQris =
        process.env.CASAKU_QRIS_UNIQUE_CODE !== 'false';

      const casakuPayload: Record<string, unknown> = {
        amount,
        packageIds: CASAKU_PACKAGE_IDS,
        useUniqueCode:
          paymentMethod === 'ewallet' ? true : useUniqueCodeForQris,
        useQris: true,
        qrType: 'dynamic',
        expiredInMinutes: 30,
        prefix: 'BMA',
      };

      if (paymentMethod === 'qris') {
        casakuPayload.paymentMethod = 'qris';
        casakuPayload.qr_id = CASAKU_QRIS_ID;
      } else {
        casakuPayload.paymentMethod = 'ewallet';
        casakuPayload.account_id = bankConfig!.accountId;
      }

      try {
        const rawCasakuResult = await generateCasakuTransaction(casakuPayload);
        const normalized = normalizeCasakuResponse(
          rawCasakuResult,
          amount,
          bankProvider
        );

        const isValidCasakuResult =
          normalized &&
          Boolean(normalized.transactionId) &&
          Number.isSafeInteger(normalized.totalAmount) &&
          normalized.totalAmount >= amount &&
          (paymentMethod !== 'qris' || Boolean(normalized.qrString)) &&
          (paymentMethod !== 'ewallet' || normalized.totalAmount > amount);

        if (isValidCasakuResult) {
          casakuData = normalized;
        } else {
          isFallbackMode = true;
          fallbackReason = 'Data respons Casaku tidak lengkap.';
          console.warn('[BMA Checkout] Fallback aktif karena respons Casaku tidak lengkap:', {
            orderId,
            normalized,
          });
        }
      } catch (error) {
        isFallbackMode = true;
        fallbackReason = getErrorMessage(error);
        console.warn('[BMA Checkout] Casaku offline/error, beralih ke mode manual fallback:', {
          orderId,
          reason: fallbackReason,
        });
      }
    }

    // --------------------------------------------------------
    // 9. SIAPKAN DATA TRANSAKSI (CASAKU ATAU MANUAL FALLBACK)
    // --------------------------------------------------------

    const finalTransactionId = casakuData?.transactionId || '';
    const finalQrString = casakuData?.qrString || '';
    const finalTotalAmount = casakuData?.totalAmount || amount;
    const finalBankName = casakuData?.bankName || bankConfig?.bankName || '';
    const finalAccountNumber =
      casakuData?.accountNumber || bankConfig?.accountNumber || '';
    const finalAccountName =
      casakuData?.accountName || bankConfig?.accountName || '';
    const finalPaymentReference = casakuData?.paymentReference || '';
    const finalPaymentInstruction = isFallbackMode
      ? 'Pembayaran manual (Gateway otomatis sedang offline). Silakan konfirmasi via WhatsApp setelah transfer.'
      : casakuData?.paymentInstruction || '';

    const { paymentUrl, returnUrl } = buildPaymentUrls(orderId);
    const createdAt = new Date().toISOString();
    const updatedAt = createdAt;
    const expiresAt = getExpiryDate(casakuData?.expiredAt || '');
    const expiredAt = expiresAt;
    const providerLabel = isFallbackMode ? 'manual_fallback' : 'casaku';

    // --------------------------------------------------------
    // 10. SIMPAN TRANSAKSI KE SANITY
    // --------------------------------------------------------

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await saveDonationWithPrivatePrayer(sanityClient, {
        _type: 'donationTransaction',

        orderId,
        casakuTransactionId: finalTransactionId,
        transactionId: finalTransactionId,

        donorName,
        donorPhone,
        ...(activeEmail ? { donorEmail: activeEmail } : {}),

        programName: {
          _type: 'reference',
          _ref: program._id,
        },

        programSlug: slug,
        slug,

        amount,
        paymentAmount: finalTotalAmount,
        totalAmount: finalTotalAmount,
        paidAmount: 0,

        paymentMethod,
        gatewayPaymentMethod: paymentMethod,

        paymentProvider: providerLabel,
        gateway: providerLabel,

        qrString: finalQrString,

        bankProvider: bankProvider || '',
        bankName: finalBankName,
        accountId: bankConfig?.accountId || '',
        accountNumber: finalAccountNumber,
        accountName: finalAccountName,

        paymentReference: finalPaymentReference,
        paymentInstruction: finalPaymentInstruction,

        expiredAt,
        expiresAt,

        status: 'pending',
        paymentVerified: false,

        thankYouWhatsappStatus: 'pending',

        fundraiserPhone,

        paymentUrl,
        returnUrl,

        source: 'bma.or.id',

        createdAt,
        updatedAt,
      }, prayer);
    } catch (error) {
      console.error('[BMA Checkout] Gagal menyimpan Sanity:', {
        // Mutation error details may contain the private prayer body.
        message: prayer ? 'Private prayer / transaction write failed' : getErrorMessage(error),
        orderId,
        programId: program._id,
      });

      return jsonResponse({
        success: false,
        error: 'Gagal mencatat transaksi donasi. Silakan coba kembali.',
        orderId,
      }, 500);
    }

    // --------------------------------------------------------
    // 11. SINKRONISASI KE SUPABASE (TABEL DONATIONS)
    // --------------------------------------------------------

    const programCategory =
      cleanString(body.category) ||
      cleanString(program.category) ||
      'Kemanusiaan';

    const supabaseSyncResult = await syncDonationToSupabase({
      userId,
      authenticatedClient,
      donorName,
      donorEmail: activeEmail,
      programTitle: program.title,
      category: programCategory,
      amount,
      orderId,
      paymentUrl,
    });

    // --------------------------------------------------------
    // 12. GOOGLE SHEETS (OPSIONAL)
    // --------------------------------------------------------

    const googleSheetScriptUrl =
      process.env.GOOGLE_SHEET_WEBHOOK_URL?.trim() || '';

    if (googleSheetScriptUrl) {
      try {
        const sheetResponse = await fetch(googleSheetScriptUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            orderId,
            txnId: finalTransactionId || 'MANUAL-QRIS',
            casakuTransactionId: finalTransactionId || 'MANUAL-QRIS',

            donorName,
            donorPhone: `'${donorPhone}`,

            amount,
            paymentAmount: finalTotalAmount,
            totalAmount: finalTotalAmount,

            programId: program._id,
            programTitle: program.title,
            programSlug: slug,

            paymentMethod,
            gatewayPaymentMethod: paymentMethod,

            bankProvider: bankProvider || '',
            bankName: finalBankName,
            accountNumber: finalAccountNumber,

            fundraiserPhone: fundraiserPhone
              ? `'${fundraiserPhone}`
              : '-',

            status: 'pending',
            source: 'bma.or.id',
            gateway: providerLabel,

            createdAt: new Date().toLocaleString('id-ID', {
              timeZone: 'Asia/Jakarta',
            }),
          }),
          cache: 'no-store',
          signal: AbortSignal.timeout(7000),
        });

        if (!sheetResponse.ok) {
          console.warn(
            '[BMA Checkout] Google Sheets HTTP:',
            sheetResponse.status
          );
        }
      } catch (error) {
        console.error(
          '[BMA Checkout] Google Sheets sync gagal:',
          getErrorMessage(error)
        );
      }
    }

    // --------------------------------------------------------
    // 13. LOG SUKSES
    // --------------------------------------------------------

    console.log('[BMA Checkout] TRANSAKSI DICATAT:', {
      sanityId: transactionDocument._id,
      orderId,
      mode: providerLabel,
      fallbackReason: isFallbackMode ? fallbackReason : undefined,
      casakuTransactionId: finalTransactionId,
      amount,
      totalAmount: finalTotalAmount,
      paymentMethod,
      bankProvider,
      status: 'pending',
      supabaseSynced: supabaseSyncResult.synced,
      linkedUserId: supabaseSyncResult.linkedUserId,
    });

    // --------------------------------------------------------
    // 14. RESPONSE KE HALAMAN CHECKOUT
    // --------------------------------------------------------

    return jsonResponse({
      success: true,
      fallbackMode: isFallbackMode,
      sanityId: transactionDocument._id,
      orderId,
      txnId: finalTransactionId,
      transactionId: finalTransactionId,
      casakuTransactionId: finalTransactionId,
      amount,
      paymentAmount: finalTotalAmount,
      totalAmount: finalTotalAmount,
      paymentMethod,
      bankProvider: bankProvider || '',
      bankName: finalBankName,
      accountNumber: finalAccountNumber,
      accountName: finalAccountName,
      accountId: bankConfig?.accountId || '',
      qrString: finalQrString,
      paymentReference: finalPaymentReference,
      paymentInstruction: finalPaymentInstruction,
      expiredAt,
      expiresAt,
      paymentUrl,
      returnUrl,
      status: 'pending',
      supabaseSynced: supabaseSyncResult.synced,
      donorAccountLinked: Boolean(supabaseSyncResult.linkedUserId),
    });
  } catch (error) {
    console.error('[BMA Checkout] Unhandled error:', error);
    return jsonResponse({
      success: false,
      error: getErrorMessage(error),
    }, 500);
  }
}
