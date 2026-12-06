
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { google } from 'googleapis';
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import {
  getDonationByTransactionId,
  settleCasakuWebhook,
} from '@/lib/payments/casaku-settlement';
import { notifyDonationSuccess } from '@/lib/payments/casaku-whatsapp';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

// ============================================================
// SANITY CONFIGURATION - BMA.OR.ID
// ============================================================

const sanityClient = createClient({
  projectId:
    process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd',
  dataset:
    process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-09-24',
  useCdn: false,
  token: process.env.SANITY_API_WRITE_TOKEN || '',
});

// ============================================================
// CONFIGURATION
// ============================================================

const CASAKU_WEBHOOK_SECRET =
  process.env.CASAKU_WEBHOOK_SECRET || '';

const FONNTE_TOKEN =
  process.env.FONNTE_TOKEN || '';

const GOOGLE_SHEET_ID =
  process.env.GOOGLE_SHEET_ID || '';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://www.bma.or.id'
).replace(/\/$/, '');

const UJRAH_PERCENTAGE = 0.1;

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
  donorName?: string;
  donorPhone?: string;
  amount?: number;
  totalAmount?: number;
  paymentMethod?: string;
  status?: string;
  slug?: string;
  programSlug?: string;
  fundraiserPhone?: string;
}

interface DonationProgram {
  _id: string;
  title?: string;
  collectedRaw?: number;
  donors?: Array<{
    orderId?: string;
  }>;
}

interface Fundraiser {
  _id: string;
  name?: string;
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

function cleanPhone(value: unknown): string {
  let phone = String(value ?? '').replace(/[^0-9]/g, '');

  if (phone.startsWith('0')) {
    phone = `62${phone.slice(1)}`;
  }

  return phone;
}

function formatPhoneForLookup(value: unknown): {
  phone: string;
  alternative: string;
} {
  const original = String(value ?? '').trim();
  const digits = original.replace(/[^0-9]/g, '');

  if (digits.startsWith('0')) {
    return {
      phone: original,
      alternative: `62${digits.slice(1)}`,
    };
  }

  if (digits.startsWith('62')) {
    return {
      phone: original,
      alternative: `0${digits.slice(2)}`,
    };
  }

  return {
    phone: original,
    alternative: digits,
  };
}

// ============================================================
// DATE HELPERS
// ============================================================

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
// GOOGLE SHEETS
// ============================================================

async function appendToGoogleSheets(data: {
  orderId: string;
  name: string;
  phone: string;
  amount: number;
  program: string;
  date: string;
}): Promise<void> {
  if (
    !GOOGLE_SHEET_ID ||
    !process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    !process.env.GOOGLE_PRIVATE_KEY
  ) {
    console.warn(
      'Google Sheets belum dikonfigurasi. Sinkronisasi dilewati.'
    );

    return;
  }

  try {
    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email:
          process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        private_key:
          process.env.GOOGLE_PRIVATE_KEY.replace(
            /\\n/g,
            '\n'
          ),
      },
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
      ],
    });

    const sheets = google.sheets({
      version: 'v4',
      auth,
    });

    const cleanPhone = cleanPhoneForSheet(data.phone);

    const whatsappFormula = cleanPhone
      ? `=HYPERLINK("https://wa.me/${cleanPhone}"; "${data.phone}")`
      : '-';

    await sheets.spreadsheets.values.append({
      spreadsheetId: GOOGLE_SHEET_ID,
      range: 'Sheet1!A:F',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          data.date,
          data.orderId,
          data.name,
          whatsappFormula,
          data.amount,
          data.program,
        ]],
      },
    });

    console.log(
      'BMA GOOGLE SHEETS SYNC BERHASIL:',
      data.orderId
    );
  } catch (error) {
    console.error(
      'BMA GOOGLE SHEETS ERROR:',
      error
    );
  }
}

function cleanPhoneForSheet(value: string): string {
  let phone = value.replace(/[^0-9]/g, '');

  if (phone.startsWith('0')) {
    phone = `62${phone.slice(1)}`;
  }

  return phone;
}

// ============================================================
// WHATSAPP NOTIFICATION VIA FONNTE
// ============================================================

async function sendWhatsAppNotification(data: {
  phone: string;
  name: string;
  orderId: string;
  program: string;
  amount: number;
  method: string;
  date: string;
  time: string;
}): Promise<void> {
  if (!FONNTE_TOKEN || !data.phone) {
    return;
  }

  const phone = cleanPhone(data.phone);

  if (!phone) {
    return;
  }

  const message = `*DONASI BERHASIL DITERIMA* 🎉

Jazakumullah khairan, Kak *${data.name}*.

Alhamdulillah, pembayaran donasi Anda di BMA.or.id telah berhasil kami verifikasi.

📝 *No. Invoice:* ${data.orderId}
📌 *Program:* ${data.program}
💰 *Nominal:* Rp ${data.amount.toLocaleString('id-ID')}
💳 *Metode:* ${data.method}
⏰ *Tanggal:* ${data.date} - ${data.time} WIB

Semoga sedekah yang ditunaikan menjadi amal jariyah, penggugur dosa, pembuka pintu rezeki, dan membawa keberkahan bagi Anda beserta keluarga.

Aamiin ya Rabbal 'alamiin.

----------------------------
*BMA.or.id*
Platform Sedekah, Infak & Zakat Online Amanah
${SITE_URL}`;

  try {
    const response = await fetch(
      'https://api.fonnte.com/send',
      {
        method: 'POST',
        headers: {
          Authorization: FONNTE_TOKEN,
        },
        body: new URLSearchParams({
          target: phone,
          message,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!response.ok) {
      console.error(
        'FONNTE RESPONSE ERROR:',
        response.status
      );

      return;
    }

    console.log(
      'BMA WHATSAPP NOTIFICATION SENT:',
      data.orderId
    );
  } catch (error) {
    console.error(
      'BMA FONNTE ERROR:',
      error
    );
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
      payload = JSON.parse(rawBody);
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

    if (!casakuTransactionId) {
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

    if (!webhookAmount || webhookAmount < 1) {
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

    // Callback ulang: kredit sudah dipastikan oleh settlement,
    // tetapi Sheets dan WhatsApp tidak boleh terkirim dua kali.
    if (alreadySuccess) {
      // Idempoten: hanya terkirim jika sebelumnya belum berhasil terkirim.
      await notifyDonationSuccess(settled._id);

      console.log(
        'CASAKU TRANSACTION ALREADY PROCESSED:',
        orderId
      );

      return jsonResponse({
        success: true,
        message: 'Transaction already processed.',
        orderId,
      });
    }

    const donorName =
      cleanString(settled.donorName) || 'Hamba Allah';

    const donorPhone = cleanString(settled.donorPhone);

    const paymentMethod = (
      cleanString(settled.paymentMethod) || 'qris'
    ).toUpperCase();

    const now = new Date();
    const currentDate = getJakartaDate(now);
    const currentTime = getJakartaTime(now);

    const finalProgram = {
      title: cleanString(settled.programTitle),
    };

    console.log('BMA CASAKU SETTLEMENT BERHASIL:', {
      orderId,
      casakuTransactionId,
      donationAmount,
      program: settlement.credits.program.reason,
      fundraiser: settlement.credits.fundraiser.reason,
    });

    // ========================================================
    // 14. GOOGLE SHEETS
    //
    // Diproses setelah settlement Sanity berhasil.
    // Kegagalan Sheets tidak membatalkan pembayaran.
    // ========================================================

    await appendToGoogleSheets({
      date: currentDate,
      orderId,
      name: donorName,
      phone: donorPhone,
      amount: donationAmount,
      program: cleanString(finalProgram.title),
    });

    // ========================================================
    // 15. WHATSAPP NOTIFICATION
    // ========================================================

    const whatsapp = await notifyDonationSuccess(settled._id);

    console.log('CASAKU WHATSAPP:', whatsapp);

    // ========================================================
    // 16. SELESAI
    // ========================================================

    return jsonResponse({
      success: true,
      message: 'Donation payment successfully processed.',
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
