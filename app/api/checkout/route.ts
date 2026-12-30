import 'server-only';
import {NextResponse} from 'next/server';
import {privateStorageEnabled} from '@/lib/private-storage-stage2';
import {isCanonicalPaymentRequest} from '@/lib/payment-host';
import {POST as internalPost} from '@/lib/internal/payment-checkout';

// Original Next route configuration stays literal for static analysis.
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';
export const maxDuration = 60;

function blocked(message:string,status:number){
  return NextResponse.json({success:false,error:message},{status,headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
  try{
    if(privateStorageEnabled()&&!isCanonicalPaymentRequest(request.url,process.env.NEXT_PUBLIC_SITE_URL)){
      return blocked('Silakan buka halaman program di www.bma.or.id sebelum membuat transaksi.',409);
    }
  }catch{return blocked('Konfigurasi pembayaran belum siap. Silakan coba kembali.',503);}
  // The original verified checkout handler still performs all of its checks.
  // No redirect or payment initiation occurs on a rejected host.
  return internalPost(request);
}
