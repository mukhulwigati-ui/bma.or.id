// app/api/webhook/fundraiser/route.ts
import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';

export const runtime = 'nodejs';

const APPROVED_STATUSES = new Set(['approved', 'disetujui (aktif)']);

/** Cek header x-webhook-secret terhadap env FUNDRAISER_WEBHOOK_SECRET (timing-safe). */
function isAuthorized(request: Request, secret: string): boolean {
  const provided = request.headers.get('x-webhook-secret') ?? '';
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(secret).digest();
  return timingSafeEqual(a, b);
}

/** Normalisasi ke format 62xxxxxxxxxx. Return null jika tidak valid. */
function normalizePhone(raw: unknown): string | null {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return /^62\d{8,13}$/.test(digits) ? digits : null;
}

/** Hapus karakter format WhatsApp (*, _, ~, `) dan batasi panjang nama. */
function cleanName(raw: unknown): string {
  const name = String(raw ?? '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return name || 'Relawan';
}

function maskPhone(phone: string): string {
  return phone.length > 7 ? `${phone.slice(0, 4)}****${phone.slice(-3)}` : '****';
}

export async function POST(request: Request) {
  try {
    // 1. Autentikasi: tolak request yang bukan dari Sanity
    const webhookSecret = process.env.FUNDRAISER_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('🔥 FUNDRAISER_WEBHOOK_SECRET belum diset di environment');
      return NextResponse.json({ success: false, message: 'Konfigurasi server belum lengkap' }, { status: 500 });
    }
    if (!isAuthorized(request, webhookSecret)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    // 2. Parse payload
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Payload kosong' }, { status: 400 });
    }

    const data = body as Record<string, any>;
    const name = data.name || data.result?.name;
    const phone = data.phone || data.result?.phone;
    const status = String(data.status || data.result?.status || '').trim().toLowerCase();

    // 3. Hanya proses status disetujui
    if (!APPROVED_STATUSES.has(status)) {
      return NextResponse.json({ success: true, message: 'Diabaikan: status bukan approved' }, { status: 200 });
    }

    // 4. Validasi nomor
    const formattedPhone = normalizePhone(phone);
    if (!formattedPhone) {
      console.error('⚠️ Nomor telepon tidak valid pada webhook fundraiser');
      return NextResponse.json({ success: false, message: 'Nomor telepon tidak valid' }, { status: 400 });
    }

    console.log('📩 Webhook fundraiser approved:', { phone: maskPhone(formattedPhone) });

    // 5. Token Fonnte
    const fonnteToken = process.env.FONNTE_TOKEN || process.env.TOKEN_FONNTE;
    if (!fonnteToken) {
      console.error('🔥 Token Fonnte kosong di environment Vercel');
      return NextResponse.json({ success: false, message: 'Token WA tidak ditemukan' }, { status: 500 });
    }

    const messageText =
      `*Pendaftaran Fundraiser bma.or.id Disetujui!* 🎉\n\n` +
      `Assalamu'alaikum *${cleanName(name)}*,\n\n` +
      `Alhamdulillah, pengajuan Anda sebagai fundraiser telah resmi *DISETUJUI & DIAKTIFKAN* oleh admin.\n\n` +
      `Yuk, ambil tautan afiliasi unik Anda dan pantau perolehan donasi secara transparan melalui halaman resmi berikut:\n` +
      `👉 https://www.bma.or.id/referral\n\n` +
      `Cukup masukkan nomor WhatsApp Anda (*${formattedPhone}*) pada halaman tersebut untuk memunculkan link dan melihat riwayat donatur.\n\n` +
      `Jazakumullah Khairan Katsiran atas kontribusi terbaik Anda! 🙏`;

    // 6. Kirim via Fonnte (dengan timeout)
    const resFonnte = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: fonnteToken },
      body: new URLSearchParams({ target: formattedPhone, message: messageText }),
      signal: AbortSignal.timeout(10_000),
    });

    const resJson = await resFonnte.json().catch(() => null);

    if (!resFonnte.ok || !resJson || resJson.status === false) {
      console.error('🔥 Fonnte gagal kirim:', {
        httpStatus: resFonnte.status,
        status: resJson?.status,
        reason: resJson?.reason,
      });
      return NextResponse.json({ success: false, message: 'Gagal mengirim WhatsApp' }, { status: 502 });
    }

    console.log('📌 Fonnte terkirim:', { status: resJson.status, process: resJson.process });

    return NextResponse.json({ success: true, message: 'Webhook processed successfully' }, { status: 200 });
  } catch (error) {
    console.error('🔥 Webhook Fundraiser Error:', error);
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
  }
}
