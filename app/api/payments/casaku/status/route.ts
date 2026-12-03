import { NextResponse } from 'next/server';
import { createClient } from '@sanity/client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CASAKU_STATUS_URL = 'https://api.casaku.id/api/generate/check-status';

const sanity = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'im4qx3kd',
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-09-24',
  useCdn: false,
  token: process.env.SANITY_API_WRITE_TOKEN || '',
});

function cleanString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function cleanAmount(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.floor(num) : 0;
}

export async function POST(request: Request) {
  try {
    const licenseKey = process.env.CASAKU_LICENSE_KEY?.trim();

    if (!licenseKey) {
      return NextResponse.json(
        { success: false, error: 'CASAKU_LICENSE_KEY belum dikonfigurasi.' },
        { status: 500 }
      );
    }

    const body = await request.json().catch(() => null);

    const casakuTransactionId = cleanString(
      body?.transactionId || body?.casakuTransactionId
    );

    if (!casakuTransactionId) {
      return NextResponse.json(
        { success: false, error: 'transactionId atau casakuTransactionId wajib diisi.' },
        { status: 400 }
      );
    }

    // Ambil transaksi dari Sanity
    const transaction = await sanity.fetch<{
      _id: string;
      _rev?: string;
      status?: string;
      totalAmount?: number;
      amount?: number;
      orderId?: string;
      casakuTransactionId?: string;
    } | null>(
      `*[_type == "donationTransaction" && casakuTransactionId == $id][0]{
        _id,
        _rev,
        status,
        totalAmount,
        amount,
        orderId,
        casakuTransactionId
      }`,
      { id: casakuTransactionId }
    );

    if (!transaction) {
      return NextResponse.json(
        { success: false, error: 'Transaksi tidak ditemukan di Sanity.' },
        { status: 404 }
      );
    }

    // Cek status ke Casaku
    const casakuResponse = await fetch(CASAKU_STATUS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-license-key': licenseKey,
      },
      body: JSON.stringify({ transactionId: casakuTransactionId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    const casakuJson = await casakuResponse.json().catch(() => null);

    if (!casakuResponse.ok || !casakuJson) {
      console.error('[Casaku Status] Gagal cek status:', {
        status: casakuResponse.status,
        body: casakuJson,
      });

      return NextResponse.json(
        { success: false, error: 'Gagal memeriksa status di Casaku.' },
        { status: 502 }
      );
    }

    const data = casakuJson.data || casakuJson;
    const casakuStatus = cleanString(data.status).toLowerCase();

    const returnedAmount = cleanAmount(data.totalAmount ?? data.amount);
    const expectedAmount = cleanAmount(transaction.totalAmount ?? transaction.amount);

    // Validasi nominal (opsional tapi aman)
    if (
      returnedAmount > 0 &&
      expectedAmount > 0 &&
      returnedAmount !== expectedAmount
    ) {
      console.error('[Casaku Status] Nominal tidak cocok:', {
        expected: expectedAmount,
        received: returnedAmount,
      });

      return NextResponse.json(
        { success: false, error: 'Nominal pembayaran tidak cocok.' },
        { status: 409 }
      );
    }

    // Jika Casaku sudah paid dan Sanity masih pending → update
    if (
      casakuStatus === 'paid' &&
      !['success', 'paid', 'completed'].includes(cleanString(transaction.status).toLowerCase())
    ) {
      await sanity
        .patch(transaction._id)
        .set({
          status: 'success',
          paidAt: data.paidAt || new Date().toISOString(),
          webhookProcessedAt: new Date().toISOString(),
          gateway: 'casaku',
        })
        .commit();

      console.log('[Casaku Status] Transaksi diupdate menjadi success:', {
        orderId: transaction.orderId,
        casakuTransactionId,
      });
    }

    return NextResponse.json({
      success: true,
      status: casakuStatus,
      orderId: transaction.orderId || null,
      casakuTransactionId,
      totalAmount: expectedAmount || returnedAmount || null,
      paidAt: data.paidAt || null,
    });
  } catch (error) {
    console.error('[Casaku Status] Error:', error);

    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan internal.' },
      { status: 500 }
    );
  }
}