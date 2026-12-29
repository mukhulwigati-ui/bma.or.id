// Public prayer display and Amini are paused. Keep the URL for legacy clients.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = {'Cache-Control':'private, no-store'};
export async function GET() {
  return Response.json({prayers:[]},{headers});
}
export async function POST() {
  return Response.json({ok:false,error:'Fitur amini sementara tidak tersedia.'},{status:403,headers});
}
