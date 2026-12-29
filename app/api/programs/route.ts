import 'server-only';
import { NextResponse } from 'next/server';
import { loadProgramsResponse } from '@/lib/public-programs';
import { publicProgramsPayload } from '@/lib/public-program-dto';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export async function GET() {
  try {
    const response=await loadProgramsResponse();
    if(!response.ok) return NextResponse.json({success:false,message:'Gagal memuat program.'},{status:response.status,headers});
    return NextResponse.json(publicProgramsPayload(await response.json()),{headers});
  }catch{
    return NextResponse.json({success:false,message:'Gagal memuat program.'},{status:500,headers});
  }
}
