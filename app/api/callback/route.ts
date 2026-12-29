
import { NextResponse } from 'next/server';
import { canonicalFilter } from '@/lib/sanity-storage-compat';
import { privateStorageEnabled } from '@/lib/private-storage-stage2';
import { appendPrivateProgramCredit,hasProgramCredit,loadProgramCreditState } from '@/lib/private-program-ledger';
import { createClient } from '@sanity/client';
import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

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
  _rev: string;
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
    // Load only Sheets v4, and only when this optional sync runs.
    // The googleapis root entry bundles every generated Google API.
    const { auth: googleAuth, sheets: createSheets } = await import(
      'googleapis/build/src/apis/sheets'
    );
    const auth = new googleAuth.GoogleAuth({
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

    const sheets = createSheets({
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

    if (!casakuTransactionId || casakuTransactionId.length > 250 || typeof payload.transactionId !== 'string') {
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
    // 6. CARI TRANSAKSI BMA
    //
    // Cocokkan dengan ID transaksi Casaku.
    // ========================================================

    const transactionQuery = `
      *[
        _type == "donationTransaction" && (${canonicalFilter}) &&
        casakuTransactionId == $transactionId
      ][0...2] {
        _id,
        _rev,
        orderId,
        casakuTransactionId,
        donorName,
        donorPhone,
        amount,
        totalAmount,
        paymentMethod,
        status,
        slug,
        programSlug,
        fundraiserPhone
      }
    `;

    const candidates=await sanityClient.fetch<DonationTransaction[]>(transactionQuery,{transactionId:casakuTransactionId});
    if(candidates.length>1) return jsonResponse({success:false,message:'Transaction identity conflict.'},409);
    const pendingTransaction=candidates[0]||null;

    if (!pendingTransaction) {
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

    const orderId = cleanString(
      pendingTransaction.orderId
    );

    if (!orderId) {
      return jsonResponse(
        {
          success: false,
          message: 'Internal order ID is missing.',
        },
        422
      );
    }

    // ========================================================
    // 7. CEK IDEMPOTENCY
    //
    // Callback yang sama tidak boleh menggandakan donasi.
    // ========================================================

    const currentStatus = cleanString(
      pendingTransaction.status
    ).toLowerCase();

    if (
      currentStatus === 'success' ||
      currentStatus === 'paid'
    ) {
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

    if (
      currentStatus !== 'pending'
    ) {
      console.warn(
        'TRANSACTION STATUS NOT ELIGIBLE:',
        {
          orderId,
          status: currentStatus,
        }
      );

      return jsonResponse(
        {
          success: false,
          message: 'Transaction is not pending.',
        },
        409
      );
    }

    // ========================================================
    // 8. VALIDASI NOMINAL
    //
    // Checkout menggunakan useUniqueCode: false.
    // Karena itu totalAmount harus cocok dengan amount.
    // ========================================================

    const donationAmount = cleanNumber(
      pendingTransaction.amount
    );

    const expectedPaymentAmount = cleanNumber(
      pendingTransaction.totalAmount ||
      pendingTransaction.amount
    );

    if (
      !donationAmount ||
      webhookAmount !== expectedPaymentAmount
    ) {
      console.error(
        'CASAKU PAYMENT AMOUNT MISMATCH:',
        {
          orderId,
          casakuTransactionId,
          webhookAmount,
          donationAmount,
          expectedPaymentAmount,
        }
      );

      return jsonResponse(
        {
          success: false,
          message: 'Payment amount mismatch.',
        },
        422
      );
    }

    // ========================================================
    // 9. AMBIL DATA PROGRAM
    // ========================================================

    const programSlug = cleanString(
      pendingTransaction.programSlug ||
      pendingTransaction.slug
    ).toLowerCase();

    if (!programSlug) {
      return jsonResponse(
        {
          success: false,
          message: 'Program slug is missing.',
        },
        422
      );
    }

    const programQuery = `
      *[
        _type == "program" &&
        slug.current == $slug
      ][0] {
        _id,
        title,
        collectedRaw,
        donors
      }
    `;

    const finalProgram =
      await sanityClient.fetch<DonationProgram | null>(
        programQuery,
        {
          slug: programSlug,
        }
      );

    if (!finalProgram) {
      console.error(
        'PROGRAM BMA TIDAK DITEMUKAN:',
        programSlug
      );

      return jsonResponse(
        {
          success: false,
          message: 'Donation program not found.',
        },
        404
      );
    }

    // ========================================================
    // 10. DATA DONATUR
    // ========================================================

    const donorName =
      cleanString(pendingTransaction.donorName) ||
      'Hamba Allah';

    const donorPhone = cleanString(
      pendingTransaction.donorPhone
    );

    const paymentMethod = (
      cleanString(pendingTransaction.paymentMethod) ||
      'qris'
    ).toUpperCase();

    const fundraiserPhone = cleanString(
      pendingTransaction.fundraiserPhone
    );

    const now = new Date();

    const paidAt =
      cleanString(payload.paidAt) ||
      now.toISOString();

    const currentDate = getJakartaDate(now);
    const currentTime = getJakartaTime(now);

    // ========================================================
    // 11. CARI FUNDRAISER
    // ========================================================

    let fundraiser: Fundraiser | null = null;

    if (fundraiserPhone) {
      const normalizedPhone =
        formatPhoneForLookup(fundraiserPhone);

      fundraiser = await sanityClient.fetch<Fundraiser | null>(
        `
          *[
            _type == "fundraiser" && (${canonicalFilter}) &&
            (
              phone == $phone ||
              phone == $alternative
            )
          ][0] {
            _id,
            _rev,
            name
          }
        `,
        {
          phone: normalizedPhone.phone,
          alternative: normalizedPhone.alternative,
        }
      );
    }

    // ========================================================
    // 12. SIAPKAN DONOR KEY
    // ========================================================

    const donorKey = `donor-${orderId}`
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 120);

    // ========================================================
    // 13. ATOMIC SANITY TRANSACTION
    //
    // Update status transaksi, program, dan fundraiser
    // dalam satu transaksi Sanity.
    //
    // ifRevisionId mencegah callback paralel memproses
    // transaksi yang sama dua kali.
    // ========================================================

    try {
      const sanityTransaction = sanityClient.transaction();

      // A. Tandai transaksi berhasil.
      sanityTransaction.patch(
        pendingTransaction._id,
        (patch) =>
          patch
            .ifRevisionId(pendingTransaction._rev)
            .set({
              status: 'success',
              paidAt,
              webhookReceivedAt: now.toISOString(),
              gateway: 'casaku',
            })
      );

      // B. Update total perolehan program dan daftar donatur.
      if(privateStorageEnabled()){
        const state=await loadProgramCreditState(sanityClient,finalProgram._id);
        // A different transaction with the same historical payment identity needs
        // review; never credit fundraiser or program again on this path.
        if(hasProgramCredit(state,orderId,casakuTransactionId)) return jsonResponse({success:false,message:'Payment credit identity conflict.'},409);
        appendPrivateProgramCredit(sanityTransaction,state,{
          _key:donorKey,orderId,transactionId:casakuTransactionId,name:donorName,amount:donationAmount,date:currentDate,
        },{collectedRaw:donationAmount});
      } else sanityTransaction.patch(finalProgram._id,patch=>
        patch.setIfMissing({collectedRaw:0,donors:[]}).inc({collectedRaw:donationAmount}).append('donors',[
          {_key:donorKey,orderId,name:donorName,amount:donationAmount,date:currentDate},
        ])
      );

      // C. Update saldo fundraiser jika referral ditemukan.
      if (fundraiser) {
        if(!fundraiser._rev) return jsonResponse({success:false,message:"Fundraiser revision missing."},409);
        const ujrah =
          Math.floor(
            donationAmount * UJRAH_PERCENTAGE
          );

        sanityTransaction.patch(
          fundraiser._id,
          (patch) =>
            patch
              .ifRevisionId(fundraiser!._rev)
              .setIfMissing({
                totalDanaDihimpun: 0,
                sisaSaldoFee: 0,
                totalTransaksiSukses: 0,
              })
              .inc({
                totalDanaDihimpun: donationAmount,
                sisaSaldoFee: ujrah,
                totalTransaksiSukses: 1,
              })
        );
      }

      await sanityTransaction.commit();

      console.log('BMA CASAKU SETTLEMENT BERHASIL:', {
        orderId,
        casakuTransactionId,
        donationAmount,
        programSlug,
        fundraiser: fundraiser?.name || 'non-afiliasi',
      });
    } catch (settlementError) {
      // Jika callback paralel lebih dahulu berhasil,
      // jangan memproses ulang transaksi.
      const latestTransaction =
        await sanityClient.fetch<{
          status?: string;
        } | null>(
          `*[_type == "donationTransaction" && _id == $id][0] {
            status
          }`,
          {
            id: pendingTransaction._id,
          }
        );

      const latestStatus = cleanString(
        latestTransaction?.status
      ).toLowerCase();

      if (
        latestStatus === 'success' ||
        latestStatus === 'paid'
      ) {
        return jsonResponse({
          success: true,
          message: 'Transaction already processed.',
          orderId,
        });
      }

      console.error(
        'BMA SANITY SETTLEMENT ERROR:',
        settlementError
      );

      // 500 agar Casaku dapat retry.
      return jsonResponse(
        {
          success: false,
          message: 'Settlement failed. Please retry.',
        },
        500
      );
    }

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

    await sendWhatsAppNotification({
      phone: donorPhone,
      name: donorName,
      orderId,
      program: cleanString(finalProgram.title),
      amount: donationAmount,
      method: paymentMethod,
      date: currentDate,
      time: currentTime,
    });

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
