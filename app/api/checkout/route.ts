
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { Casaku } from 'casaku';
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

// ID akun dari dashboard Casaku.
// Bisa dioverride melalui environment variable Vercel.
const CASAKU_BANK_ACCOUNTS = {
  bri:
    process.env.CASAKU_BRI_ACCOUNT_ID ||
    'f973cc9c-43c3-45be-8f5e-467aabaa5ba2',

  bsi:
    process.env.CASAKU_BSI_ACCOUNT_ID ||
    'fd26cd98-72fc-4cc7-bcda-b02a76777868',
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

const casaku = CASAKU_LICENSE_KEY
  ? new Casaku({
      licenseKey: CASAKU_LICENSE_KEY,
    })
  : null;

// ============================================================
// HELPERS
// ============================================================

type AnyRecord = Record<string, unknown>;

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

function getErrorMessage(error: unknown): string {
  const record = asRecord(error);

  return cleanString(
    record?.message,
    'Terjadi kesalahan pada layanan pembayaran.'
  );
}

function getCasakuErrorDetails(error: unknown) {
  const record = asRecord(error);

  if (!record) {
    return {
      message: String(error),
    };
  }

  const response = asRecord(record.response);
  const responseData = asRecord(response?.data);

  return {
    name: record.name,
    message: record.message,
    code: record.code,
    status: record.status,
    statusCode: record.statusCode,
    responseStatus: response?.status,
    responseMessage: firstString(
      responseData || {},
      ['message', 'error', 'detail']
    ),
  };
}

function normalizePaymentMethod(
  value: unknown
): PaymentMethod | null {
  const method = cleanString(value).toLowerCase();

  if (method === 'qris') return 'qris';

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

    if (!casaku || !CASAKU_LICENSE_KEY) {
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

    // Untuk ewallet, donatur harus memilih BRI atau BSI.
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

    if (!amount || amount < 1000) {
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

    if (paymentMethod === 'qris' && !CASAKU_QRIS_ID) {
      return jsonResponse(
        {
          success: false,
          error: 'ID QRIS Casaku belum dikonfigurasi.',
        },
        500
      );
    }

    if (
      paymentMethod === 'qris' &&
      !CASAKU_PACKAGE_IDS.length
    ) {
      return jsonResponse(
        {
          success: false,
          error: 'Package ID Casaku belum dikonfigurasi.',
        },
        500
      );
    }

    if (paymentMethod === 'ewallet' && !bankProvider) {
      return jsonResponse(
        {
          success: false,
          error:
            'Pilih rekening tujuan BRI atau BSI.',
        },
        400
      );
    }

    // ========================================================
    // 5. TENTUKAN ACCOUNT ID
    // ========================================================

    const accountId =
      paymentMethod === 'ewallet' && bankProvider
        ? CASAKU_BANK_ACCOUNTS[bankProvider]
        : '';

    const bankName =
      bankProvider === 'bri'
        ? 'BRI'
        : bankProvider === 'bsi'
          ? 'BSI'
          : '';

    // ========================================================
    // 6. BUAT ORDER ID INTERNAL BMA
    // ========================================================

    const orderId = generateOrderId(slug);

    // ========================================================
    // 7. GENERATE TRANSAKSI CASAKU
    // ========================================================

    let casakuResult: unknown;

    try {
      // Dokumentasi Casaku menyebut account_id untuk
      // paymentMethod: ewallet.
      //
      // QRIS memakai qr_id dan packageIds.
      // Transfer bank memakai account_id.
      //
      // Pemanggilan menggunakan tipe umum agar parameter
      // account_id dapat diteruskan meskipun deklarasi
      // TypeScript SDK berbeda.

      const generateTransaction =
        casaku.generateQRISv2 as unknown as (
          input: Record<string, unknown>
        ) => Promise<unknown>;

      const casakuPayload: Record<string, unknown> =
        paymentMethod === 'qris'
          ? {
              qr_id: CASAKU_QRIS_ID,
              amount,
              packageIds: CASAKU_PACKAGE_IDS,
              qrType: 'dynamic',
              paymentMethod: 'qris',
              useQris: true,
              useUniqueCode: false,
            }
          : {
              account_id: accountId,
              amount,
              paymentMethod: 'ewallet',
              useUniqueCode: false,
            };

      casakuResult = await generateTransaction.call(
        casaku,
        casakuPayload
      );
    } catch (casakuError) {
      console.error(
        'CASAKU SDK GENERATE ERROR:',
        {
          ...getCasakuErrorDetails(casakuError),
          orderId,
          amount,
          paymentMethod,
          bankProvider,
          hasLicenseKey: Boolean(CASAKU_LICENSE_KEY),
          hasQrisId: Boolean(CASAKU_QRIS_ID),
        }
      );

      return jsonResponse(
        {
          success: false,
          error:
            paymentMethod === 'qris'
              ? 'Casaku gagal membuat QRIS. Silakan coba kembali.'
              : 'Casaku gagal membuat transaksi transfer bank. Silakan coba kembali.',
        },
        502
      );
    }

    // ========================================================
    // 8. NORMALISASI RESPONSE CASAKU
    // ========================================================

    const rootData = asRecord(casakuResult);
    const casakuData = asRecord(rootData?.data) || rootData;

    if (!casakuData) {
      console.error(
        'RESPONSE CASAKU TIDAK VALID:',
        { orderId, paymentMethod }
      );

      return jsonResponse(
        {
          success: false,
          error: 'Respons pembayaran Casaku tidak valid.',
        },
        502
      );
    }

    const casakuTransactionId = firstString(
      casakuData,
      [
        'transactionId',
        'transaction_id',
        'txnId',
        'txn_id',
      ]
    );

    const qrString = firstString(
      casakuData,
      [
        'qr_string',
        'qrString',
        'qr_code',
        'qrCode',
      ]
    );

    const returnedTotalAmount = cleanNumber(
      casakuData.totalAmount ??
      casakuData.total_amount
    );

    // Jika Casaku tidak mengirim totalAmount,
    // gunakan nominal awal karena kode unik dimatikan.
    const totalAmount = returnedTotalAmount || amount;

    const expiredAt = firstString(
      casakuData,
      [
        'expiredAt',
        'expired_at',
        'expiryTime',
        'expiry_time',
      ]
    );

    // Informasi transfer bank dapat berbeda nama field
    // bergantung pada respons SDK/API Casaku.
    const accountNumber = firstString(
      casakuData,
      [
        'account_number',
        'accountNumber',
        'bank_account_number',
        'bankAccountNumber',
        'destination_account',
      ]
    );

    const accountName = firstString(
      casakuData,
      [
        'account_name',
        'accountName',
        'bank_account_name',
        'bankAccountName',
        'destination_name',
      ]
    );

    const returnedBankName = firstString(
      casakuData,
      [
        'bank_name',
        'bankName',
        'provider_name',
        'providerName',
      ]
    );

    const paymentReference = firstString(
      casakuData,
      [
        'reference',
        'reference_number',
        'referenceNumber',
        'payment_code',
        'paymentCode',
        'virtual_account',
        'virtualAccount',
      ]
    );

    const paymentInstruction = firstString(
      casakuData,
      [
        'payment_instruction',
        'paymentInstruction',
        'instruction',
        'instructions',
        'message',
      ]
    );

    if (!casakuTransactionId) {
      console.error(
        'CASAKU TIDAK MEMBERIKAN TRANSACTION ID:',
        {
          orderId,
          paymentMethod,
          responseKeys: Object.keys(casakuData),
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

    if (paymentMethod === 'qris' && !qrString) {
      console.error(
        'CASAKU TIDAK MEMBERIKAN QR STRING:',
        {
          orderId,
          casakuTransactionId,
          responseKeys: Object.keys(casakuData),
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

    if (totalAmount < amount) {
      console.error(
        'NOMINAL CASAKU TIDAK VALID:',
        {
          amount,
          totalAmount,
          casakuTransactionId,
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
    // 9. URL PEMBAYARAN INTERNAL BMA
    // ========================================================

    const paymentUrl =
      `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`;

    const returnUrl =
      `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`;

    const createdAt = new Date().toISOString();

    // ========================================================
    // 10. SIMPAN TRANSAKSI KE SANITY
    // ========================================================

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await sanityClient.create({
        _type: 'donationTransaction',

        orderId,
        casakuTransactionId,

        donorName,
        donorPhone,

        amount,
        totalAmount,

        paymentMethod,
        gatewayPaymentMethod: paymentMethod,

        // QRIS
        qrString: qrString || '',

        // Transfer bank
        bankProvider: bankProvider || '',
        bankName: returnedBankName || bankName,
        accountId: accountId || '',
        accountNumber: accountNumber || '',
        accountName: accountName || '',
        paymentReference: paymentReference || '',
        paymentInstruction: paymentInstruction || '',

        expiredAt,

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
          casakuTransactionId,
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
    // 11. GOOGLE SHEETS (OPSIONAL)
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
              txnId: casakuTransactionId,

              donorName,
              donorPhone: `'${donorPhone}`,

              amount,
              totalAmount,

              programSlug: slug,

              paymentMethod,
              gatewayPaymentMethod: paymentMethod,

              bankProvider: bankProvider || '',
              bankName: returnedBankName || bankName,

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
    // 12. LOG TRANSAKSI
    // ========================================================

    console.log(
      'BMA CASAKU CHECKOUT BERHASIL:',
      {
        sanityId: transactionDocument._id,
        orderId,
        casakuTransactionId,
        slug,
        amount,
        totalAmount,
        paymentMethod,
        bankProvider,
        fundraiser: fundraiserPhone || 'non-afiliasi',
      }
    );

    // ========================================================
    // 13. RESPONSE KE FRONTEND
    // ========================================================

    return jsonResponse({
      success: true,

      orderId,

      txnId: casakuTransactionId,
      casakuTransactionId,

      amount,
      totalAmount,

      paymentMethod,

      qrString: qrString || '',

      bankProvider: bankProvider || '',
      bankName: returnedBankName || bankName,
      accountNumber,
      accountName,
      paymentReference,
      paymentInstruction,

      expiredAt,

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
