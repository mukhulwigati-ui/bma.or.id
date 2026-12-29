import 'server-only';
import {NextResponse} from 'next/server';
import {privateStorageEnabled} from '@/lib/private-storage-stage2';
import {authorizePaymentMutation} from '@/lib/payment-authority';
import {POST as internalPost} from '@/lib/internal/payment-notify-admin';

const reply=(message:string,status:number)=>NextResponse.json({message},{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request) {
  // Preserve the existing handler exactly before the gated cutover.
  try{
    if(!privateStorageEnabled())return await internalPost(request);
    const origin=request.headers.get('origin');
    if(origin!==new URL(request.url).origin)return reply('Permintaan tidak valid.',403);
    const body=await request.clone().json();
    const orderId=typeof body?.orderId==='string'?body.orderId.trim():'';
    if(!orderId||orderId.length>180)return reply('Transaksi tidak valid.',400);
    if(!await authorizePaymentMutation(orderId))return reply('Verifikasi pemilik transaksi diperlukan.',403);
    // Original handler still performs its own origin, pending-status and
    // revision/idempotency checks. The cloned read leaves its body untouched.
    return await internalPost(request);
  }catch{return reply('Permintaan belum dapat diverifikasi.',403);}
}
