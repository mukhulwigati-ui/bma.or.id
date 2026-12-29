import { NextResponse } from 'next/server';
import { paymentSanityClient } from '@/lib/payments/casaku-settlement';

export async function POST(request: Request) {
  const reply = (message: string, status = 200) => NextResponse.json({message}, {status});
  try {
    const origin = request.headers.get('origin');
    if (origin !== new URL(request.url).origin) return reply('Permintaan tidak valid.',403);
    const body = await request.json();
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!orderId || orderId.length > 180) return reply('Transaksi tidak valid.',400);
    const token = process.env.FONNTE_TOKEN?.trim() || process.env.FONNTE_API_TOKEN?.trim();
    if (!token) return reply('Notifikasi belum tersedia. Hubungi admin lewat WhatsApp.',503);
    const tx = await paymentSanityClient.fetch(
      '*[_type == "donationTransaction" && !(_id in path("drafts.**")) && orderId == $orderId][0]{_id,_rev,orderId,status,amount,totalAmount,donorName,paymentMethod,gatewayPaymentMethod,"program":programName->title,adminConfirmationAttemptAt,adminConfirmationSentAt}', {orderId});
    if (!tx || !tx._rev) return reply('Transaksi tidak ditemukan.',404);
    if (String(tx.status || '').toLowerCase() !== 'pending') return reply('Status transaksi sudah berubah. Muat ulang halaman.',409);
    if (tx.adminConfirmationSentAt) return reply('Permintaan pemeriksaan sudah dikirim sebelumnya.');
    if (tx.adminConfirmationAttemptAt && Date.now() - Date.parse(tx.adminConfirmationAttemptAt) < 600000) return reply('Permintaan sedang diproses atau baru dicoba. Tunggu 10 menit atau hubungi admin.',429);
    try {
      await paymentSanityClient.patch(tx._id).ifRevisionId(tx._rev).set({adminConfirmationAttemptAt:new Date().toISOString()}).commit();
    } catch { return reply('Permintaan sedang diproses. Silakan tunggu.',409); }
    const clean = (v: unknown) => String(v ?? '').replace(/[\r\n]/g,' ').slice(0,180);
    const message = ['*PERMINTAAN CEK PEMBAYARAN BMA*','Donatur melaporkan sudah membayar. Belum terverifikasi.', 'Invoice: '+clean(tx.orderId),'Nama: '+(clean(tx.donorName)||'Hamba Allah'),'Program: '+clean(tx.program),'Nominal: Rp '+Number(tx.totalAmount || tx.amount || 0).toLocaleString('id-ID'),'Metode: '+clean(tx.gatewayPaymentMethod || tx.paymentMethod),'Mohon cek mutasi/Casaku sebelum mengubah status.'].join('\n');
    const response = await fetch('https://api.fonnte.com/send',{method:'POST',headers:{Authorization:token,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({target:'6288808691230',message}),signal:AbortSignal.timeout(15000),cache:'no-store'});
    const result = await response.json();
    if (!response.ok || result.status !== true) return reply('Notifikasi gagal. Silakan hubungi admin lewat WhatsApp.',502);
    try { await paymentSanityClient.patch(tx._id).set({adminConfirmationSentAt:new Date().toISOString()}).commit(); } catch { console.error('Admin confirmation accepted but marker could not be saved'); }
    return reply('Permintaan pemeriksaan diterima layanan WhatsApp. Mohon tunggu admin.');
  } catch { return reply('Notifikasi belum dapat dipastikan. Hubungi admin lewat WhatsApp jika diperlukan.',503); }
}
