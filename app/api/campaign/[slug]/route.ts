import 'server-only';
import { NextResponse } from 'next/server';
import { loadProgramsResponse } from '@/lib/public-programs';
import { publicProgramDTO } from '@/lib/public-program-dto';
export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slug.trim() || slug.length > 300) return NextResponse.json({success:false,message:'Slug tidak valid'},{status:400});
  try {
    const response = await loadProgramsResponse();
    if (!response.ok) return NextResponse.json({success:false,message:'Gagal memuat detail campaign.'},{status:response.status,headers:{'Cache-Control':'no-store'}});
    const payload = await response.json();
    const data = Array.isArray(payload.data) ? payload.data.find((item: {slug:string}) => item.slug === slug) : undefined;
    if (!data) return NextResponse.json({success:false,message:'Campaign tidak ditemukan'},{status:404});
    return NextResponse.json({success:true,data:publicProgramDTO(data)},{headers:{'Cache-Control':'no-store'}});
  } catch {
    return NextResponse.json({success:false,error:'Gagal memuat detail campaign.'},{status:500});
  }
}
