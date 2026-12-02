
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

// Inisialisasi SDK Casaku
const casaku = CASAKU_LICENSE_KEY
  ? new Casaku({
      licenseKey: CASAKU_LICENSE_KEY,
    })
  : null;

// ============================================================
// HELPERS
// ============================================================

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
  const random = randomBytes(5).toString('hex').toUpperCase();

  return `INV-BMA-${prefix}-${timestamp}-${random}`;
}

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

function getErrorMessage(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Terjadi kesalahan pada layanan pembayaran.';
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
      console.error('SANITY_API_WRITE_TOKEN belum tersedia.');

      return jsonResponse(
        {
          success: false,
          error: 'Konfigurasi database belum lengkap.',
        },
        500
      );
    }

    if (!casaku || !CASAKU_LICENSE_KEY) {
      console.error('CASAKU_LICENSE_KEY belum tersedia.');

      return jsonResponse(
        {
          success: false,
          error: 'Konfigurasi pembayaran belum lengkap.',
        },
        500
      );
    }

    if (!CASAKU_QRIS_ID) {
      console.error('CASAKU_QRIS_ID belum tersedia.');

      return jsonResponse(
        {
          success: false,
          error: 'ID QRIS DANA belum dikonfigurasi.',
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

    let body: Record<string, unknown>;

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

      body = parsed as Record<string, unknown>;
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
    // 3. NORMALISASI DATA DONATUR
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

    // BMA hanya menggunakan QRIS.
    // Pilihan gateway dari browser tidak digunakan.
    const paymentMethod = 'qris';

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

    // ========================================================
    // 5. BUAT ORDER ID INTERNAL BMA
    // ========================================================

    const orderId = generateOrderId(slug);

    // ========================================================
    // 6. GENERATE QRIS MELALUI SDK CASAKU
    //
    // SDK:
    // npm install casaku
    //
    // QRIS DANA Bisnis:
    // CASAKU_QRIS_ID
    //
    // Package:
    // id.dana
    // ========================================================

    let casakuResult: Awaited<
      ReturnType<typeof casaku.generateQRISv2>
    >;

    try {
      casakuResult = await casaku.generateQRISv2({
        qr_id: CASAKU_QRIS_ID,
        amount,
        packageIds: CASAKU_PACKAGE_IDS,
        qrType: 'dynamic',
        paymentMethod: 'qris',
        useQris: true,

        // Nominal pembayaran sama dengan nominal donasi.
        // Tidak menggunakan kode unik.
        useUniqueCode: false,
      });
    } catch (casakuError) {
      console.error('CASAKU SDK GENERATE ERROR:', {
        message: getErrorMessage(casakuError),
        orderId,
        amount,
      });

      return jsonResponse(
        {
          success: false,
          error:
            'Casaku gagal membuat QRIS. Silakan coba kembali beberapa saat lagi.',
        },
        502
      );
    }

    // ========================================================
    // 7. VALIDASI RESPONSE CASAKU
    // ========================================================

    const casakuData = casakuResult?.data;

    const casakuTransactionId = cleanString(
      casakuData?.transactionId
    );

    const qrString = cleanString(
      casakuData?.qr_string
    );

    const totalAmount = cleanNumber(
      casakuData?.totalAmount
    );

    // Beberapa versi response mungkin menyediakan
    // informasi waktu kedaluwarsa.
    const responseData = casakuData as
      | (typeof casakuData & {
          expiredAt?: string;
          expired_at?: string;
        })
      | undefined;

    const expiredAt = cleanString(
      responseData?.expiredAt ||
      responseData?.expired_at
    );

    if (!casakuTransactionId || !qrString) {
      console.error('RESPONSE CASAKU TIDAK LENGKAP:', {
        hasTransactionId: Boolean(casakuTransactionId),
        hasQrString: Boolean(qrString),
        orderId,
      });

      return jsonResponse(
        {
          success: false,
          error:
            'Casaku tidak memberikan ID transaksi atau QRIS. Silakan coba kembali.',
        },
        502
      );
    }

    if (!totalAmount || totalAmount < amount) {
      console.error('NOMINAL RESPONSE CASAKU TIDAK VALID:', {
        amount,
        totalAmount,
        casakuTransactionId,
      });

      return jsonResponse(
        {
          success: false,
          error: 'Nominal pembayaran dari Casaku tidak valid.',
        },
        502
      );
    }

    // ========================================================
    // 8. URL PEMBAYARAN INTERNAL BMA
    //
    // Halaman pembayaran:
    // app/payment/page.tsx
    //
    // Halaman mengambil data transaksi dari Sanity
    // berdasarkan order_id.
    // ========================================================

    const paymentUrl =
      `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`;

    const returnUrl =
      `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`;

    const createdAt = new Date().toISOString();

    // ========================================================
    // 9. SIMPAN TRANSAKSI PENDING KE SANITY
    // ========================================================

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await sanityClient.create({
        _type: 'donationTransaction',

        // Identitas internal BMA.
        orderId,

        // Identitas transaksi Casaku.
        casakuTransactionId,

        // Data donatur.
        donorName,
        donorPhone,

        // Nominal.
        amount,
        totalAmount,

        // Pembayaran.
        paymentMethod,
        gatewayPaymentMethod: 'qris',
        qrString,
        expiredAt,

        // Status awal.
        status: 'pending',

        // Program.
        slug,
        programSlug: slug,

        // Referral fundraiser.
        fundraiserPhone,

        // URL.
        paymentUrl,
        returnUrl,

        // Gateway.
        source: 'bma.or.id',
        gateway: 'casaku',

        createdAt,
      });
    } catch (sanityError) {
      console.error('GAGAL MENYIMPAN TRANSAKSI SANITY:', {
        message: getErrorMessage(sanityError),
        orderId,
        casakuTransactionId,
      });

      // QRIS mungkin sudah terbentuk di Casaku.
      // Jangan arahkan donatur ke pembayaran jika
      // transaksi internal BMA gagal disimpan.
      return jsonResponse(
        {
          success: false,
          error:
            'QRIS berhasil dibuat, tetapi pencatatan transaksi gagal. Silakan hubungi admin sebelum mencoba kembali.',
        },
        500
      );
    }

    // ========================================================
    // 10. GOOGLE SHEETS (OPSIONAL)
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

              paymentMethod: 'qris',
              gatewayPaymentMethod: 'qris',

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
        // Google Sheets tidak boleh menggagalkan checkout.
        console.error(
          'GOOGLE SHEET SYNC GAGAL:',
          getErrorMessage(sheetError)
        );
      }
    }

    // ========================================================
    // 11. LOG TRANSAKSI
    // ========================================================

    console.log('BMA CASAKU CHECKOUT BERHASIL:', {
      sanityId: transactionDocument._id,
      orderId,
      casakuTransactionId,
      slug,
      amount,
      totalAmount,
      paymentMethod,
      fundraiser: fundraiserPhone || 'non-afiliasi',
    });

    // ========================================================
    // 12. RESPONSE KE FRONTEND
    //
    // Kompatibel dengan CampaignDetailClient.tsx:
    // success, orderId, paymentUrl.
    // ========================================================

    return jsonResponse({
      success: true,

      orderId,

      txnId: casakuTransactionId,
      casakuTransactionId,

      amount,
      totalAmount,

      paymentMethod: 'qris',

      qrString,

      expiredAt,

      paymentUrl,
      returnUrl,

      programSlug: slug,

      gateway: 'casaku',
    });
  } catch (error) {
    console.error('BMA CASAKU CHECKOUT ERROR:', {
      message: getErrorMessage(error),
    });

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
