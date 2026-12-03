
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
    process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd',
  dataset:
    process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  useCdn: false,
  apiVersion: '2026-09-24',
  token: sanityWriteToken,
});

// ============================================================
// ENVIRONMENT
// ============================================================

const CASAKU_WEBHOOK_SECRET =
  process.env.CASAKU_WEBHOOK_SECRET || '';

const FONNTE_TOKEN =
  process.env.FONNTE_API_TOKEN || '';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.bma.or.id'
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
  bankName?: string;
  slug?: string;
  programSlug?: string;
  programName?: string;
  fundraiserPhone?: string;
  fonnteNotificationStatus?: string;
}

interface DonationProgram {
  _id: string;
  _rev?: string;
  title?: string;
  collectedAmount?: number;
  donors?: Array<{
    orderId?: string;
  }>;
}

interface NotificationTransaction {
  _id: string;
  _rev: string;
  orderId?: string;
  donorName?: string;
  donorPhone?: string;
  amount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  bankName?: string;
  paidAt?: string;
  slug?: string;
  programSlug?: string;
  programName?: string;
  fonnteNotificationStatus?: string;
  fonnteNotificationAttemptedAt?: string;
}

// ============================================================
// RESPONSE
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

// ============================================================
// HELPERS
// ============================================================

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

function getPaymentMethod(
  transaction: {
    bankName?: string;
    paymentMethod?: string;
    gatewayPaymentMethod?: string;
  }
): string {
  const method = cleanString(
    transaction.bankName ||
    transaction.paymentMethod ||
    transaction.gatewayPaymentMethod,
    'Pembayaran'
  );

  const normalized = method.toLowerCase();

  if (normalized === 'qris') {
    return 'QRIS';
  }

  if (normalized === 'ewallet') {
    return 'Transfer Bank / E-Wallet';
  }

  return method.toUpperCase();
}

// ============================================================
// CASAKU SIGNATURE VERIFICATION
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
// GET PROGRAM TITLE
// ============================================================

async function getProgramTitle(
  programSlug: string,
  fallback = 'Program Donasi BMA'
): Promise<string> {
  if (!programSlug) {
    return fallback;
  }

  try {
    const query = `
      *[
        _type in ["program", "campaign"] &&
        (
          slug.current == $slug ||
          _id == $slug
        )
      ][0]{
        title
      }
    `;

    const program = await client.fetch<{
      title?: string;
    } | null>(
      query,
      { slug: programSlug }
    );

    return cleanString(program?.title, fallback);
  } catch (error) {
    console.error(
      '[Casaku] Gagal mengambil nama program:',
      error
    );

    return fallback;
  }
}

// ============================================================
// SEND FONNTE NOTIFICATION
// ============================================================

async function sendFonnteNotification(
  targetPhone: string,
  donorName: string,
  amount: number,
  programTitle: string,
  orderId: string,
  paymentMethod: string,
  paidAt: Date
): Promise<boolean> {
  if (!FONNTE_TOKEN) {
    console.error(
      '[Fonnte] FONNTE_API_TOKEN belum dikonfigurasi.'
    );

    return false;
  }

  const formattedPhone = normalizePhone(targetPhone);

  if (!formattedPhone || formattedPhone.length < 10) {
    console.error(
      '[Fonnte] Nomor WhatsApp tidak valid.'
    );

    return false;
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
    `*Baitul Maal Al Muttaqin*\n${SITE_URL}`;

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
        signal: AbortSignal.timeout(6000),
      }
    );

    const result = await response.json().catch(() => null);

    if (!response.ok || result?.status === false) {
      console.error('[Fonnte] Pengiriman gagal:', {
        httpStatus: response.status,
        result,
      });

      return false;
    }

    console.log('[Fonnte] Pengiriman berhasil:', {
      target: formattedPhone,
      result,
    });

    return true;
  } catch (error) {
    console.error(
      '[Fonnte] Notification error:',
      error
    );

    return false;
  }
}

// ============================================================
// FONNTE NOTIFICATION RETRY
//
// Status:
// pending -> sending -> sent
//                    -> failed
//                    -> skipped
//
// Pengiriman menggunakan revision ID untuk mengurangi
// risiko pengiriman WhatsApp secara bersamaan.
// ============================================================

async function processFonnteNotification(
  transactionId: string
): Promise<boolean> {
  const notificationQuery = `
    *[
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
      paidAt,
      slug,
      programSlug,
      programName,
      fonnteNotificationStatus,
      fonnteNotificationAttemptedAt
    }
  `;

  const transaction =
    await client.fetch<NotificationTransaction | null>(
      notificationQuery,
      { id: transactionId }
    );

  if (!transaction) {
    console.error(
      '[Fonnte] Transaksi tidak ditemukan:',
      transactionId
    );

    return false;
  }

  const currentStatus = cleanString(
    transaction.fonnteNotificationStatus,
    'pending'
  ).toLowerCase();

  // Sudah terkirim atau memang tidak ada nomor donatur.
  if (
    currentStatus === 'sent' ||
    currentStatus === 'skipped'
  ) {
    return true;
  }

  // Cegah pengiriman bersamaan.
  if (currentStatus === 'sending') {
    const previousAttempt = Date.parse(
      transaction.fonnteNotificationAttemptedAt || ''
    );

    const age = Date.now() - previousAttempt;

    if (
      Number.isFinite(previousAttempt) &&
      age >= 0 &&
      age < 90000
    ) {
      // Pengiriman lain masih berjalan.
      return true;
    }
  }

  const donorPhone = cleanString(
    transaction.donorPhone
  );

  // Tidak ada nomor WhatsApp.
  if (!donorPhone) {
    try {
      await client
        .patch(transaction._id)
        .ifRevisionId(transaction._rev)
        .set({
          fonnteNotificationStatus: 'skipped',
          fonnteNotificationError:
            'Nomor WhatsApp donatur kosong.',
        })
        .commit();

      return true;
    } catch (error) {
      console.error(
        '[Fonnte] Gagal memperbarui status skipped:',
        error
      );

      return false;
    }
  }

  const attemptedAt = new Date().toISOString();

  // Klaim pengiriman menggunakan revision ID.
  try {
    await client
      .patch(transaction._id)
      .ifRevisionId(transaction._rev)
      .set({
        fonnteNotificationStatus: 'sending',
        fonnteNotificationAttemptedAt: attemptedAt,
        fonnteNotificationError: '',
      })
      .commit();
  } catch (error) {
    console.warn(
      '[Fonnte] Gagal mengambil klaim pengiriman:',
      error
    );

    return false;
  }

  const programSlug = cleanString(
    transaction.programSlug || transaction.slug
  ).toLowerCase();

  const programTitle = await getProgramTitle(
    programSlug,
    cleanString(
      transaction.programName,
      'Program Donasi BMA'
    )
  );

  const paymentMethod = getPaymentMethod(transaction);

  const paidAtRaw = cleanString(
    transaction.paidAt
  );

  const paidAt =
    paidAtRaw && Number.isFinite(Date.parse(paidAtRaw))
      ? new Date(paidAtRaw)
      : new Date();

  const sent = await sendFonnteNotification(
    donorPhone,
    cleanString(
      transaction.donorName,
      'Hamba Allah'
    ),
    cleanAmount(transaction.amount),
    programTitle,
    cleanString(
      transaction.orderId,
      transactionId
    ),
    paymentMethod,
    paidAt
  );

  // Ambil revision terbaru sebelum menyimpan hasil.
  // Ini mengurangi risiko menimpa perubahan proses lain.
  try {
    const latest = await client.fetch<{
      _id: string;
      _rev: string;
    } | null>(
      `
        *[
          _type == "donationTransaction" &&
          _id == $id
        ][0]{
          _id,
          _rev
        }
      `,
      { id: transactionId }
    );

    if (!latest) {
      console.error(
        '[Fonnte] Transaksi hilang setelah pengiriman:',
        transactionId
      );

      return false;
    }

    await client
      .patch(latest._id)
      .ifRevisionId(latest._rev)
      .set({
        fonnteNotificationStatus: sent
          ? 'sent'
          : 'failed',

        fonnteNotificationSentAt: sent
          ? new Date().toISOString()
          : '',

        fonnteNotificationError: sent
          ? ''
          : 'Fonnte gagal mengirim notifikasi. Menunggu percobaan ulang.',
      })
      .commit();
  } catch (error) {
    console.error(
      '[Fonnte] Gagal memperbarui status notifikasi:',
      error
    );

    // Pesan mungkin sudah terkirim, tetapi status belum tercatat.
    // Percobaan berikutnya berpotensi mengirim ulang pesan.
    return false;
  }

  return sent;
}

// ============================================================
// WEBHOOK CASAKU
// ============================================================

export async function POST(request: Request) {
  try {
    // --------------------------------------------------------
    // 1. CEK KONFIGURASI
    // --------------------------------------------------------

    if (!sanityWriteToken) {
      return jsonResponse({
        success: false,
        error: 'Server database configuration error.',
      }, 500);
    }

    if (!CASAKU_WEBHOOK_SECRET) {
      return jsonResponse({
        success: false,
        error: 'Webhook configuration error.',
      }, 500);
    }

    // --------------------------------------------------------
    // 2. BACA RAW BODY
    // --------------------------------------------------------

    const rawBody = await request.text();

    if (!rawBody) {
      return jsonResponse({
        success: false,
        error: 'Empty webhook payload.',
      }, 400);
    }

    // --------------------------------------------------------
    // 3. VERIFIKASI SIGNATURE
    // --------------------------------------------------------

    const signature =
      request.headers.get('x-casaku-signature') || '';

    if (!verifyCasakuSignature(rawBody, signature)) {
      console.warn(
        '[Casaku] Invalid webhook signature.'
      );

      return jsonResponse({
        success: false,
        error: 'Invalid signature.',
      }, 401);
    }

    // --------------------------------------------------------
    // 4. PARSE PAYLOAD
    // --------------------------------------------------------

    let body: CasakuWebhookPayload;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({
        success: false,
        error: 'Invalid JSON payload.',
      }, 400);
    }

    const casakuTransactionId = cleanString(
      body.transactionId
    );

    const webhookAmount = cleanAmount(body.amount);

    const status = cleanString(
      body.status
    ).toLowerCase();

    const paidAtRaw = cleanString(
      body.paidAt
    );

    if (!casakuTransactionId) {
      return jsonResponse({
        success: false,
        error: 'Casaku transaction ID is missing.',
      }, 400);
    }

    // Abaikan callback selain pembayaran berhasil.
    if (status !== 'paid') {
      return jsonResponse({
        success: true,
        ignored: true,
        status,
        message: 'Non-paid status ignored.',
      });
    }

    if (!webhookAmount || webhookAmount < 1) {
      return jsonResponse({
        success: false,
        error: 'Invalid webhook payment amount.',
      }, 400);
    }

    // --------------------------------------------------------
    // 5. CARI TRANSAKSI DI SANITY
    // --------------------------------------------------------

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
        bankName,
        slug,
        programSlug,
        programName,
        fundraiserPhone,
        fonnteNotificationStatus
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

      return jsonResponse({
        success: false,
        error: 'Transaction not found.',
      }, 404);
    }

    const orderId = cleanString(
      transaction.orderId
    );

    if (!orderId) {
      return jsonResponse({
        success: false,
        error: 'Internal order ID is missing.',
      }, 422);
    }

    // --------------------------------------------------------
    // 6. VALIDASI NOMINAL
    // --------------------------------------------------------

    const donationAmount = cleanAmount(
      transaction.amount
    );

    const expectedPaymentAmount = cleanAmount(
      transaction.totalAmount || transaction.amount
    );

    if (
      !donationAmount ||
      donationAmount < 1 ||
      !expectedPaymentAmount
    ) {
      return jsonResponse({
        success: false,
        error: 'Invalid internal transaction amount.',
      }, 422);
    }

    // Webhook harus sesuai dengan nominal yang dibuat Casaku.
    // totalAmount termasuk kode unik jika menggunakan transfer.
    if (webhookAmount !== expectedPaymentAmount) {
      console.error('[Casaku] Amount mismatch:', {
        orderId,
        webhookAmount,
        expectedPaymentAmount,
      });

      return jsonResponse({
        success: false,
        error: 'Payment amount mismatch.',
      }, 422);
    }

    const currentStatus = cleanString(
      transaction.status
    ).toLowerCase();

    // --------------------------------------------------------
    // 7. CEK CALLBACK DUPLIKAT
    // --------------------------------------------------------

    // Jika sudah sukses, jangan menambah akumulasi lagi.
    // Tetap coba kirim notifikasi jika belum berhasil.
    if (
      ['success', 'paid', 'completed'].includes(
        currentStatus
      )
    ) {
      const notificationSent =
        await processFonnteNotification(
          transaction._id
        );

      if (!notificationSent) {
        return jsonResponse({
          success: false,
          duplicate: true,
          orderId,
          notification: 'retry_pending',
          error:
            'Payment is already settled, but WhatsApp notification has not been sent.',
        }, 500);
      }

      return jsonResponse({
        success: true,
        duplicate: true,
        orderId,
        notification: 'processed',
        message: 'Transaction already settled.',
      });
    }

    // Transaksi yang sudah dibatalkan tidak boleh diselesaikan.
    if (
      ['cancel', 'cancelled'].includes(currentStatus)
    ) {
      return jsonResponse({
        success: false,
        error: 'Transaction has been cancelled.',
      }, 409);
    }

    // --------------------------------------------------------
    // 8. CARI PROGRAM
    // --------------------------------------------------------

    const programSlug = cleanString(
      transaction.programSlug || transaction.slug
    ).toLowerCase();

    if (!programSlug) {
      return jsonResponse({
        success: false,
        error: 'Program slug is missing.',
      }, 422);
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
        { slug: programSlug }
      );

    if (!program) {
      console.error(
        '[Casaku] Program not found:',
        programSlug
      );

      return jsonResponse({
        success: false,
        error: 'Donation program not found.',
      }, 404);
    }

    // --------------------------------------------------------
    // 9. SIAPKAN DATA DONASI
    // --------------------------------------------------------

    const donorName = cleanString(
      transaction.donorName,
      'Hamba Allah'
    );

    const paymentMethod = cleanString(
      transaction.paymentMethod ||
      transaction.gatewayPaymentMethod,
      'qris'
    );

    const paidAt =
      paidAtRaw &&
      Number.isFinite(Date.parse(paidAtRaw))
        ? new Date(paidAtRaw)
        : new Date();

    const processedAt = new Date().toISOString();

    const donorKey = `donor-${orderId}`
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 120);

    const donorEntry = {
      _key: donorKey,
      name: donorName,

      // Nominal asli donasi.
      // Kode unik tidak dimasukkan ke akumulasi.
      amount: donationAmount,

      date: getJakartaDate(paidAt),
      orderId,
    };

    // --------------------------------------------------------
    // 10. ATOMIC SETTLEMENT
    // --------------------------------------------------------

    try {
      const sanityTransaction = client.transaction();

      // Update transaksi dengan revision ID.
      // Jika callback paralel memakai revision lama,
      // hanya satu proses yang dapat mengubah status.
      sanityTransaction.patch(
        transaction._id,
        (patch) =>
          patch
            .ifRevisionId(transaction._rev)
            .set({
              status: 'success',
              gateway: 'casaku',

              // Pertahankan metode pembayaran dari checkout.
              paymentMethod,
              gatewayPaymentMethod: paymentMethod,

              paidAt: paidAt.toISOString(),
              webhookProcessedAt: processedAt,

              fonnteNotificationStatus:
                cleanString(
                  transaction.fonnteNotificationStatus,
                  'pending'
                ) || 'pending',
            })
      );

      // Tambahkan akumulasi dan data donatur dalam
      // transaksi Sanity yang sama.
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
        '[Casaku] Settlement committed:',
        {
          orderId,
          casakuTransactionId,
          donationAmount,
          webhookAmount,
          expectedPaymentAmount,
          paymentMethod,
          programSlug,
        }
      );
    } catch (commitError) {
      // Periksa apakah callback paralel sudah lebih dahulu
      // menyelesaikan transaksi.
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
          { id: transaction._id }
        );

      const latestStatus = cleanString(
        latestTransaction?.status
      ).toLowerCase();

      if (
        ['success', 'paid', 'completed'].includes(
          latestStatus
        )
      ) {
        const notificationSent =
          await processFonnteNotification(
            transaction._id
          );

        if (!notificationSent) {
          return jsonResponse({
            success: false,
            duplicate: true,
            orderId,
            error:
              'Settlement succeeded but WhatsApp notification is pending.',
          }, 500);
        }

        return jsonResponse({
          success: true,
          duplicate: true,
          orderId,
          message: 'Transaction already settled.',
        });
      }

      console.error(
        '[Casaku] Sanity settlement failed:',
        commitError
      );

      return jsonResponse({
        success: false,
        error: 'Settlement failed. Please retry.',
      }, 500);
    }

    // --------------------------------------------------------
    // 11. KIRIM NOTIFIKASI WHATSAPP
    // --------------------------------------------------------

    const notificationSent =
      await processFonnteNotification(
        transaction._id
      );

    if (!notificationSent) {
      // Pembayaran sudah tercatat.
      // Callback ulang tidak akan menambah donasi lagi.
      // Casaku dapat mencoba mengirim webhook kembali.
      return jsonResponse({
        success: false,
        orderId,
        status: 'success',
        notification: 'failed',
        error:
          'Payment settled, but WhatsApp notification failed. Retry required.',
      }, 500);
    }

    // --------------------------------------------------------
    // 12. BERHASIL
    // --------------------------------------------------------

    return jsonResponse({
      success: true,
      message: 'Casaku webhook processed successfully.',
      orderId,
      transactionId: casakuTransactionId,
      amount: donationAmount,
      totalAmount: expectedPaymentAmount,
      paymentMethod,
      status: 'success',
      notification: 'sent',
    });
  } catch (error) {
    console.error(
      '[Casaku] Critical webhook error:',
      error
    );

    return jsonResponse({
      success: false,
      error: 'Internal webhook processing error.',
    }, 500);
  }
}
