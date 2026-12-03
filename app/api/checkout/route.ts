
import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';
import { randomBytes } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.bma.or.id'
).replace(/\/$/, '');

const CASAKU_API_URL = 'https://api.casaku.id';
const CASAKU_LICENSE_KEY = process.env.CASAKU_LICENSE_KEY || '';
const CASAKU_QRIS_ID = process.env.CASAKU_QRIS_ID || '';

const CASAKU_PACKAGE_IDS = (
  process.env.CASAKU_PACKAGE_IDS || 'id.dana'
).split(',').map((item) => item.trim()).filter(Boolean);

const CASAKU_BANK_ACCOUNTS = {
  bri: {
    accountId: process.env.CASAKU_BRI_ACCOUNT_ID || 'f973cc9c-43c3-45be-8f5e-467aabaa5ba2',
    bankName: 'BRI',
    accountNumber: '002201028443533',
    accountName: 'Baitul Maal Al Muttaqin',
  },
  bsi: {
    accountId: process.env.CASAKU_BSI_ACCOUNT_ID || 'fd26cd98-72fc-4cc7-bcda-b02a76777868',
    bankName: 'BSI',
    accountNumber: '7120202043',
    accountName: 'Baitul Maal Al Muttaqin',
  },
} as const;

type BankProvider = keyof typeof CASAKU_BANK_ACCOUNTS;
type PaymentMethod = 'qris' | 'ewallet';
type AnyRecord = Record<string, unknown>;

const sanityClient = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd',
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-09-24',
  useCdn: false,
  token: process.env.SANITY_API_WRITE_TOKEN || '',
});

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

function asRecord(value: unknown): AnyRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as AnyRecord
    : null;
}

function cleanNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.floor(value) : 0;
  }

  const result = String(value ?? '').replace(/[^0-9]/g, '');
  return Number(result || 0);
}

function cleanString(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim() || fallback;
}

function firstString(source: AnyRecord, keys: string[]): string {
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
  const normalized = slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-');

  for (const prefix of [
    'BERAS', 'ZAKAT', 'YATIM', 'DHUAFA',
    'WAKAF', 'SUBUH', 'FIDYAH', 'MUALAF',
  ]) {
    if (normalized.includes(prefix)) return prefix;
  }

  return 'DONASI';
}

function generateOrderId(slug: string): string {
  const random = randomBytes(5).toString('hex').toUpperCase();
  return `INV-BMA-${buildInvoicePrefix(slug)}-${Date.now()}-${random}`;
}

function jsonResponse(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

function normalizePaymentMethod(value: unknown): PaymentMethod | null {
  const method = cleanString(value).toLowerCase();

  if (method === 'qris') return 'qris';

  if (['ewallet', 'bank', 'bank_transfer'].includes(method)) {
    return 'ewallet';
  }

  return null;
}

function normalizeBankProvider(value: unknown): BankProvider | null {
  const provider = cleanString(value).toLowerCase();

  if (provider === 'bri') return 'bri';
  if (provider === 'bsi') return 'bsi';

  return null;
}

function getErrorMessage(error: unknown): string {
  const record = asRecord(error);
  return cleanString(record?.message, 'Terjadi kesalahan pada layanan pembayaran.');
}

function getCasakuErrorMessage(data: AnyRecord | null): string {
  if (!data) return '';
  return firstString(data, ['message', 'error', 'detail']);
}

function normalizeCasakuResponse(
  response: unknown,
  amount: number,
  bankProvider: BankProvider | null
): CasakuTransaction | null {
  const root = asRecord(response);
  if (!root) return null;

  const data = asRecord(root.data) || root;
  const account =
    asRecord(data.account) ||
    asRecord(data.bankAccount) ||
    asRecord(data.bank_account) || {};
  const payment =
    asRecord(data.payment) ||
    asRecord(data.paymentDetails) ||
    asRecord(data.payment_details) || {};

  const transactionId = firstString(data, [
    'transactionId', 'transaction_id', 'txnId', 'txn_id',
  ]);

  const qrString =
    firstString(data, ['qr_string', 'qrString', 'qr_code', 'qrCode']) ||
    firstString(payment, ['qr_string', 'qrString', 'qr_code', 'qrCode']);

  const returnedTotalAmount = cleanNumber(
    data.totalAmount ??
    data.total_amount ??
    payment.totalAmount ??
    payment.total_amount
  );

  const configuredBank = bankProvider
    ? CASAKU_BANK_ACCOUNTS[bankProvider]
    : null;

  const accountNumber =
    firstString(data, [
      'account_number', 'accountNumber', 'bank_account_number',
      'bankAccountNumber', 'destination_account',
    ]) ||
    firstString(account, ['account_number', 'accountNumber', 'number']) ||
    firstString(payment, ['account_number', 'accountNumber']);

  const accountName =
    firstString(data, [
      'account_name', 'accountName', 'bank_account_name',
      'bankAccountName', 'destination_name',
    ]) ||
    firstString(account, ['account_name', 'accountName', 'name']);

  const bankName =
    firstString(data, ['bank_name', 'bankName', 'provider_name', 'providerName']) ||
    firstString(account, ['bank_name', 'bankName', 'name']);

  const paymentReference =
    firstString(data, [
      'reference', 'reference_number', 'referenceNumber',
      'payment_code', 'paymentCode', 'virtual_account', 'virtualAccount',
    ]) ||
    firstString(payment, [
      'reference', 'reference_number', 'payment_code', 'virtual_account',
    ]);

  const paymentInstruction =
    firstString(data, [
      'payment_instruction', 'paymentInstruction', 'instruction', 'instructions',
    ]) ||
    firstString(payment, [
      'payment_instruction', 'paymentInstruction', 'instruction', 'instructions',
    ]);

  return {
    transactionId,
    qrString,
    totalAmount: returnedTotalAmount || amount,
    expiredAt: firstString(data, [
      'expiredAt', 'expired_at', 'expiryTime', 'expiry_time',
    ]),
    accountNumber: accountNumber || configuredBank?.accountNumber || '',
    accountName: accountName || configuredBank?.accountName || '',
    bankName: bankName || configuredBank?.bankName || '',
    paymentReference,
    paymentInstruction,
  };
}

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
    responseData = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error('Casaku mengirim respons yang bukan JSON.');
  }

  const record = asRecord(responseData);

  if (!response.ok) {
    throw new Error(
      getCasakuErrorMessage(record) ||
      `Casaku menolak transaksi (HTTP ${response.status}).`
    );
  }

  const apiStatus = cleanNumber(record?.status);

  if (apiStatus >= 400) {
    throw new Error(
      getCasakuErrorMessage(record) || 'Casaku gagal memproses transaksi.'
    );
  }

  return responseData;
}

export async function POST(request: Request) {
  try {
    const sanityWriteToken = process.env.SANITY_API_WRITE_TOKEN || '';

    if (!sanityWriteToken) {
      return jsonResponse({
        success: false,
        error: 'Konfigurasi database belum lengkap.',
      }, 500);
    }

    if (!CASAKU_LICENSE_KEY) {
      return jsonResponse({
        success: false,
        error: 'Konfigurasi pembayaran belum lengkap.',
      }, 500);
    }

    if (!CASAKU_PACKAGE_IDS.length) {
      return jsonResponse({
        success: false,
        error: 'Package ID Casaku belum dikonfigurasi.',
      }, 500);
    }

    let body: AnyRecord;

    try {
      const parsed = await request.json();

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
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

    const slug = cleanString(body.slug);
    const donorName = cleanString(body.donorName || body.name, 'Hamba Allah').slice(0, 120);
    const donorPhone = cleanPhoneNumber(body.donorPhone || body.phone || body.whatsapp);
    const fundraiserPhone = cleanPhoneNumber(body.fundraiserPhone || body.referral);
    const amount = cleanNumber(body.amount || body.nominal);
    const paymentMethod = normalizePaymentMethod(body.paymentMethod);
    const bankProvider = normalizeBankProvider(
      body.bankProvider || body.bank || body.accountProvider
    );

    if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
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

    if (!Number.isSafeInteger(amount) || amount < 1000 || amount > 1000000000) {
      return jsonResponse({
        success: false,
        error: 'Nominal donasi harus antara Rp1.000 sampai Rp1.000.000.000.',
      }, 400);
    }

    if (!donorPhone || donorPhone.length < 9) {
      return jsonResponse({
        success: false,
        error: 'Nomor WhatsApp donatur tidak valid.',
      }, 400);
    }

    if (paymentMethod === 'qris' && !CASAKU_QRIS_ID) {
      return jsonResponse({
        success: false,
        error: 'ID QRIS Casaku belum dikonfigurasi.',
      }, 500);
    }

    if (paymentMethod === 'ewallet' && !bankProvider) {
      return jsonResponse({
        success: false,
        error: 'Pilih rekening tujuan BRI atau BSI.',
      }, 400);
    }

    const bankConfig = bankProvider
      ? CASAKU_BANK_ACCOUNTS[bankProvider]
      : null;

    if (bankProvider && !bankConfig?.accountId) {
      return jsonResponse({
        success: false,
        error: 'Account ID bank belum dikonfigurasi.',
      }, 500);
    }

    const orderId = generateOrderId(slug);

    const casakuPayload: Record<string, unknown> = {
      amount,
      packageIds: CASAKU_PACKAGE_IDS,

      // Kode unik hanya untuk transfer bank.
      useUniqueCode: paymentMethod === 'ewallet',

      useQris: true,
      qrType: 'dynamic',
      expiredInMinutes: 15,
      prefix: 'BMA',
    };

    if (paymentMethod === 'qris') {
      casakuPayload.paymentMethod = 'qris';
      casakuPayload.qr_id = CASAKU_QRIS_ID;
    } else {
      casakuPayload.paymentMethod = 'ewallet';
      casakuPayload.account_id = bankConfig!.accountId;
    }

    let rawCasakuResult: unknown;

    try {
      rawCasakuResult = await generateCasakuTransaction(casakuPayload);
    } catch (error) {
      console.error('[BMA Checkout] Casaku generate error:', {
        message: getErrorMessage(error),
        orderId,
        amount,
        paymentMethod,
        bankProvider,
      });

      return jsonResponse({
        success: false,
        error: paymentMethod === 'qris'
          ? 'Casaku gagal membuat QRIS. Silakan coba kembali.'
          : 'Casaku gagal membuat transaksi bank. Silakan coba kembali.',
      }, 502);
    }

    const casakuData = normalizeCasakuResponse(
      rawCasakuResult,
      amount,
      bankProvider
    );

    if (!casakuData?.transactionId) {
      console.error('[BMA Checkout] Respons Casaku tidak memiliki transactionId:', orderId);

      return jsonResponse({
        success: false,
        error: 'Casaku tidak memberikan ID transaksi. Silakan hubungi admin sebelum mencoba kembali.',
      }, 502);
    }

    if (paymentMethod === 'qris' && !casakuData.qrString) {
      return jsonResponse({
        success: false,
        error: 'Casaku tidak memberikan data QRIS.',
      }, 502);
    }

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
      }, 502);
    }

    // Transfer bank wajib mengembalikan nominal total yang sudah berkode unik.
    if (
      paymentMethod === 'ewallet' &&
      casakuData.totalAmount <= amount
    ) {
      console.error('[BMA Checkout] Kode unik tidak ditemukan pada respons Casaku:', {
        orderId,
        amount,
        totalAmount: casakuData.totalAmount,
        transactionId: casakuData.transactionId,
      });

      return jsonResponse({
        success: false,
        error: 'Casaku belum memberikan nominal transfer berkode unik. Transaksi belum dicatat oleh BMA. Silakan coba kembali atau hubungi admin.',
      }, 502);
    }

    const paymentUrl = `${SITE_URL}/payment?order_id=${encodeURIComponent(orderId)}`;
    const returnUrl = `${SITE_URL}/thank-you?order_id=${encodeURIComponent(orderId)}`;
    const createdAt = new Date().toISOString();

    let transactionDocument: { _id: string };

    try {
      transactionDocument = await sanityClient.create({
        _type: 'donationTransaction',

        orderId,
        casakuTransactionId: casakuData.transactionId,

        donorName,
        donorPhone,

        // Nominal donasi asli, tanpa kode unik.
        amount,

        // Nominal yang wajib dibayar donatur.
        totalAmount: casakuData.totalAmount,

        paymentMethod,
        gatewayPaymentMethod: paymentMethod,

        qrString: casakuData.qrString || '',

        bankProvider: bankProvider || '',
        bankName: casakuData.bankName || '',
        accountId: bankConfig?.accountId || '',
        accountNumber: casakuData.accountNumber || '',
        accountName: casakuData.accountName || '',

        paymentReference: casakuData.paymentReference || '',
        paymentInstruction: casakuData.paymentInstruction || '',

        expiredAt: casakuData.expiredAt || '',

        status: 'pending',

        // Status awal notifikasi.
        fonnteNotificationStatus: 'pending',

        slug,
        programSlug: slug,
        fundraiserPhone,

        paymentUrl,
        returnUrl,

        source: 'bma.or.id',
        gateway: 'casaku',
        createdAt,
      });
    } catch (error) {
      console.error('[BMA Checkout] Gagal menyimpan transaksi Sanity:', {
        message: getErrorMessage(error),
        orderId,
        casakuTransactionId: casakuData.transactionId,
      });

      return jsonResponse({
        success: false,
        error: 'Transaksi sudah dibuat di Casaku, tetapi pencatatan BMA gagal. Jangan melakukan pembayaran sebelum menghubungi admin.',
      }, 500);
    }

    // Google Sheets bersifat opsional.
    const googleSheetScriptUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL || '';

    if (googleSheetScriptUrl.trim()) {
      try {
        const sheetResponse = await fetch(googleSheetScriptUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
            fundraiserPhone: fundraiserPhone ? `'${fundraiserPhone}` : '-',
            status: 'pending',
            source: 'bma.or.id',
            gateway: 'casaku',
            createdAt: new Date().toLocaleString('id-ID', {
              timeZone: 'Asia/Jakarta',
            }),
          }),
          cache: 'no-store',
          signal: AbortSignal.timeout(7000),
        });

        if (!sheetResponse.ok) {
          console.warn('[BMA Checkout] Google Sheets HTTP:', sheetResponse.status);
        }
      } catch (error) {
        console.error('[BMA Checkout] Google Sheets sync gagal:', getErrorMessage(error));
      }
    }

    console.log('[BMA Checkout] Berhasil:', {
      sanityId: transactionDocument._id,
      orderId,
      casakuTransactionId: casakuData.transactionId,
      slug,
      amount,
      totalAmount: casakuData.totalAmount,
      paymentMethod,
      bankProvider,
    });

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
      accountId: bankConfig?.accountId || '',

      paymentReference: casakuData.paymentReference,
      paymentInstruction: casakuData.paymentInstruction,

      qrString: casakuData.qrString || '',
      expiredAt: casakuData.expiredAt,

      paymentUrl,
      returnUrl,
      programSlug: slug,
      gateway: 'casaku',
    });
  } catch (error) {
    console.error('[BMA Checkout] Critical error:', getErrorMessage(error));

    return jsonResponse({
      success: false,
      error: 'Terjadi kesalahan saat membuat transaksi pembayaran.',
    }, 500);
  }
}
