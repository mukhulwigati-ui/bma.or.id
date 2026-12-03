
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// ============================================================
// CONFIGURATION
// ============================================================

const SANITY_TOKEN = process.env.SANITY_API_WRITE_TOKEN || '';
const WEBHOOK_SECRET = process.env.CASAKU_WEBHOOK_SECRET || '';
const FONNTE_TOKEN = process.env.FONNTE_API_TOKEN || '';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.bma.or.id'
).replace(/\/$/, '');

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd',
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-09-24',
  useCdn: false,
  token: SANITY_TOKEN,
});

// ============================================================
// TYPES
// ============================================================

interface WebhookPayload {
  transactionId?: string;
  amount?: number | string;
  packageName?: string;
  appName?: string;
  status?: string;
  paidAt?: string;
}

interface Transaction {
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
  bankName?: string;
  slug?: string;
  programSlug?: string;
  programName?: string;
  fonnteNotificationStatus?: string;
}

interface Program {
  _id: string;
  title?: string;
}

// ============================================================
// RESPONSE
// ============================================================

function response(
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

// ============================================================
// HELPERS
// ============================================================

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim()
    ? value.trim()
    : fallback;
}

function amount(value: unknown): number {
  const result = Number(value);
  return Number.isFinite(result) ? Math.floor(result) : 0;
}

function normalizePhone(value: unknown): string {
  let phone = String(value ?? '').replace(/\D/g, '');

  if (phone.startsWith('0')) {
    phone = `62${phone.slice(1)}`;
  } else if (phone.startsWith('8')) {
    phone = `62${phone}`;
  }

  return phone;
}

function jakartaDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

function jakartaTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

function paymentLabel(transaction: Transaction): string {
  const method = str(
    transaction.bankName ||
    transaction.paymentMethod ||
    transaction.gatewayPaymentMethod,
    'QRIS'
  );

  if (method.toLowerCase() === 'qris') return 'QRIS';
  if (method.toLowerCase() === 'ewallet') {
    return 'Transfer Bank / E-Wallet';
  }

  return method.toUpperCase();
}

function isPaid(status: unknown): boolean {
  return ['success', 'paid', 'completed'].includes(
    str(status).toLowerCase()
  );
}

// ============================================================
// CASAKU SIGNATURE
// ============================================================

function verifySignature(
  rawBody: string,
  signature: string
): boolean {
  if (!WEBHOOK_SECRET || !signature) return false;

  try {
    const normalized = signature.trim();

    if (!/^[a-fA-F0-9]{64}$/.test(normalized)) {
      return false;
    }

    const expected = createHmac('sha256', WEBHOOK_SECRET)
      .update(rawBody, 'utf8')
      .digest();

    const received = Buffer.from(normalized, 'hex');

    return (
      received.length === expected.length &&
      timingSafeEqual(received, expected)
    );
  } catch (error) {
    console.error('[Casaku] Signature error:', error);
    return false;
  }
}

// ============================================================
// GET PROGRAM TITLE
// ============================================================

async function getProgramTitle(
  slug: string,
  fallback: string
): Promise<string> {
  if (!slug) return fallback;

  try {
    const result = await client.fetch<{ title?: string } | null>(
      `*[
        _type in ["program", "campaign"] &&
        (slug.current == $slug || _id == $slug)
      ][0]{title}`,
      { slug }
    );

    return str(result?.title, fallback);
  } catch (error) {
    console.error('[Casaku] Program title error:', error);
    return fallback;
  }
}

// ============================================================
// FONNTE NOTIFICATION
// ============================================================

async function sendFonnte(
  transaction: Transaction,
  paidAt: Date
): Promise<boolean> {
  if (!FONNTE_TOKEN) {
    console.warn('[Fonnte] Token belum dikonfigurasi.');
    return false;
  }

  const phone = normalizePhone(transaction.donorPhone);

  if (!phone || phone.length < 10) {
    console.warn('[Fonnte] Nomor donatur tidak valid.');
    return false;
  }

  const programSlug = str(
    transaction.programSlug || transaction.slug
  ).toLowerCase();

  const programTitle = await getProgramTitle(
    programSlug,
    str(transaction.programName, 'Program Donasi BMA')
  );

  const donorName = str(transaction.donorName, 'Hamba Allah');
  const orderId = str(transaction.orderId, transaction._id);
  const donationAmount = amount(transaction.amount);

  const message =
    `*DONASI BERHASIL DITERIMA* 🎉\n\n` +
    `Alhamdulillah, jazakumullahu khairan *${donorName}*.\n\n` +
    `Donasi Anda telah berhasil kami verifikasi.\n\n` +
    `📝 *No. Invoice:* ${orderId}\n` +
    `📌 *Program:* ${programTitle}\n` +
    `💰 *Nominal:* Rp ${donationAmount.toLocaleString('id-ID')}\n` +
    `💳 *Metode:* ${paymentLabel(transaction)}\n` +
    `⏰ *Tanggal:* ${jakartaDate(paidAt)} - ${jakartaTime(paidAt)} WIB\n\n` +
    `Semoga menjadi amal jariyah yang berlipat ganda dan mendatangkan keberkahan. Aamiin.\n\n` +
    `*Baitul Maal Al Muttaqin*\n${SITE_URL}`;

  try {
    const res = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: FONNTE_TOKEN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: phone,
        message,
        countryCode: '62',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    const result = await res.json().catch(() => null);

    if (!res.ok || result?.status === false) {
      console.error('[Fonnte] Gagal:', {
        status: res.status,
        result,
      });
      return false;
    }

    return true;
  } catch (error) {
    console.error('[Fonnte] Error:', error);
    return false;
  }
}

// ============================================================
// PROCESS WHATSAPP NOTIFICATION
// ============================================================

async function processNotification(
  transactionId: string,
  paidAt: Date
): Promise<boolean> {
  try {
    const transaction = await client.fetch<Transaction | null>(
      `*[
        _type == "donationTransaction" &&
        _id == $id
      ][0]{
        _id,
        _rev,
        orderId,
        donorName,
        donorPhone,
        amount,
        paymentMethod,
        gatewayPaymentMethod,
        bankName,
        slug,
        programSlug,
        programName,
        fonnteNotificationStatus
      }`,
      { id: transactionId }
    );

    if (!transaction) return false;

    const current = str(
      transaction.fonnteNotificationStatus,
      'pending'
    ).toLowerCase();

    if (current === 'sent' || current === 'skipped') {
      return true;
    }

    if (!str(transaction.donorPhone)) {
      await client
        .patch(transaction._id)
        .set({
          fonnteNotificationStatus: 'skipped',
          fonnteNotificationError: 'Nomor WhatsApp kosong.',
        })
        .commit();

      return true;
    }

    // Klaim pengiriman agar callback bersamaan tidak
    // mengirim pesan yang sama secara bersamaan.
    const claimedAt = new Date().toISOString();

    await client
      .patch(transaction._id)
      .ifRevisionId(transaction._rev)
      .set({
        fonnteNotificationStatus: 'sending',
        fonnteNotificationAttemptedAt: claimedAt,
        fonnteNotificationError: '',
      })
      .commit();

    const sent = await sendFonnte(transaction, paidAt);

    const latest = await client.fetch<{
      _id: string;
      _rev: string;
    } | null>(
      `*[_type == "donationTransaction" && _id == $id][0]{
        _id,
        _rev
      }`,
      { id: transactionId }
    );

    if (!latest) return false;

    await client
      .patch(latest._id)
      .ifRevisionId(latest._rev)
      .set({
        fonnteNotificationStatus: sent ? 'sent' : 'failed',
        fonnteNotificationSentAt: sent
          ? new Date().toISOString()
          : '',
        fonnteNotificationError: sent
          ? ''
          : 'Pengiriman WhatsApp gagal. Perlu percobaan ulang.',
      })
      .commit();

    return sent;
  } catch (error) {
    console.error('[Fonnte] Notification processing error:', error);
    return false;
  }
}

// ============================================================
// CASAKU WEBHOOK
// ============================================================

export async function POST(request: Request) {
  try {
    // 1. CONFIGURATION
    if (!SANITY_TOKEN) {
      console.error('[Casaku] SANITY_API_WRITE_TOKEN kosong.');
      return response({
        success: false,
        error: 'Database configuration error.',
      }, 500);
    }

    if (!WEBHOOK_SECRET) {
      console.error('[Casaku] CASAKU_WEBHOOK_SECRET kosong.');
      return response({
        success: false,
        error: 'Webhook configuration error.',
      }, 500);
    }

    // 2. RAW BODY
    const rawBody = await request.text();

    if (!rawBody) {
      return response({
        success: false,
        error: 'Empty webhook payload.',
      }, 400);
    }

    // 3. SIGNATURE
    const signature =
      request.headers.get('x-casaku-signature') || '';

    if (!verifySignature(rawBody, signature)) {
      console.warn('[Casaku] Signature tidak valid.');

      return response({
        success: false,
        error: 'Invalid signature.',
      }, 401);
    }

    // 4. PARSE
    let body: WebhookPayload;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return response({
        success: false,
        error: 'Invalid JSON.',
      }, 400);
    }

    const casakuId = str(body.transactionId);
    const webhookStatus = str(body.status).toLowerCase();
    const webhookAmount = amount(body.amount);

    if (!casakuId) {
      return response({
        success: false,
        error: 'Transaction ID is missing.',
      }, 400);
    }

    // Casaku mengirim webhook ketika status paid.
    if (webhookStatus !== 'paid') {
      return response({
        success: true,
        ignored: true,
        status: webhookStatus,
      });
    }

    if (webhookAmount < 1) {
      return response({
        success: false,
        error: 'Invalid payment amount.',
      }, 400);
    }

    // 5. FIND TRANSACTION
    const transaction = await client.fetch<Transaction | null>(
      `*[
        _type == "donationTransaction" &&
        casakuTransactionId == $casakuId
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
        bankName,
        slug,
        programSlug,
        programName,
        fonnteNotificationStatus
      }`,
      { casakuId }
    );

    if (!transaction) {
      console.error('[Casaku] Transaksi tidak ditemukan:', casakuId);

      return response({
        success: false,
        error: 'Transaction not found in BMA.',
      }, 404);
    }

    const orderId = str(transaction.orderId);

    if (!orderId) {
      return response({
        success: false,
        error: 'Internal order ID is missing.',
      }, 422);
    }

    // 6. VALIDATE AMOUNT
    const donationAmount = amount(transaction.amount);

    // Casaku mengirim nominal total pembayaran.
    // Untuk transaksi berkode unik, nominal ini dapat berbeda
    // dari nominal donasi asli.
    const expectedAmount = amount(
      transaction.totalAmount || transaction.amount
    );

    if (
      donationAmount < 1 ||
      expectedAmount < 1 ||
      webhookAmount !== expectedAmount
    ) {
      console.error('[Casaku] Nominal tidak cocok:', {
        orderId,
        webhookAmount,
        expectedAmount,
        donationAmount,
      });

      return response({
        success: false,
        error: 'Payment amount mismatch.',
      }, 422);
    }

    const paidAtRaw = str(body.paidAt);
    const paidAt =
      paidAtRaw && Number.isFinite(Date.parse(paidAtRaw))
        ? new Date(paidAtRaw)
        : new Date();

    // 7. DUPLICATE CALLBACK
    // Jika sudah sukses, jangan menambah akumulasi lagi.
    if (isPaid(transaction.status)) {
      const notificationSent = await processNotification(
        transaction._id,
        paidAt
      );

      console.log('[Casaku] Callback duplikat:', {
        orderId,
        notificationSent,
      });

      // Pembayaran sudah sukses. Kegagalan Fonnte tidak boleh
      // membuat Casaku menganggap pembayaran gagal.
      return response({
        success: true,
        duplicate: true,
        orderId,
        status: 'success',
        notification: notificationSent ? 'sent' : 'pending',
      });
    }

    // 8. CANCELLED TRANSACTION
    if (
      ['cancel', 'cancelled', 'canceled'].includes(
        str(transaction.status).toLowerCase()
      )
    ) {
      return response({
        success: false,
        error: 'Transaction has been cancelled.',
      }, 409);
    }

    // 9. FIND PROGRAM
    const programSlug = str(
      transaction.programSlug || transaction.slug
    ).toLowerCase();

    if (!programSlug) {
      return response({
        success: false,
        error: 'Program slug is missing.',
      }, 422);
    }

    const program = await client.fetch<Program | null>(
      `*[
        _type in ["program", "campaign"] &&
        (slug.current == $slug || _id == $slug)
      ][0]{
        _id,
        title
      }`,
      { slug: programSlug }
    );

    if (!program) {
      console.error('[Casaku] Program tidak ditemukan:', programSlug);

      return response({
        success: false,
        error: 'Donation program not found.',
      }, 404);
    }

    // 10. PREPARE DONOR
    const donorName = str(transaction.donorName, 'Hamba Allah');
    const donorKey = `donor-${orderId}`
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 120);

    const donorEntry = {
      _key: donorKey,
      name: donorName,
      amount: donationAmount,
      date: jakartaDate(paidAt),
      orderId,
    };

    const processedAt = new Date().toISOString();

    const method = str(
      transaction.paymentMethod ||
      transaction.gatewayPaymentMethod,
      'qris'
    );

    // 11. ATOMIC SETTLEMENT
    // Perubahan status transaksi dan akumulasi program
    // disimpan dalam satu transaksi Sanity.
    try {
      const sanityTransaction = client.transaction();

      sanityTransaction.patch(
        transaction._id,
        (patch) =>
          patch
            .ifRevisionId(transaction._rev)
            .set({
              status: 'success',
              gateway: 'casaku',
              paymentMethod: method,
              gatewayPaymentMethod: method,
              paidAt: paidAt.toISOString(),
              webhookProcessedAt: processedAt,
              fonnteNotificationStatus: 'pending',
              fonnteNotificationError: '',
            })
      );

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

      console.log('[Casaku] Pembayaran berhasil dicatat:', {
        orderId,
        casakuId,
        donationAmount,
        webhookAmount,
        programSlug,
      });
    } catch (commitError) {
      // Callback bersamaan mungkin sudah menyelesaikan transaksi.
      const latest = await client.fetch<{
        status?: string;
      } | null>(
        `*[_type == "donationTransaction" && _id == $id][0]{
          status
        }`,
        { id: transaction._id }
      );

      if (isPaid(latest?.status)) {
        const notificationSent = await processNotification(
          transaction._id,
          paidAt
        );

        return response({
          success: true,
          duplicate: true,
          orderId,
          status: 'success',
          notification: notificationSent ? 'sent' : 'pending',
        });
      }

      console.error('[Casaku] Settlement gagal:', commitError);

      return response({
        success: false,
        error: 'Failed to save payment settlement.',
      }, 500);
    }

    // 12. WHATSAPP
    // Pembayaran sudah tersimpan sebagai success.
    // Kegagalan Fonnte tidak boleh membatalkan pembayaran.
    const notificationSent = await processNotification(
      transaction._id,
      paidAt
    );

    // 13. SUCCESS RESPONSE
    return response({
      success: true,
      message: 'Payment successfully settled.',
      orderId,
      transactionId: casakuId,
      amount: donationAmount,
      totalAmount: expectedAmount,
      status: 'success',
      notification: notificationSent ? 'sent' : 'pending',
    });
  } catch (error) {
    console.error('[Casaku] Critical webhook error:', error);

    return response({
      success: false,
      error: 'Internal webhook processing error.',
    }, 500);
  }
}
