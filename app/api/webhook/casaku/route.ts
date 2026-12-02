
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// ============================================================
// SANITY CONFIGURATION
// ============================================================

const sanityWriteToken =
  process.env.SANITY_API_WRITE_TOKEN || '';

const client = createClient({
  projectId:
    process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||
    'im4qx3kd',

  dataset:
    process.env.NEXT_PUBLIC_SANITY_DATASET ||
    'production',

  useCdn: false,
  apiVersion: '2026-09-24',
  token: sanityWriteToken,
});

// ============================================================
// CASAKU CONFIGURATION
// ============================================================

const CASAKU_WEBHOOK_SECRET =
  process.env.CASAKU_WEBHOOK_SECRET || '';

const FONNTE_TOKEN =
  process.env.FONNTE_API_TOKEN || '';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://www.bma.or.id'
).replace(/\/$/, '');

// ============================================================
// TYPES
// ============================================================

interface CasakuWebhookPayload {
  transactionId?: string;
  amount?: number | string;
  packageName?: string;
  appName?: string;
  status?: string;
  paidAt?: string;
}

interface DonationTransaction {
  _id: string;
  _rev: string;
  orderId?: string;
  casakuTransactionId?: string;
  status?: string;
  donorName?: string;
  donorPhone?: string;
  amount?: number;
  totalAmount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  slug?: string;
  programSlug?: string;
  fundraiserPhone?: string;
}

interface DonationProgram {
  _id: string;
  title?: string;
  collectedAmount?: number;
  donors?: Array<{
    orderId?: string;
  }>;
}

// ============================================================
// HELPERS
// ============================================================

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

function cleanString(
  value: unknown,
  fallback = ''
): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  return value.trim() || fallback;
}

function cleanAmount(value: unknown): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 0;
  }

  return Math.floor(number);
}

function normalizePhone(value: unknown): string {
  let phone = String(value ?? '').replace(/[^0-9]/g, '');

  if (phone.startsWith('0')) {
    phone = `62${phone.slice(1)}`;
  } else if (phone.startsWith('8')) {
    phone = `62${phone}`;
  }

  return phone;
}

function getJakartaDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

function getJakartaTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

// ============================================================
// CASAKU SIGNATURE VERIFICATION
//
// HMAC-SHA256
// Header: X-Casaku-Signature
// Message: RAW BODY
// ============================================================

function verifyCasakuSignature(
  rawBody: string,
  signature: string
): boolean {
  if (!CASAKU_WEBHOOK_SECRET || !signature) {
    return false;
  }

  try {
    const expected = createHmac(
      'sha256',
      CASAKU_WEBHOOK_SECRET
    )
      .update(rawBody, 'utf8')
      .digest();

    const normalizedSignature = signature.trim();

    if (!/^[a-fA-F0-9]{64}$/.test(normalizedSignature)) {
      return false;
    }

    const received = Buffer.from(
      normalizedSignature,
      'hex'
    );

    if (received.length !== expected.length) {
      return false;
    }

    return timingSafeEqual(received, expected);
  } catch (error) {
    console.error(
      '[Casaku] Signature verification error:',
      error
    );

    return false;
  }
}

// ============================================================
// FONNTE NOTIFICATION
// ============================================================

async function sendFonnteNotification(
  targetPhone: string,
  donorName: string,
  amount: number,
  programTitle: string,
  orderId: string,
  paymentMethod: string,
  paidAt: Date
): Promise<void> {
  if (!FONNTE_TOKEN) {
    console.warn(
      '[Fonnte] FONNTE_API_TOKEN belum dikonfigurasi.'
    );

    return;
  }

  const formattedPhone = normalizePhone(targetPhone);

  if (!formattedPhone || formattedPhone.length < 10) {
    console.warn(
      '[Fonnte] Nomor WhatsApp tidak valid.'
    );

    return;
  }

  const date = getJakartaDate(paidAt);
  const time = getJakartaTime(paidAt);

  const message =
    `*DONASI BERHASIL DITERIMA* 🎉\n\n` +
    `Alhamdulillah, jazakumullahu khairan *${donorName}*! 🙏\n\n` +
    `Donasi Anda telah berhasil kami verifikasi.\n\n` +
    `📝 *No. Invoice:* ${orderId}\n` +
    `📌 *Program:* ${programTitle}\n` +
    `💰 *Nominal:* Rp ${amount.toLocaleString('id-ID')}\n` +
    `💳 *Metode:* ${paymentMethod}\n` +
    `⏰ *Tanggal:* ${date} - ${time} WIB\n\n` +
    `Semoga menjadi amal jariyah yang berlipat ganda, ` +
    `mendatangkan keberkahan, serta diberikan ganti yang ` +
    `lebih baik oleh Allah SWT. Aamiin ya Rabbal 'alamin. 🤲\n\n` +
    `*Baitul Maal Al Muttaqin*\n` +
    `${SITE_URL}`;

  try {
    const response = await fetch(
      'https://api.fonnte.com/send',
      {
        method: 'POST',

        headers: {
          Authorization: FONNTE_TOKEN,
          'Content-Type': 'application/json',
        },

        body: JSON.stringify({
          target: formattedPhone,
          message,
          countryCode: '62',
        }),

        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      }
    );

    const result = await response
      .json()
      .catch(() => null);

    if (!response.ok) {
      console.error(
        '[Fonnte] HTTP Error:',
        response.status,
        result
      );

      return;
    }

    console.log(
      '[Fonnte] Notification response:',
      result
    );
  } catch (error) {
    console.error(
      '[Fonnte] Notification error:',
      error
    );
  }
}

// ============================================================
// WEBHOOK CASAKU
// ============================================================

export async function POST(request: Request) {
  try {
    // ========================================================
    // 1. VALIDASI ENVIRONMENT
    // ========================================================

    if (!sanityWriteToken) {
      console.error(
        '[Casaku] SANITY_API_WRITE_TOKEN tidak tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          error: 'Server database configuration error.',
        },
        500
      );
    }

    if (!CASAKU_WEBHOOK_SECRET) {
      console.error(
        '[Casaku] CASAKU_WEBHOOK_SECRET tidak tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          error: 'Webhook configuration error.',
        },
        500
      );
    }

    // ========================================================
    // 2. AMBIL RAW BODY
    //
    // Jangan gunakan request.json() sebelum verifikasi
    // signature karena HMAC menggunakan raw body.
    // ========================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return jsonResponse(
        {
          success: false,
          error: 'Empty webhook payload.',
        },
        400
      );
    }

    // ========================================================
    // 3. VERIFIKASI SIGNATURE
    // ========================================================

    const signature =
      request.headers.get('x-casaku-signature') || '';

    const signatureValid = verifyCasakuSignature(
      rawBody,
      signature
    );

    if (!signatureValid) {
      console.warn(
        '[Casaku] Invalid webhook signature.'
      );

      return jsonResponse(
        {
          success: false,
          error: 'Invalid signature.',
        },
        401
      );
    }

    // ========================================================
    // 4. PARSE PAYLOAD
    // ========================================================

    let body: CasakuWebhookPayload;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse(
        {
          success: false,
          error: 'Invalid JSON payload.',
        },
        400
      );
    }

    const casakuTransactionId = cleanString(
      body.transactionId
    );

    const webhookAmount = cleanAmount(
      body.amount
    );

    const status = cleanString(
      body.status
    ).toLowerCase();

    const paidAtRaw = cleanString(
      body.paidAt
    );

    if (!casakuTransactionId) {
      return jsonResponse(
        {
          success: false,
          error: 'Casaku transaction ID is missing.',
        },
        400
      );
    }

    // ========================================================
    // 5. STATUS PEMBAYARAN
    // ========================================================

    if (status !== 'paid') {
      console.log(
        '[Casaku] Non-paid status ignored:',
        {
          casakuTransactionId,
          status,
        }
      );

      return jsonResponse({
        success: true,
        ignored: true,
        status,
        message: 'Non-paid status ignored.',
      });
    }

    if (!webhookAmount || webhookAmount < 1) {
      return jsonResponse(
        {
          success: false,
          error: 'Invalid webhook payment amount.',
        },
        400
      );
    }

    // ========================================================
    // 6. CARI TRANSAKSI DI SANITY
    //
    // Checkout BMA menyimpan:
    // casakuTransactionId
    // orderId
    // amount
    // totalAmount
    // ========================================================

    const transactionQuery = `
      *[
        _type == "donationTransaction" &&
        casakuTransactionId == $transactionId
      ][0]{
        _id,
        _rev,
        orderId,
        casakuTransactionId,
        status,
        donorName,
        donorPhone,
        amount,
        totalAmount,
        paymentMethod,
        gatewayPaymentMethod,
        slug,
        programSlug,
        fundraiserPhone
      }
    `;

    const transaction =
      await client.fetch<DonationTransaction | null>(
        transactionQuery,
        {
          transactionId: casakuTransactionId,
        }
      );

    if (!transaction) {
      console.warn(
        '[Casaku] Transaction not found:',
        casakuTransactionId
      );

      return jsonResponse(
        {
          success: false,
          error: 'Transaction not found.',
        },
        404
      );
    }

    const orderId = cleanString(
      transaction.orderId
    );

    if (!orderId) {
      return jsonResponse(
        {
          success: false,
          error: 'Internal order ID is missing.',
        },
        422
      );
    }

    // ========================================================
    // 7. IDEMPOTENCY
    //
    // Jangan proses transaksi sukses dua kali.
    // ========================================================

    const currentStatus = cleanString(
      transaction.status
    ).toLowerCase();

    if (
      currentStatus === 'success' ||
      currentStatus === 'paid' ||
      currentStatus === 'completed'
    ) {
      console.log(
        '[Casaku] Transaction already processed:',
        orderId
      );

      return jsonResponse({
        success: true,
        duplicate: true,
        orderId,
        message: 'Transaction already processed.',
      });
    }

    // Transaksi canceled tidak boleh diselesaikan.
    if (currentStatus === 'cancel' || currentStatus === 'cancelled') {
      return jsonResponse(
        {
          success: false,
          error: 'Transaction has been cancelled.',
        },
        409
      );
    }

    // ========================================================
    // 8. VALIDASI NOMINAL
    //
    // Checkout BMA menggunakan useUniqueCode: false.
    // Jadi totalAmount harus sama dengan nominal webhook.
    // ========================================================

    const donationAmount = cleanAmount(
      transaction.amount
    );

    const expectedPaymentAmount = cleanAmount(
      transaction.totalAmount || transaction.amount
    );

    if (
      !donationAmount ||
      !expectedPaymentAmount
    ) {
      console.error(
        '[Casaku] Invalid internal transaction amount:',
        orderId
      );

      return jsonResponse(
        {
          success: false,
          error: 'Invalid internal transaction amount.',
        },
        422
      );
    }

    if (webhookAmount !== expectedPaymentAmount) {
      console.error(
        '[Casaku] Amount mismatch:',
        {
          orderId,
          casakuTransactionId,
          webhookAmount,
          expectedPaymentAmount,
        }
      );

      return jsonResponse(
        {
          success: false,
          error: 'Payment amount mismatch.',
        },
        422
      );
    }

    // ========================================================
    // 9. CARI PROGRAM
    // ========================================================

    const programSlug = cleanString(
      transaction.programSlug || transaction.slug
    ).toLowerCase();

    if (!programSlug) {
      return jsonResponse(
        {
          success: false,
          error: 'Program slug is missing.',
        },
        422
      );
    }

    const programQuery = `
      *[
        _type in ["program", "campaign"] &&
        (
          slug.current == $slug ||
          _id == $slug
        )
      ][0]{
        _id,
        _rev,
        title,
        collectedAmount,
        donors
      }
    `;

    const program =
      await client.fetch<DonationProgram | null>(
        programQuery,
        {
          slug: programSlug,
        }
      );

    if (!program) {
      console.error(
        '[Casaku] Program not found:',
        programSlug
      );

      return jsonResponse(
        {
          success: false,
          error: 'Donation program not found.',
        },
        404
      );
    }

    // ========================================================
    // 10. NORMALISASI DATA DONATUR
    // ========================================================

    const donorName = cleanString(
      transaction.donorName,
      'Hamba Allah'
    );

    const donorPhone = cleanString(
      transaction.donorPhone
    );

    const paymentMethod = cleanString(
      transaction.paymentMethod ||
      transaction.gatewayPaymentMethod,
      'qris'
    ).toUpperCase();

    const paidAt = paidAtRaw &&
      Number.isFinite(Date.parse(paidAtRaw))
        ? new Date(paidAtRaw)
        : new Date();

    const processedAt = new Date().toISOString();

    const currentDate = getJakartaDate(paidAt);

    // ========================================================
    // 11. DATA DONATUR PROGRAM
    // ========================================================

    const donorKey = `donor-${orderId}`
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 120);

    const donorEntry = {
      _key: donorKey,
      name: donorName,
      amount: donationAmount,
      date: currentDate,
      orderId,
    };

    // ========================================================
    // 12. ATOMIC SANITY TRANSACTION
    //
    // Update status transaksi dan total program
    // dalam satu transaksi Sanity.
    //
    // ifRevisionId mencegah dua webhook paralel
    // menambahkan donasi dua kali.
    // ========================================================

    try {
      const sanityTransaction = client.transaction();

      // A. Update transaksi donasi.
      sanityTransaction.patch(
        transaction._id,
        (patch) =>
          patch
            .ifRevisionId(transaction._rev)
            .set({
              status: 'success',
              gateway: 'casaku',
              paymentMethod: 'qris',
              gatewayPaymentMethod: 'qris',
              paidAt: paidAt.toISOString(),
              webhookProcessedAt: processedAt,
            })
      );

      // B. Update akumulasi program.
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
            .append('donors', [donorEntry])
      );

      await sanityTransaction.commit();

      console.log(
        '[Casaku] Settlement successfully committed:',
        {
          orderId,
          casakuTransactionId,
          donationAmount,
          programSlug,
        }
      );
    } catch (commitError) {
      // Cek apakah callback paralel sudah berhasil.
      const latestTransaction =
        await client.fetch<{
          status?: string;
        } | null>(
          `
            *[
              _type == "donationTransaction" &&
              _id == $id
            ][0]{
              status
            }
          `,
          {
            id: transaction._id,
          }
        );

      const latestStatus = cleanString(
        latestTransaction?.status
      ).toLowerCase();

      if (
        latestStatus === 'success' ||
        latestStatus === 'paid' ||
        latestStatus === 'completed'
      ) {
        console.log(
          '[Casaku] Duplicate callback already settled:',
          orderId
        );

        return jsonResponse({
          success: true,
          duplicate: true,
          orderId,
        });
      }

      console.error(
        '[Casaku] Sanity settlement failed:',
        commitError
      );

      return jsonResponse(
        {
          success: false,
          error: 'Settlement failed. Please retry.',
        },
        500
      );
    }

    // ========================================================
    // 13. FONNTE NOTIFICATION
    //
    // Dilakukan setelah settlement berhasil.
    // ========================================================

    if (donorPhone) {
      await sendFonnteNotification(
        donorPhone,
        donorName,
        donationAmount,
        cleanString(program.title, 'Program Kebaikan'),
        orderId,
        paymentMethod,
        paidAt
      );
    } else {
      console.warn(
        '[Casaku] Donor phone is empty:',
        orderId
      );
    }

    // ========================================================
    // 14. SUCCESS RESPONSE
    // ========================================================

    return jsonResponse({
      success: true,
      message: 'Casaku webhook processed successfully.',
      orderId,
      transactionId: casakuTransactionId,
      amount: donationAmount,
      status: 'success',
    });
  } catch (error) {
    console.error(
      '[Casaku] Critical webhook error:',
      error
    );

    return jsonResponse(
      {
        success: false,
        error: 'Internal webhook processing error.',
      },
      500
    );
  }
}
