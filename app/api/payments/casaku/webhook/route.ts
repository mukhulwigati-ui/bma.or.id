import { NextResponse } from 'next/server';
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import {
  getDonationByTransactionId,
  settleCasakuWebhook,
  legacySettlementOwnsEffects,
} from '@/lib/payments/casaku-settlement';
import { notifyDonationSuccess } from '@/lib/payments/casaku-whatsapp';
import { syncDonationToSheets } from '@/lib/payments/casaku-sheets';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// ============================================================
// CONFIGURATION
// ============================================================

const CASAKU_WEBHOOK_SECRET =
  process.env.CASAKU_WEBHOOK_SECRET || '';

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

// ============================================================
// RESPONSE HELPER
// ============================================================

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

// ============================================================
// NORMALIZATION
// ============================================================

function cleanString(value: unknown): string {
  return typeof value === 'string'
    ? value.trim()
    : String(value ?? '').trim();
}

function cleanNumber(value: unknown): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

// ============================================================
// CASAKU SIGNATURE VERIFICATION
//
// HMAC-SHA256 menggunakan RAW BODY.
// Header: X-Casaku-Signature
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

    const receivedHex = signature.trim();

    if (!/^[a-fA-F0-9]{64}$/.test(receivedHex)) {
      return false;
    }

    const received = Buffer.from(receivedHex, 'hex');

    if (received.length !== expected.length) {
      return false;
    }

    return timingSafeEqual(received, expected);
  } catch (error) {
    console.error(
      'CASAKU SIGNATURE VERIFICATION ERROR:',
      error
    );

    return false;
  }
}

// ============================================================
// MAIN CASAKU WEBHOOK
// ============================================================

export async function POST(request: Request) {
  try {
    // ========================================================
    // 1. VALIDASI KONFIGURASI
    // ========================================================

    if (!process.env.SANITY_API_WRITE_TOKEN) {
      console.error(
        'SANITY_API_WRITE_TOKEN belum tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          message: 'Database configuration error.',
        },
        500
      );
    }

    if (!CASAKU_WEBHOOK_SECRET) {
      console.error(
        'CASAKU_WEBHOOK_SECRET belum tersedia.'
      );

      return jsonResponse(
        {
          success: false,
          message: 'Webhook configuration error.',
        },
        500
      );
    }

    // ========================================================
    // 2. AMBIL RAW BODY
    //
    // Jangan menggunakan request.json() sebelum
    // signature diverifikasi.
    // ========================================================

    const rawBody = await request.text();

    if (!rawBody) {
      return jsonResponse(
        {
          success: false,
          message: 'Empty webhook body.',
        },
        400
      );
    }

    // ========================================================
    // 3. VERIFIKASI SIGNATURE CASAKU
    // ========================================================

    const signature =
      request.headers.get('x-casaku-signature') || '';

    const isValidSignature = verifyCasakuSignature(
      rawBody,
      signature
    );

    if (!isValidSignature) {
      console.warn(
        'CASAKU WEBHOOK: INVALID SIGNATURE'
      );

      return jsonResponse(
        {
          success: false,
          message: 'Invalid signature.',
        },
        401
      );
    }

    // ========================================================
    // 4. PARSE PAYLOAD
    // ========================================================

    let payload: CasakuWebhookPayload;

    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid payload');
      payload = parsed;
    } catch {
      return jsonResponse(
        {
          success: false,
          message: 'Invalid JSON payload.',
        },
        400
      );
    }

    const casakuTransactionId = cleanString(
      payload.transactionId
    );

    const webhookAmount = cleanNumber(
      payload.amount
    );

    const webhookStatus = cleanString(
      payload.status
    ).toLowerCase();

    if (typeof payload.transactionId !== 'string' || !casakuTransactionId || casakuTransactionId.length > 250) {
      return jsonResponse(
        {
          success: false,
          message: 'Transaction ID is missing.',
        },
        400
      );
    }

    // ========================================================
    // 5. STATUS PEMBAYARAN
    // ========================================================

    if (webhookStatus !== 'paid') {
      console.log('CASAKU STATUS DIABAIKAN:', {
        casakuTransactionId,
        status: webhookStatus,
      });

      // Status selain paid tidak boleh menambah donasi.
      return jsonResponse({
        success: true,
        message: 'Non-paid status ignored.',
      });
    }

    if ((typeof payload.amount !== 'number' && typeof payload.amount !== 'string') || !webhookAmount || webhookAmount < 1) {
      return jsonResponse(
        {
          success: false,
          message: 'Invalid payment amount.',
        },
        400
      );
    }

    // ========================================================
    // 6. SETTLEMENT (MODUL BERSAMA)
    //
    // Seluruh proses (cocokkan transaksi & nominal, status
    // success, kredit program, kredit fundraiser) dilakukan oleh
    // modul settlement yang sama dengan poller dan cron, sehingga
    // tidak ada dua logika kredit yang bisa saling menggandakan.
    //
    // Transaksi berstatus failed/expired tetap diproses: donatur
    // yang membayar setelah QR kedaluwarsa tidak boleh kehilangan
    // donasinya.
    // ========================================================

    const existing = await getDonationByTransactionId(
      casakuTransactionId
    );

    if (!existing) {
      console.error(
        'TRANSAKSI CASAKU TIDAK DITEMUKAN:',
        casakuTransactionId
      );

      // Non-2xx agar Casaku dapat mencoba kembali.
      return jsonResponse(
        {
          success: false,
          message: 'Transaction not found.',
        },
        404
      );
    }

    const alreadySuccess = ['success', 'paid'].includes(
      cleanString(existing.status).toLowerCase()
    );

    let settlement: Awaited<
      ReturnType<typeof settleCasakuWebhook>
    >;

    try {
      settlement = await settleCasakuWebhook({
        transactionId: casakuTransactionId,
        amount: webhookAmount,
        paidAt: cleanString(payload.paidAt) || null,
        packageName: cleanString(payload.packageName),
        appName: cleanString(payload.appName),
      });
    } catch (settlementError) {
      const message =
        settlementError instanceof Error
          ? settlementError.message
          : String(settlementError);

      console.error('BMA CASAKU SETTLEMENT ERROR:', {
        casakuTransactionId,
        orderId: existing.orderId,
        webhookAmount,
        message,
      });

      const isAmountError = message
        .toLowerCase()
        .includes('nominal');

      // 422 untuk data yang memang salah, 500 agar Casaku retry.
      return jsonResponse(
        {
          success: false,
          message: isAmountError
            ? 'Payment amount mismatch.'
            : 'Settlement failed. Please retry.',
        },
        isAmountError ? 422 : 500
      );
    }

    const settled = settlement.transaction;

    if (!settled) {
      throw new Error(
        'Transaksi tidak ditemukan setelah settlement.'
      );
    }

    const orderId = cleanString(settled.orderId);
    const donationAmount = cleanNumber(settled.amount);

    console.log('BMA CASAKU SETTLEMENT BERHASIL:', {
      orderId,
      casakuTransactionId,
      donationAmount,
      alreadySuccess,
      program: settlement.credits.program.reason,
      fundraiser: settlement.credits.fundraiser.reason,
    });

    // ========================================================
    // 7. GOOGLE SHEETS & WHATSAPP
    //
    // Keduanya idempoten (flag + lock di dokumen transaksi), jadi
    // aman dipanggil pada setiap webhook, termasuk callback ulang
    // atau saat poller sudah lebih dulu menandai sukses.
    // Kegagalan salah satunya tidak membatalkan pembayaran.
    // ========================================================

    if (!legacySettlementOwnsEffects(settled)) {
      const [sheet, whatsapp] = await Promise.all([
        syncDonationToSheets(settled._id),
        notifyDonationSuccess(settled._id),
      ]);
      console.log('CASAKU SHEETS:', sheet);
      console.log('CASAKU WHATSAPP:', whatsapp);
    }

    // ========================================================
    // 8. SELESAI
    // ========================================================

    return jsonResponse({
      success: true,
      message: alreadySuccess
        ? 'Transaction already processed.'
        : 'Donation payment successfully processed.',
      orderId,
      transactionId: casakuTransactionId,
      amount: donationAmount,
      status: 'success',
    });
  } catch (error) {
    console.error(
      'BMA CASAKU WEBHOOK CRITICAL ERROR:',
      error
    );

    return jsonResponse(
      {
        success: false,
        message: 'Internal webhook processing error.',
      },
      500
    );
  }
}
