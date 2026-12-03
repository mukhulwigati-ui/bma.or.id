
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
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
  process.env.CASAKU_LICENSE_KEY || '';

const CASAKU_QRIS_ID =
  process.env.CASAKU_QRIS_ID || '';

const CASAKU_PACKAGE_IDS = (
  process.env.CASAKU_PACKAGE_IDS || 'id.dana'
)
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

// ============================================================
// REKENING BANK CASAKU
// ============================================================

const CASAKU_BANK_ACCOUNTS = {
  bri: {
    accountId:
      process.env.CASAKU_BRI_ACCOUNT_ID ||
      'f973cc9c-43c3-45be-8f5e-467aabaa5ba2',
    bankName: 'BRI',
    accountNumber: '002201028443533',
    accountName: 'Baitul Maal Al Muttaqin',
  },

  bsi: {
    accountId:
      process.env.CASAKU_BSI_ACCOUNT_ID ||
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
  process.env.SANITY_API_WRITE_TOKEN ||
  process.env.SANITY_API_TOKEN ||
  '';

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd';

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET || 'production';

const sanityClient = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: '2026-09-24',
  useCdn: false,
  token: SANITY_WRITE_TOKEN,
});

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
// HELPER OBJECT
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

// ============================================================
// HELPER STRING
// ============================================================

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

    if (
      typeof value === 'string' &&
      value.trim()
    ) {
      return value.trim();
    }

    if (
      typeof value === 'number' &&
      Number.isFinite(value)
    ) {
      return String(value);
    }
  }

  return '';
}

// ============================================================
// HELPER NOMINAL
// ============================================================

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

// ============================================================
// HELPER ERROR
// ============================================================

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

// ============================================================
// HELPER NOMOR TELEPON
// ============================================================

function cleanPhoneNumber(value: unknown): string {
  return String(value ?? '').replace(/[^0-9]/g, '');
}

// ============================================================
// INVOICE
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

// ============================================================
// JSON RESPONSE
// ============================================================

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
// NORMALISASI METODE PEMBAYARAN
// ============================================================

function normalizePaymentMethod(
  value: unknown
): PaymentMethod | null {
  const method = cleanString(value).toLowerCase();

  if (method === 'qris') {
    return 'qris';
  }

  if (
    ['ewallet', 'bank', 'bank_transfer'].includes(method)
  ) {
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
        signal: AbortSignal.timeout(25000),
      }
    );
  } catch (error) {
    const message = getErrorMessage(error);

    if (
      message.toLowerCase().includes('timeout') ||
      message.toLowerCase().includes('aborted')
    ) {
      throw new CasakuApiError(
        'Koneksi ke Casaku mengalami timeout. Silakan periksa koneksi dan status layanan Casaku.',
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
    console.error('[BMA Checkout] Respons Casaku bukan JSON:', {
      httpStatus: response.status,
      responsePreview: responseText.slice(0, 1000),
    });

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

    console.error('[BMA Checkout] Casaku HTTP Error:', {
      httpStatus: response.status,
      message,
    });

    throw new CasakuApiError(
      `${message} (HTTP ${response.status})`,
      response.status
    );
  }

  const apiStatus = record?.status;

  const apiFailed =
    apiStatus === false ||
    (
      typeof apiStatus === 'number' &&
      apiStatus >= 400
    ) ||
    (
      typeof apiStatus === 'string' &&
      ['error', 'failed', 'failure', 'rejected'].includes(
        apiStatus.toLowerCase()
      )
    ) ||
    record?.success === false;

  if (apiFailed) {
    const message =
      getCasakuErrorMessage(responseData) ||
      'Casaku gagal memproses transaksi.';

    console.error('[BMA Checkout] Casaku API Error:', {
      status: apiStatus,
      message,
    });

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
      slug
    }`,
    { slug }
  );

  if (!program?._id) {
    return null;
  }

  return program;
}

// ============================================================
// URL PEMBAYARAN
// ============================================================

function buildPaymentUrls(orderId: string) {
  return {
    paymentUrl:
      `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`,

    returnUrl:
      `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`,
  };
}

// ============================================================
// NORMALISASI WAKTU KEDALUWARSA
// ============================================================

function getExpiryDate(value: string): string {
  const fallbackDate = new Date(
    Date.now() + 30 * 60 * 1000
  );

  if (!value) {
    return fallbackDate.toISOString();
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    console.warn(
      '[BMA Checkout] Format expiredAt dari Casaku tidak valid. Menggunakan 30 menit.'
    );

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

    if (!CASAKU_LICENSE_KEY) {
      return jsonResponse({
        success: false,
        error: 'CASAKU_LICENSE_KEY belum dikonfigurasi di Vercel.',
      }, 500);
    }

    if (!CASAKU_PACKAGE_IDS.length) {
      return jsonResponse({
        success: false,
        error: 'Package ID Casaku belum dikonfigurasi.',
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

    const slug = cleanString(body.slug);

    const donorName = cleanString(
      body.donorName || body.name,
      'Hamba Allah'
    ).slice(0, 120);

    const donorPhone = cleanPhoneNumber(
      body.donorPhone ||
      body.phone ||
      body.whatsapp
    );

    const fundraiserPhone = cleanPhoneNumber(
      body.fundraiserPhone ||
      body.referral
    );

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

    if (
      !slug ||
      !/^[a-zA-Z0-9_-]+$/.test(slug)
    ) {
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
    // 6. VALIDASI METODE PEMBAYARAN
    // --------------------------------------------------------

    if (
      paymentMethod === 'qris' &&
      !CASAKU_QRIS_ID
    ) {
      return jsonResponse({
        success: false,
        error: 'CASAKU_QRIS_ID belum dikonfigurasi di Vercel.',
      }, 500);
    }

    if (
      paymentMethod === 'ewallet' &&
      !bankProvider
    ) {
      return jsonResponse({
        success: false,
        error: 'Pilih rekening tujuan BRI atau BSI.',
      }, 400);
    }

    const bankConfig = bankProvider
      ? CASAKU_BANK_ACCOUNTS[bankProvider]
      : null;

    if (
      paymentMethod === 'ewallet' &&
      !bankConfig?.accountId
    ) {
      return jsonResponse({
        success: false,
        error: 'Account ID bank belum dikonfigurasi.',
      }, 500);
    }

    // --------------------------------------------------------
    // 7. GENERATE ORDER ID
    // --------------------------------------------------------

    const orderId = generateOrderId(slug);

    // --------------------------------------------------------
    // 8. PAYLOAD CASAKU
    // --------------------------------------------------------

    const casakuPayload: Record<string, unknown> = {
      amount,
      packageIds: CASAKU_PACKAGE_IDS,
      useUniqueCode: paymentMethod === 'ewallet',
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

    console.log('[BMA Checkout] Mengirim transaksi ke Casaku:', {
      orderId,
      programId: program._id,
      programSlug: slug,
      amount,
      paymentMethod,
      bankProvider,
      packageIds: CASAKU_PACKAGE_IDS,
    });

    // --------------------------------------------------------
    // 9. GENERATE TRANSAKSI CASAKU
    // --------------------------------------------------------

    let rawCasakuResult: unknown;

    try {
      rawCasakuResult = await generateCasakuTransaction(
        casakuPayload
      );
    } catch (error) {
      const message = getErrorMessage(error);

      const httpStatus =
        error instanceof CasakuApiError
          ? error.httpStatus
          : 502;

      console.error('[BMA Checkout] Casaku generate gagal:', {
        message,
        httpStatus,
        orderId,
        amount,
        paymentMethod,
        bankProvider,
      });

      return jsonResponse({
        success: false,
        error: `Casaku gagal membuat ${
          paymentMethod === 'qris'
            ? 'QRIS'
            : 'transaksi bank'
        }: ${message}`,
        errorCode: httpStatus,
        orderId,
      }, httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502);
    }

    // --------------------------------------------------------
    // 10. NORMALISASI RESPONS CASAKU
    // --------------------------------------------------------

    const casakuData = normalizeCasakuResponse(
      rawCasakuResult,
      amount,
      bankProvider
    );

    if (!casakuData?.transactionId) {
      console.error(
        '[BMA Checkout] Respons Casaku tidak memiliki transactionId:',
        {
          orderId,
          response: rawCasakuResult,
        }
      );

      return jsonResponse({
        success: false,
        error: 'Casaku tidak memberikan ID transaksi. Transaksi belum dapat dicatat. Silakan hubungi admin.',
        orderId,
      }, 502);
    }

    // --------------------------------------------------------
    // 11. VALIDASI QRIS
    // --------------------------------------------------------

    if (
      paymentMethod === 'qris' &&
      !casakuData.qrString
    ) {
      console.error('[BMA Checkout] QR String kosong:', {
        orderId,
        transactionId: casakuData.transactionId,
      });

      return jsonResponse({
        success: false,
        error: 'Casaku tidak memberikan data QRIS. Jangan melakukan pembayaran sebelum menghubungi admin.',
        orderId,
        casakuTransactionId: casakuData.transactionId,
      }, 502);
    }

    // --------------------------------------------------------
    // 12. VALIDASI NOMINAL
    // --------------------------------------------------------

    if (
      !Number.isSafeInteger(casakuData.totalAmount) ||
      casakuData.totalAmount < amount
    ) {
      console.error('[BMA Checkout] Nominal Casaku tidak valid:', {
        orderId,
        amount,
        totalAmount: casakuData.totalAmount,
      });

      return jsonResponse({
        success: false,
        error: 'Nominal pembayaran dari Casaku tidak valid. Silakan hubungi admin.',
        orderId,
        casakuTransactionId: casakuData.transactionId,
      }, 502);
    }

    // --------------------------------------------------------
    // 13. VALIDASI UNIQUE CODE TRANSFER BANK
    // --------------------------------------------------------

    if (
      paymentMethod === 'ewallet' &&
      casakuData.totalAmount <= amount
    ) {
      console.error('[BMA Checkout] Kode unik tidak ditemukan:', {
        orderId,
        amount,
        totalAmount: casakuData.totalAmount,
        transactionId: casakuData.transactionId,
      });

      return jsonResponse({
        success: false,
        error: 'Casaku belum memberikan nominal transfer berkode unik. Transaksi belum dicatat. Silakan hubungi admin.',
        orderId,
        casakuTransactionId: casakuData.transactionId,
      }, 502);
    }

    // --------------------------------------------------------
    // 14. URL PEMBAYARAN DAN WAKTU
    // --------------------------------------------------------

    const { paymentUrl, returnUrl } =
      buildPaymentUrls(orderId);

    const createdAt = new Date().toISOString();

    // FIX: updatedAt harus dideklarasikan sebelum digunakan.
    const updatedAt = createdAt;

    // Ambil waktu kedaluwarsa dari Casaku.
    // Jika kosong atau format tidak valid, gunakan 30 menit.
    const expiresAt = getExpiryDate(casakuData.expiredAt);

    // Kompatibilitas dengan field expiredAt di Sanity.
    // Kedua field menggunakan waktu kedaluwarsa yang sama.
    const expiredAt = expiresAt;

    // --------------------------------------------------------
    // 15. SIMPAN TRANSAKSI KE SANITY
    // --------------------------------------------------------

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await sanityClient.create({
        _type: 'donationTransaction',

        // Identitas transaksi
        orderId,

        // ID Casaku dan kompatibilitas legacy
        casakuTransactionId: casakuData.transactionId,
        transactionId: casakuData.transactionId,

        // Data donatur
        donorName,
        donorPhone,

        // Referensi program yang benar
        programName: {
          _type: 'reference',
          _ref: program._id,
        },

        programSlug: slug,
        slug,

        // Nominal
        amount,
        paymentAmount: casakuData.totalAmount,
        totalAmount: casakuData.totalAmount,
        paidAmount: 0,

        // Metode pembayaran
        paymentMethod,
        gatewayPaymentMethod: paymentMethod,

        // Informasi gateway
        paymentProvider: 'casaku',
        gateway: 'casaku',

        // QRIS
        qrString: casakuData.qrString || '',

        // Rekening
        bankProvider: bankProvider || '',
        bankName: casakuData.bankName || '',
        accountId: bankConfig?.accountId || '',
        accountNumber: casakuData.accountNumber || '',
        accountName: casakuData.accountName || '',

        // Instruksi pembayaran
        paymentReference:
          casakuData.paymentReference || '',

        paymentInstruction:
          casakuData.paymentInstruction || '',

        // Masa berlaku
        expiredAt,
        expiresAt,

        // Status awal
        status: 'pending',
        paymentVerified: false,

        // Notifikasi
        fonnteNotificationStatus: 'pending',

        // Fundraiser
        fundraiserPhone,

        // URL
        paymentUrl,
        returnUrl,

        // Sumber
        source: 'bma.or.id',

        // Waktu
        createdAt,
        updatedAt,
      });

    } catch (error) {
      console.error('[BMA Checkout] Gagal menyimpan Sanity:', {
        message: getErrorMessage(error),
        orderId,
        casakuTransactionId: casakuData.transactionId,
        programId: program._id,
      });

      return jsonResponse({
        success: false,
        error: 'Transaksi sudah dibuat di Casaku, tetapi pencatatan BMA gagal. Jangan melakukan pembayaran sebelum menghubungi admin.',
        orderId,
        casakuTransactionId: casakuData.transactionId,
      }, 500);
    }

    // --------------------------------------------------------
    // 16. GOOGLE SHEETS (OPSIONAL)
    // --------------------------------------------------------

    const googleSheetScriptUrl =
      process.env.GOOGLE_SHEET_WEBHOOK_URL || '';

    if (googleSheetScriptUrl.trim()) {
      try {
        const sheetResponse = await fetch(
          googleSheetScriptUrl.trim(),
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              orderId,
              txnId: casakuData.transactionId,
              casakuTransactionId: casakuData.transactionId,

              donorName,
              donorPhone: `'${donorPhone}`,

              amount,
              paymentAmount: casakuData.totalAmount,
              totalAmount: casakuData.totalAmount,

              programId: program._id,
              programTitle: program.title,
              programSlug: slug,

              paymentMethod,
              gatewayPaymentMethod: paymentMethod,

              bankProvider: bankProvider || '',
              bankName: casakuData.bankName || '',
              accountNumber: casakuData.accountNumber || '',

              fundraiserPhone: fundraiserPhone
                ? `'${fundraiserPhone}`
                : '-',

              status: 'pending',
              source: 'bma.or.id',
              gateway: 'casaku',

              createdAt: new Date().toLocaleString(
                'id-ID',
                {
                  timeZone: 'Asia/Jakarta',
                }
              ),
            }),
            cache: 'no-store',
            signal: AbortSignal.timeout(7000),
          }
        );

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
    // 17. LOG SUKSES
    // --------------------------------------------------------

    console.log('[BMA Checkout] TRANSAKSI BERHASIL:', {
      sanityId: transactionDocument._id,
      orderId,
      casakuTransactionId: casakuData.transactionId,

      programId: program._id,
      programTitle: program.title,
      programSlug: slug,

      amount,
      paymentAmount: casakuData.totalAmount,
      totalAmount: casakuData.totalAmount,

      paymentMethod,
      bankProvider,

      expiredAt,
      expiresAt,

      status: 'pending',
    });

    // --------------------------------------------------------
    // 18. RESPONSE KE HALAMAN CHECKOUT
    // --------------------------------------------------------

    return jsonResponse({
      success: true,

      sanityId: transactionDocument._id,

      orderId,

      txnId: casakuData.transactionId,
      transactionId: casakuData.transactionId,
      casakuTransactionId: casakuData.transactionId,

      amount,
      paymentAmount: casakuData.totalAmount,
      totalAmount: casakuData.totalAmount,

      paymentMethod,
      bankProvider: bankProvider || '',

      bankName: casakuData.bankName,
      accountNumber: casakuData.accountNumber,
      accountName: casakuData.accountName,
      accountId: bankConfig?.accountId || '',

      paymentReference: casakuData.paymentReference,
      paymentInstruction: casakuData.paymentInstruction,

      qrString: casakuData.qrString || '',

      expiredAt,
      expiresAt,

      paymentUrl,
      returnUrl,

      programId: program._id,
      programTitle: program.title,
      programSlug: slug,

      gateway: 'casaku',

      status: 'pending',
    });

  } catch (error) {
    console.error('[BMA Checkout] CRITICAL ERROR:', {
      message: getErrorMessage(error),
      stack: error instanceof Error
        ? error.stack
        : undefined,
    });

    return jsonResponse({
      success: false,
      error: 'Terjadi kesalahan internal saat membuat transaksi pembayaran.',
    }, 500);
  }
}
