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

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();

  if (!secret) {
    return process.env.NODE_ENV !== 'production';
  }

  const auth = request.headers.get('authorization');
  if (auth === `Bearer ${secret}`) return true;

  const custom = request.headers.get('x-cron-secret');
  return custom === secret;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const licenseKey = process.env.CASAKU_LICENSE_KEY?.trim();
  if (!licenseKey) {
    return NextResponse.json({ success: false, error: 'License key missing' }, { status: 500 });
  }

  try {
    const transactions = await sanity.fetch<Array<{
      _id: string;
      casakuTransactionId?: string;
      status?: string;
      orderId?: string;
      totalAmount?: number;
      amount?: number;
    }>>(
      `*[_type == "donationTransaction" && status == "pending" && defined(casakuTransactionId)]
       | order(_createdAt desc)[0...30]{
         _id,
         casakuTransactionId,
         status,
         orderId,
         totalAmount,
         amount
       }`
    );

    let checked = 0;
    let updated = 0;
    const errors: string[] = [];

    for (const trx of transactions) {
      if (!trx.casakuTransactionId) continue;

      checked++;

      try {
        const res = await fetch(CASAKU_STATUS_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-license-key': licenseKey,
          },
          body: JSON.stringify({ transactionId: trx.casakuTransactionId }),
          cache: 'no-store',
          signal: AbortSignal.timeout(12000),
        });

        const json = await res.json().catch(() => null);
        if (!res.ok || !json) continue;

        const data = json.data || json;
        const casakuStatus = cleanString(data.status).toLowerCase();

        if (casakuStatus === 'paid') {
          await sanity
            .patch(trx._id)
            .set({
              status: 'success',
              paidAt: data.paidAt || new Date().toISOString(),
              webhookProcessedAt: new Date().toISOString(),
              gateway: 'casaku',
            })
            .commit();

          updated++;
          console.log('[Reconcile] Updated:', trx.orderId);
        }
      } catch (err) {
        errors.push(`${trx.orderId}: ${err instanceof Error ? err.message : 'error'}`);
      }
    }

    return NextResponse.json({
      success: true,
      checked,
      updated,
      errors: errors.slice(0, 5),
    });
  } catch (error) {
    console.error('[Reconcile] Fatal:', error);
    return NextResponse.json({ success: false, error: 'Internal error' }, { status: 500 });
  }
}