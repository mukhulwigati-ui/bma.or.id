
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { randomBytes } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// ============================================================
// CONFIGURATION
// ============================================================

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://www.bma.or.id'
).replace(/\/$/, '');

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

const sanityProjectId =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||
  'im4qx3kd';

const sanityDataset =
  process.env.NEXT_PUBLIC_SANITY_DATASET ||
  'production';

const sanityWriteToken =
  process.env.SANITY_API_WRITE_TOKEN || '';

const sanityClient = createClient({
  projectId: sanityProjectId,
  dataset: sanityDataset,
  apiVersion: '2026-09-24',
  useCdn: false,
  token: sanityWriteToken,
});

// ============================================================
// TYPES
// ============================================================

type AnyRecord = Record<string, unknown>;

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
// HELPERS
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

function cleanNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? Math.floor(value)
      : 0;
  }

  const result = String(value ?? '').replace(
    /[^0-9]/g,
    ''
  );

  return Number(result || 0);
}

function cleanString(
  value: unknown,
  fallback = ''
): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  return value.trim() || fallback;
}

function firstString(
  source: AnyRecord,
  keys: string[]
): string {
  for (const key of keys) {
    const value = cleanString(source[key]);

    if (value) return value;
  }

  return '';
}

function cleanPhoneNumber(value: unknown): string {
  return String(value ?? '').replace(/[^0-9]/g, '');
}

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
  const prefix = buildInvoicePrefix(slug);
  const timestamp = Date.now();

  const random = randomBytes(5)
    .toString('hex')
    .toUpperCase();

  return `INV-BMA-${prefix}-${timestamp}-${random}`;
}

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control':
        'no-store, no-cache, must-revalidate',
    },
  });
}

function normalizePaymentMethod(
  value: unknown
): PaymentMethod | null {
  const method = cleanString(value).toLowerCase();

  if (method === 'qris') {
    return 'qris';
  }

  if (
    method === 'ewallet' ||
    method === 'bank' ||
    method === 'bank_transfer'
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

function getErrorMessage(error: unknown): string {
  const record = asRecord(error);

  return cleanString(
    record?.message,
    'Terjadi kesalahan pada layanan pembayaran.'
  );
}

function getCasakuErrorMessage(
  data: AnyRecord | null
): string {
  if (!data) return '';

  return firstString(data, [
    'message',
    'error',
    'detail',
  ]);
}

// ============================================================
// NORMALIZE CASAKU RESPONSE
// ============================================================

function normalizeCasakuResponse(
  response: unknown,
  amount: number,
  bankProvider: BankProvider | null
): CasakuTransaction | null {
  const root = asRecord(response);

  if (!root) return null;

  // Format umum:
  // { status: 200, data: { transactionId: ... } }
  const data =
    asRecord(root.data) ||
    root;

  // Beberapa respons dapat menempatkan detail
  // rekening di dalam object account atau bank.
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
  ]);

  const qrString =
    firstString(data, [
      'qr_string',
      'qrString',
      'qr_code',
      'qrCode',
    ]) ||
    firstString(payment, [
      'qr_string',
      'qrString',
      'qr_code',
      'qrCode',
    ]);

  const returnedTotalAmount = cleanNumber(
    data.totalAmount ??
    data.total_amount ??
    payment.totalAmount ??
    payment.total_amount
  );

  const totalAmount = returnedTotalAmount || amount;

  const expiredAt = firstString(data, [
    'expiredAt',
    'expired_at',
    'expiryTime',
    'expiry_time',
  ]);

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

  const returnedBankName =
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

  const configuredBank = bankProvider
    ? CASAKU_BANK_ACCOUNTS[bankProvider]
    : null;

  return {
    transactionId,
    qrString,
    totalAmount,
    expiredAt,

    // Gunakan informasi respons Casaku jika tersedia.
    // Jika tidak, gunakan data rekening BMA.
    accountNumber:
      accountNumber ||
      configuredBank?.accountNumber ||
      '',

    accountName:
      accountName ||
      configuredBank?.accountName ||
      '',

    bankName:
      returnedBankName ||
      configuredBank?.bankName ||
      '',

    paymentReference,
    paymentInstruction,
  };
}

// ============================================================
// CALL CASAKU REST API
// ============================================================

async function generateCasakuTransaction(
  payload: Record<string, unknown>
): Promise<unknown> {
  const response = await fetch(
    `${CASAKU_API_URL}/api/generate/v2/qris`,
    {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'x-license-key': CASAKU_LICENSE_KEY,
      },

      body: JSON.stringify(payload),

      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    }
  );

  const responseText = await response.text();

  let responseData: unknown;

  try {
    responseData = responseText
      ? JSON.parse(responseText)
      : {};
  } catch {
    throw new Error(
      'Casaku mengirim respons yang bukan JSON.'
    );
  }

  const record = asRecord(responseData);

  if (!response.ok) {
    const message = getCasakuErrorMessage(record);

    console.error('CASAKU API ERROR:', {
      httpStatus: response.status,
      message,
    });

    throw new Error(
      message ||
      `Casaku menolak transaksi (HTTP ${response.status}).`
    );
  }

  // Beberapa API mengirim status aplikasi di JSON.
  const apiStatus = cleanNumber(record?.status);

  if (apiStatus >= 400) {
    throw new Error(
      getCasakuErrorMessage(record) ||
      'Casaku gagal memproses transaksi.'
    );
  }

  return responseData;
}

// ============================================================
// POST CHECKOUT
// ============================================================

export async function POST(request: Request) {
  try {
    // ========================================================
    // 1. VALIDASI KONFIGURASI
    // ========================================================

    if (!sanityWriteToken) {
      console.error(
        'SANITY_API_WRITE_TOKEN belum tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          error: 'Konfigurasi database belum lengkap.',
        },
        500
      );
    }

    if (!CASAKU_LICENSE_KEY) {
      console.error(
        'CASAKU_LICENSE_KEY belum tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          error: 'Konfigurasi pembayaran belum lengkap.',
        },
        500
      );
    }

    if (!CASAKU_PACKAGE_IDS.length) {
      return jsonResponse(
        {
          success: false,
          error: 'Package ID Casaku belum dikonfigurasi.',
        },
        500
      );
    }

    // ========================================================
    // 2. BACA REQUEST
    // ========================================================

    let body: AnyRecord;

    try {
      const parsed = await request.json();

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        return jsonResponse(
          {
            success: false,
            error: 'Format request checkout tidak valid.',
          },
          400
        );
      }

      body = parsed as AnyRecord;
    } catch {
      return jsonResponse(
        {
          success: false,
          error: 'Request checkout tidak valid.',
        },
        400
      );
    }

    // ========================================================
    // 3. NORMALISASI DATA
    // ========================================================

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
      body.amount || body.nominal
    );

    const paymentMethod = normalizePaymentMethod(
      body.paymentMethod
    );

    const bankProvider = normalizeBankProvider(
      body.bankProvider ||
      body.bank ||
      body.accountProvider
    );

    // ========================================================
    // 4. VALIDASI INPUT
    // ========================================================

    if (!slug) {
      return jsonResponse(
        {
          success: false,
          error: 'Program donasi tidak ditemukan.',
        },
        400
      );
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
      return jsonResponse(
        {
          success: false,
          error: 'Identitas program tidak valid.',
        },
        400
      );
    }

    if (!paymentMethod) {
      return jsonResponse(
        {
          success: false,
          error:
            'Metode pembayaran tidak valid. Pilih QRIS atau transfer bank.',
        },
        400
      );
    }

    if (!Number.isSafeInteger(amount) || amount < 1000) {
      return jsonResponse(
        {
          success: false,
          error: 'Minimal donasi adalah Rp 1.000.',
        },
        400
      );
    }

    if (amount > 1000000000) {
      return jsonResponse(
        {
          success: false,
          error: 'Nominal donasi melebihi batas transaksi.',
        },
        400
      );
    }

    if (!donorPhone || donorPhone.length < 9) {
      return jsonResponse(
        {
          success: false,
          error: 'Nomor WhatsApp donatur tidak valid.',
        },
        400
      );
    }

    if (
      paymentMethod === 'qris' &&
      !CASAKU_QRIS_ID
    ) {
      return jsonResponse(
        {
          success: false,
          error: 'ID QRIS Casaku belum dikonfigurasi.',
        },
        500
      );
    }

    if (
      paymentMethod === 'ewallet' &&
      !bankProvider
    ) {
      return jsonResponse(
        {
          success: false,
          error: 'Pilih rekening tujuan BRI atau BSI.',
        },
        400
      );
    }

    // ========================================================
    // 5. TENTUKAN ACCOUNT ID DAN REKENING
    // ========================================================

    const bankConfig = bankProvider
      ? CASAKU_BANK_ACCOUNTS[bankProvider]
      : null;

    const accountId = bankConfig?.accountId || '';

    // ========================================================
    // 6. BUAT ORDER ID INTERNAL BMA
    // ========================================================

    const orderId = generateOrderId(slug);

    // ========================================================
    // 7. SIAPKAN PAYLOAD CASAKU
    // ========================================================

    const casakuPayload: Record<string, unknown> = {
      amount,

      packageIds: CASAKU_PACKAGE_IDS,

      useUniqueCode: false,

      // Tetap true agar Casaku tidak diminta
      // menghilangkan qr_string dari respons.
      useQris: true,

      qrType: 'dynamic',

      prefix: 'BMA',
    };

    if (paymentMethod === 'qris') {
      casakuPayload.paymentMethod = 'qris';
      casakuPayload.qr_id = CASAKU_QRIS_ID;
    } else {
      casakuPayload.paymentMethod = 'ewallet';
      casakuPayload.account_id = accountId;
    }

    // ========================================================
    // 8. GENERATE TRANSAKSI CASAKU
    // ========================================================

    let rawCasakuResult: unknown;

    try {
      rawCasakuResult =
        await generateCasakuTransaction(casakuPayload);
    } catch (casakuError) {
      console.error(
        'CASAKU GENERATE ERROR:',
        {
          message: getErrorMessage(casakuError),
          orderId,
          amount,
          paymentMethod,
          bankProvider,
        }
      );

      return jsonResponse(
        {
          success: false,
          error:
            paymentMethod === 'qris'
              ? 'Casaku gagal membuat QRIS. Silakan coba kembali.'
              : 'Casaku gagal membuat transaksi bank. Silakan coba kembali.',
        },
        502
      );
    }

    // ========================================================
    // 9. NORMALISASI RESPONSE CASAKU
    // ========================================================

    const casakuData = normalizeCasakuResponse(
      rawCasakuResult,
      amount,
      bankProvider
    );

    if (!casakuData || !casakuData.transactionId) {
      const root = asRecord(rawCasakuResult);
      const data = asRecord(root?.data) || root;

      console.error(
        'RESPONSE CASAKU TIDAK VALID:',
        {
          orderId,
          paymentMethod,
          responseKeys: data ? Object.keys(data) : [],
        }
      );

      return jsonResponse(
        {
          success: false,
          error:
            'Casaku tidak memberikan ID transaksi. Silakan coba kembali.',
        },
        502
      );
    }

    if (
      paymentMethod === 'qris' &&
      !casakuData.qrString
    ) {
      console.error(
        'CASAKU TIDAK MEMBERIKAN QR STRING:',
        {
          orderId,
          casakuTransactionId: casakuData.transactionId,
        }
      );

      return jsonResponse(
        {
          success: false,
          error:
            'Casaku tidak memberikan data QRIS. Silakan coba kembali.',
        },
        502
      );
    }

    if (
      !Number.isSafeInteger(casakuData.totalAmount) ||
      casakuData.totalAmount < amount
    ) {
      console.error(
        'NOMINAL CASAKU TIDAK VALID:',
        {
          amount,
          totalAmount: casakuData.totalAmount,
          transactionId: casakuData.transactionId,
        }
      );

      return jsonResponse(
        {
          success: false,
          error: 'Nominal pembayaran dari Casaku tidak valid.',
        },
        502
      );
    }

    // ========================================================
    // 10. URL PEMBAYARAN INTERNAL BMA
    // ========================================================

    const paymentUrl =
      `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`;

    const returnUrl =
      `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`;

    const createdAt = new Date().toISOString();

    // ========================================================
    // 11. SIMPAN TRANSAKSI KE SANITY
    // ========================================================

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await sanityClient.create({
        _type: 'donationTransaction',

        orderId,
        casakuTransactionId: casakuData.transactionId,

        donorName,
        donorPhone,

        amount,
        totalAmount: casakuData.totalAmount,

        // qris atau ewallet
        paymentMethod,
        gatewayPaymentMethod: paymentMethod,

        // QRIS
        qrString: casakuData.qrString || '',

        // Informasi bank
        bankProvider: bankProvider || '',
        bankName: casakuData.bankName || '',
        accountId: accountId || '',
        accountNumber: casakuData.accountNumber || '',
        accountName: casakuData.accountName || '',

        paymentReference:
          casakuData.paymentReference || '',

        paymentInstruction:
          casakuData.paymentInstruction || '',

        expiredAt: casakuData.expiredAt || '',

        status: 'pending',

        slug,
        programSlug: slug,

        fundraiserPhone,

        paymentUrl,
        returnUrl,

        source: 'bma.or.id',
        gateway: 'casaku',

        createdAt,
      });
    } catch (sanityError) {
      console.error(
        'GAGAL MENYIMPAN TRANSAKSI SANITY:',
        {
          message: getErrorMessage(sanityError),
          orderId,
          casakuTransactionId: casakuData.transactionId,
          paymentMethod,
        }
      );

      return jsonResponse(
        {
          success: false,
          error:
            'Transaksi berhasil dibuat di Casaku, tetapi pencatatan BMA gagal. Silakan hubungi admin sebelum mencoba kembali.',
        },
        500
      );
    }

    // ========================================================
    // 12. GOOGLE SHEETS (OPSIONAL)
    // ========================================================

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

              donorName,
              donorPhone: `'${donorPhone}`,

              amount,
              totalAmount: casakuData.totalAmount,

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
            signal: AbortSignal.timeout(10000),
          }
        );

        if (!sheetResponse.ok) {
          console.warn(
            'Google Sheet merespons:',
            sheetResponse.status
          );
        }
      } catch (sheetError) {
        console.error(
          'GOOGLE SHEET SYNC GAGAL:',
          getErrorMessage(sheetError)
        );
      }
    }

    // ========================================================
    // 13. LOG TRANSAKSI
    // ========================================================

    console.log(
      'BMA CASAKU CHECKOUT BERHASIL:',
      {
        sanityId: transactionDocument._id,
        orderId,
        casakuTransactionId: casakuData.transactionId,
        slug,
        amount,
        totalAmount: casakuData.totalAmount,
        paymentMethod,
        bankProvider,
      }
    );

    // ========================================================
    // 14. RESPONSE KE FRONTEND
    // ========================================================

    return jsonResponse({
      success: true,

      orderId,

      txnId: casakuData.transactionId,
      casakuTransactionId: casakuData.transactionId,

      amount,
      totalAmount: casakuData.totalAmount,

      paymentMethod,
      bankProvider: bankProvider || '',

      bankName: casakuData.bankName,
      accountNumber: casakuData.accountNumber,
      accountName: casakuData.accountName,
      accountId: accountId || '',

      paymentReference:
        casakuData.paymentReference,

      paymentInstruction:
        casakuData.paymentInstruction,

      qrString: casakuData.qrString || '',

      expiredAt: casakuData.expiredAt,

      paymentUrl,
      returnUrl,

      programSlug: slug,

      gateway: 'casaku',
    });
  } catch (error) {
    console.error(
      'BMA CASAKU CHECKOUT ERROR:',
      {
        message: getErrorMessage(error),
      }
    );

    return jsonResponse(
      {
        success: false,
        error:
          'Terjadi kesalahan saat membuat transaksi pembayaran.',
      },
      500
    );
  }
}
