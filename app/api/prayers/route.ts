import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createHash } from 'node:crypto';
import { readRealtime } from '@/lib/sanity-read';
import { clientInternal } from '@/lib/sanity';
import { cleanPrayer, confirmedStatuses, prayerError } from '@/lib/donor-prayer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const eligible = `_type == "donationTransaction" && !( _id in path("drafts.**") ) &&
  status in $paid && prayerPublic == true && coalesce(prayerHidden,false) == false &&
  defined(prayerKey) && defined(prayerText)`;
const count = 'count(*[_type == "prayerAmin" && prayerKey == ^.prayerKey])';
const validKey = /^[a-f0-9]{32}$/;
type Row = {key:string; text:string; total:number};
const failure = (status:number) => Response.json({ok:false},{status,headers:{'Cache-Control':'no-store'}});

export async function GET(request:Request) {
  const slug = new URL(request.url).searchParams.get('slug')?.trim();
  if(!slug || slug.length>200) return failure(400);
  try {
    const rows = await readRealtime.fetch<Row[]>(
      `*[${eligible} && programSlug == $slug] | order(coalesce(paidAt,_createdAt) desc)[0...20]{
        "key":prayerKey, "text":prayerText, "total":${count}
      }`, {slug,paid:confirmedStatuses}, {cache:'no-store'});
    const prayers = rows.filter(r=>validKey.test(r.key) && !prayerError(cleanPrayer(r.text)))
      .map(r=>({key:r.key,text:cleanPrayer(r.text),total:Number(r.total)||0}));
    return Response.json({prayers},{headers:{'Cache-Control':'public, max-age=10, s-maxage=30'}});
  } catch { return failure(503); }
}

export async function POST(request:Request) {
  if(request.headers.get('sec-fetch-site')==='cross-site' ||
     !request.headers.get('content-type')?.startsWith('application/json')) return failure(403);
  const key = (await request.json().catch(()=>null))?.key;
  if(typeof key!=='string'||!validKey.test(key)) return failure(400);
  try {
    const jar=await cookies();
    const auth=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
      cookies:{getAll:()=>jar.getAll(),setAll:entries=>entries.forEach(({name,value,options})=>jar.set(name,value,options))}
    });
    const {data:{user},error}=await auth.auth.getUser();
    if(error||!user) return failure(401);
    const visible = await readRealtime.fetch<boolean>(
      `defined(*[${eligible} && prayerKey == $key][0]._id)`,
      {key,paid:confirmedStatuses},{cache:'no-store'});
    if(!visible) return failure(404);
    // A deterministic document ID makes retries and simultaneous taps idempotent.
    const id=createHash('sha256').update(key+':'+user.id).digest('hex');
    const writer=clientInternal.withConfig({token:process.env.SANITY_API_WRITE_TOKEN?.trim()||process.env.SANITY_API_TOKEN?.trim()});
    await writer.createIfNotExists({_id:'amin-'+id,_type:'prayerAmin',prayerKey:key});
    const total=await writer.fetch<number>('count(*[_type=="prayerAmin" && prayerKey==$key])',{key},{cache:'no-store'});
    return Response.json({total},{headers:{'Cache-Control':'no-store'}});
  } catch { return failure(503); }
}
