import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { authDestination } from '@/lib/auth-destination';

export async function GET(request:Request) {
  const {searchParams,origin}=new URL(request.url);
  const code=searchParams.get('code');
  const jar=await cookies();
  const next=authDestination(jar.get('bma-auth-next')?.value,'/');
  const finish=(path:string)=>{
    const response=NextResponse.redirect(new URL(path,origin));
    response.headers.set('Cache-Control','private, no-store');
    response.cookies.set('bma-auth-next','',{path:'/auth/callback',maxAge:0});
    return response;
  };
  if (code) {
    const client=createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {cookies:{
        getAll:()=>jar.getAll(),
        setAll:entries=>entries.forEach(({name,value,options})=>jar.set(name,value,{...options,path:'/'}))
      }}
    );
    const {data,error}=await client.auth.exchangeCodeForSession(code);
    if (!error && data.session) {
      if ('redirectType' in data && data.redirectType==='recovery') return finish('/login?mode=update&redirect='+encodeURIComponent(next));
      return finish(next);
    }
  }
  return finish('/login?error=callback&redirect='+encodeURIComponent(next));
}
