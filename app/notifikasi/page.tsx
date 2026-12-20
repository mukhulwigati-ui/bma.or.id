'use client';

import {useEffect,useMemo,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import Link from 'next/link';
import {Bell,CheckCheck,CheckCircle2,ChevronRight,Clock3,Info,Newspaper,RefreshCw} from 'lucide-react';
import {donationTitle,fetchMyDonations,formatDate,getCurrentUser,isPending,isSuccessful,loginUrl} from '@/lib/member';
import {readId,useReadIds} from '@/lib/notification-read';

type Notice = {
  key:string; title:string; program:string; date:string;
  kind:'paid'|'pending'|'other'; href:string; action:string;
};
type News = {slug:string; title:string; publishedAt?:string; createdAt?:string};

function toNotice(d:Record<string,unknown>):Notice {
  const paid=isSuccessful(d.status);
  const pending=isPending(d.status);
  const order=String(d.invoice_id || d.order_id || d.orderId || '').trim();
  const resume=pending && Boolean(order);
  const amount=Number(d.amount);
  return {
    key:readId(d.id,d.status),
    title:paid?'Donasi berhasil':pending?'Menunggu pembayaran':'Status donasi diperbarui',
    program:donationTitle(d)+(amount>0?' · Rp '+amount.toLocaleString('id-ID'):''),
    date:formatDate(d.created_at,'short'),
    kind:paid?'paid':pending?'pending':'other',
    href:paid?'/kuitansi':resume?'/payment?order_id='+encodeURIComponent(order):'/donasi-saya',
    action:paid?'Lihat kuitansi':resume?'Lanjutkan pembayaran':'Lihat riwayat',
  };
}

function Updates() {
  const [items,setItems]=useState<News[]|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try {
        const response=await fetch('/api/news',{signal:controller.signal});
        if(!response.ok) throw new Error();
        const json=await response.json();
        if(!json.success||!Array.isArray(json.data)) throw new Error();
        if(!controller.signal.aborted) setItems(json.data);
      } catch { if(!controller.signal.aborted) setError(true); }
    }
    void load();
    return ()=>controller.abort();
  },[retry]);
  if(error) return <p role="alert" className="py-6">Kabar belum dapat dimuat. <button className="underline" onClick={()=>{setError(false);setRetry(n=>n+1);}}>Coba lagi</button></p>;
  if(!items) return <p role="status" className="py-6">Memuat kabar…</p>;
  return <section>
    <h2 className="pt-4 font-bold">Berita terbaru</h2>
    {!items.length && <p className="py-6">Belum ada berita terbaru.</p>}
    {items.map(item=><Link key={item.slug} href={'/news/'+encodeURIComponent(item.slug)} prefetch={false}
      className="flex items-center gap-3 border-b border-stone-100 py-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-800"><Newspaper size={20}/></span>
      <span className="min-w-0 flex-1"><span className="block break-words text-[15px] font-semibold">{item.title}</span>
        <span className="text-[13px] text-slate-500">{formatDate(item.publishedAt||item.createdAt,'short')}</span></span>
      <ChevronRight size={17}/>
    </Link>)}
    <Link href="/news" className="block py-5 text-center font-semibold text-[#087b65]">Semua berita</Link>
  </section>;
}

const filters = [['all','Semua'],['unread','Belum dibaca'],['pending','Menunggu'],['paid','Berhasil']] as const;

export default function NotifikasiPage() {
  const supabase=useMemo(()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),[]);
  const [owner,setOwner]=useState('');
  const [items,setItems]=useState<Notice[]>([]);
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState(false);
  const [reload,setReload]=useState(0);
  const [filter,setFilter]=useState<typeof filters[number][0]>('all');
  const [news,setNews]=useState(false);
  const [visited,setVisited]=useState(false);
  function showNews(value:boolean){
    if(value) setVisited(true);
    setNews(value);
  }
  const [limit,setLimit]=useState(20);
  const {ids,mark}=useReadIds(owner);

  useEffect(()=>{
    let active=true;
    let currentId:string | null=null;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT' || (event==='SIGNED_IN' && currentId!==null && session?.user.id!==currentId)){
        active=false;
        setItems([]);setFailed(false);setOwner('');setLoading(false);
        currentId='';
        if(session?.user.id){setLoading(true);setReload(n=>n+1);}
      }
    });
    async function load(){
      try{
        const user=await getCurrentUser(supabase);
        if(!active) return;
        currentId=user?.id || '';
        if(!user){setOwner('');setItems([]);return;}
        const rows=await fetchMyDonations(supabase,user);
        if(active){setOwner(user.id);setItems(rows.map(toNotice));}
      }catch{
        if(active){setItems([]);setFailed(true);}
      }finally{if(active)setLoading(false);}
    }
    void load();
    return ()=>{active=false;subscription.unsubscribe();};
  },[supabase,reload]);

  const unread=items.filter(item=>!ids.has(item.key));
  const visible=filter==='all'?items:filter==='unread'?unread:items.filter(item=>item.kind===filter);
  function refresh(){setLoading(true);setFailed(false);setReload(n=>n+1);}

  return <main className="min-h-screen bg-white text-[#183e32]">
    <div className="flex items-center justify-between px-4 pt-4">
      <h1 className="text-xl font-bold">Notifikasi</h1>
      {owner && !news && <button disabled={loading} onClick={refresh} aria-label="Perbarui notifikasi" className="p-3"><RefreshCw size={18} className={loading?'animate-spin':''}/></button>}
    </div>
    <div className="sticky top-[60px] z-20 mt-2 grid grid-cols-2 border-b border-stone-100 bg-white">
      {['Donasi','Kabar BMA'].map((text,index)=><button key={text} aria-pressed={news===(index===1)} onClick={()=>showNews(index===1)}
        className="border-b-[3px] border-transparent py-3 text-[15px] font-semibold text-slate-500 aria-pressed:border-[#087b65] aria-pressed:text-[#087b65]">
        {text}{!index && unread.length>0 && <span className="ml-2 rounded-full bg-[#087b65] px-2 py-0.5 text-[12px] text-white">{unread.length}</span>}
      </button>)}
    </div>
    <div className="px-4">
      <div hidden={!news}>{visited && <Updates/>}</div>
      {!news && (loading ? <p role="status" className="py-8 text-center">Memuat notifikasi…</p> :
        failed ? <p role="alert" className="py-6">Notifikasi belum dapat dimuat. <button onClick={refresh} className="underline">Coba lagi</button></p> :
        !owner ? <section className="py-10 text-center">
          <span className="mx-auto grid size-20 place-items-center rounded-full bg-[#e5f5ec] text-[#087b65]"><Bell size={36}/></span>
          <h2 className="mt-5 text-lg font-bold">Pantau kabar donasimu</h2>
          <p className="mx-auto my-3 max-w-xs text-[15px] leading-relaxed text-slate-600">Masuk untuk melihat status pembayaran dan membuka kuitansi donasi.</p>
          <Link href={loginUrl('/notifikasi')} className="mt-5 block rounded-xl bg-[#087b65] py-3 font-bold text-white">Masuk sekarang</Link>
          <button className="mt-3 py-2 font-semibold text-[#087b65]" onClick={()=>showNews(true)}>Baca kabar BMA</button>
        </section> : <>
          <div className="flex gap-2 overflow-x-auto py-4">
            {filters.map(([key,label])=><button key={key} onClick={()=>{setFilter(key);setLimit(20);}} aria-pressed={filter===key}
              className="shrink-0 rounded-full bg-[#edf5f0] px-3 py-2 text-[14px] font-medium aria-pressed:bg-[#087b65] aria-pressed:text-white">{label}</button>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 text-[13px]">
            <p role="status">{unread.length} belum dibaca</p>
            {unread.length>0 && <button className="flex items-center gap-1 font-semibold text-[#087b65]" onClick={()=>mark(unread.map(n=>n.key))}><CheckCheck size={17}/>Tandai semua dibaca</button>}
          </div>
          {!visible.length && <div className="py-10 text-center">
            <p>{!items.length?'Belum ada notifikasi donasi.':filter==='unread'?'Semua notifikasi sudah dibaca.':'Tidak ada notifikasi untuk filter ini.'}</p>
            <Link href={items.length?'/donasi-saya':'/program'} className="mt-4 block font-semibold text-[#087b65]">{items.length?'Lihat Donasi Saya':'Jelajahi program'}</Link>
          </div>}
          {visible.slice(0,limit).map(item=>{
            const Icon=item.kind==='paid'?CheckCircle2:item.kind==='pending'?Clock3:Info;
            const read=ids.has(item.key);
            return <article key={item.key} className={'-mx-4 flex gap-3 border-b border-stone-100 px-4 py-4 '+(read?'bg-white':'bg-[#f3faf6]')}>
              <span className={'grid size-10 shrink-0 place-items-center rounded-full '+(item.kind==='pending'?'bg-amber-100 text-amber-800':'bg-emerald-100 text-emerald-800')}><Icon size={20}/></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1"><h2 className="text-[15px] font-bold">{item.title}</h2><span className="text-[12px] text-slate-600">{item.date}</span></div>
                <p className="mt-1 text-[14px] text-slate-600">{item.program}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[13px]">
                  <Link href={item.href} prefetch={false} onClick={()=>mark([item.key])} className="py-2 font-semibold text-[#087b65]">{item.action}</Link>
                  {!read && <button onClick={()=>mark([item.key])} className="py-2 text-slate-600">Tandai dibaca</button>}
                </div>
              </div>
            </article>;
          })}
          {visible.length>limit && <button onClick={()=>setLimit(n=>n+20)} className="w-full py-4 font-semibold">Lihat lainnya</button>}
        </>)}
    </div>
  </main>;
}
