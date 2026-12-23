'use client';

import {useEffect,useMemo,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import Link from 'next/link';
import {Eye,EyeOff,Smartphone,Bell,CheckCheck,CheckCircle2,ChevronRight,Clock3,Info,Newspaper,RefreshCw} from 'lucide-react';
import {donationTitle,fetchMyDonations,formatDate,getCurrentUser,isPending,isSuccessful,loginUrl} from '@/lib/member';
import {readId,useReadIds} from '@/lib/notification-read';

type Notice = {
  key:string; title:string; program:string; date:string;
  kind:'paid'|'pending'|'other'; href:string; action:string;
};
type News = {slug:string; title:string; publishedAt?:string; createdAt?:string};

function toNotice(d:Record<string,unknown>):Notice {
  const paid=isSuccessful(d.status);
  const pending=!!String(d.status||'').trim() && isPending(d.status);
  const order=String(d.invoice_id || d.order_id || d.orderId || '').trim();
  const resume=pending && Boolean(order) && String(d.status).trim().toLowerCase()!=='processing';
  const amount=Number(d.amount);
  return {
    key:readId(d.id,d.status),
    title:paid?'Donasi berhasil':pending?'Menunggu pembayaran':'Status donasi diperbarui',
    program:donationTitle(d)+(amount>0?' · Rp '+amount.toLocaleString('id-ID'):''),
    date:formatDate(d.created_at,'short'),
    kind:paid?'paid':pending?'pending':'other',
    href:paid?'/kuitansi'+(order?'#transaksi='+encodeURIComponent(order):''):resume?'/payment?order_id='+encodeURIComponent(order):order?'/thank-you?order_id='+encodeURIComponent(order):'/donasi-saya',
    action:paid?'Lihat kuitansi':resume?'Lanjutkan pembayaran':order?'Lihat status':'Lihat riwayat',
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
  const [tab,setTab]=useState(0);
  const news=tab===2;
  useEffect(()=>{
    const sync=()=>setTab(location.hash==='#mitra'?1:location.hash==='#kabar'?2:0);
    sync();
    window.addEventListener('hashchange',sync);
    return ()=>window.removeEventListener('hashchange',sync);
  },[]);
  function select(index:number){
    window.history.replaceState(window.history.state,'',['#donasi','#mitra','#kabar'][index]);
    setTab(index);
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

  return <main className="mx-auto max-w-[480px] min-h-screen bg-white pb-6 text-[#183e32]">
    <div className="flex items-center justify-between px-4 pt-4">
      <h1 className="text-xl font-bold">Notifikasi</h1>
      {owner && tab===0 && <button disabled={loading} onClick={refresh} aria-label="Perbarui notifikasi" className="p-3"><RefreshCw size={18} className={loading?'animate-spin':''}/></button>}
    </div>
    <div className="sticky top-[60px] z-20 mt-2 grid grid-cols-3 border-b border-stone-100 bg-white">
      {['Donasi','Mitra','Kabar BMA'].map((text,index)=><button key={text} aria-pressed={tab===index} onClick={()=>select(index)}
        className="border-b-[3px] border-transparent py-3 text-[15px] font-semibold text-slate-500 aria-pressed:border-[#087b65] aria-pressed:text-[#087b65]">
        {text}{!index && unread.length>0 && <span className="ml-2 rounded-full bg-[#087b65] px-2 py-0.5 text-[12px] text-white">{unread.length}</span>}
      </button>)}
    </div>
    <div className="px-4">
      {news && <Updates/>}
      {tab===1 && (loading?<p role="status" className="py-6">Memuat akun…</p>:<Partner key={owner} owner={owner}/>)}
      {tab===0 && (loading ? <p role="status" className="py-8 text-center">Memuat notifikasi…</p> :
        failed ? <p role="alert" className="py-6">Notifikasi belum dapat dimuat. <button onClick={refresh} className="underline">Coba lagi</button></p> :
        !owner ? <section className="py-10 text-center">
          <span className="mx-auto grid size-20 place-items-center rounded-full bg-[#e5f5ec] text-[#087b65]"><Bell size={36}/></span>
          <h2 className="mt-5 text-lg font-bold">Kabar donasi Anda</h2>
          <p className="mx-auto my-3 max-w-xs text-[15px] leading-relaxed text-slate-600">Masuk untuk melihat pembayaran yang menunggu dan membuka kuitansi. Donasi referral ada di tab Mitra.</p>
          <Link href={loginUrl('/notifikasi')} className="mt-5 block rounded-xl bg-[#087b65] py-3 font-bold text-white">Masuk sekarang</Link>
          <button className="mt-3 py-2 font-semibold text-[#087b65]" onClick={()=>select(2)}>Baca kabar BMA</button>
        </section> : <>
          <div className="grid grid-cols-2 gap-2 py-4">
            {([['pending','Menunggu',Clock3],['paid','Berhasil',CheckCircle2]] as const).map(([key,label,Icon])=>
              <button key={key} className={'rounded-xl p-3 text-left '+(key==='paid'?'bg-emerald-50 text-emerald-900':'bg-amber-50 text-amber-900')} onClick={()=>{setFilter(key);setLimit(20)}}>
                <span className="flex items-center justify-between"><Icon size={19}/><strong className="text-xl">{items.filter(n=>n.kind===key).length}</strong></span>
                <span className="mt-1 block text-sm font-semibold">{label}</span>
              </button>)}
          </div>
          <div className="flex flex-wrap gap-2 pb-4">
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
                <p className="mt-1 break-words text-[14px] text-slate-600">{item.program}</p>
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

type PartnerData={
  state:'verified'|'inactive'|'verify'|'profile'|'error';
  pending?:boolean;
  automatic?:number;
  configured?:boolean;
  expires?:string[];
  events?:{title?:string;date:string;amount:number}[];
};
function stamp(value:string){
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB':'—';
}
function SoundTest(){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function test(){
    setBusy(true);setMessage('Mengirim uji suara…');
    try{
      const res=await fetch('/api/fundraiser/push?action=test',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      const ok=res.ok && (await res.json()).success;
      setMessage(ok?'Firebase menerima permintaan. Periksa bunyi di HP Anda.':
        res.status===429?'Tunggu satu menit sebelum mencoba lagi.':
        res.status===502?'Firebase belum menerima uji suara. Periksa pendaftaran HP di Mitra.':'Periksa akun Mitra dan pendaftaran HP Anda.');
    }catch{setMessage('Koneksi terganggu. Coba lagi.');}
    finally{setBusy(false);}
  }
  return <div className="mt-4 border-t border-white/30 pt-3">
    <p className="text-sm leading-relaxed">Buka halaman ini di komputer, lalu kunci HP yang terakhir didaftarkan. Tes ini memakai nada notifikasi tanpa membuat donasi.</p>
    <button type="button" disabled={busy} onClick={test} className="mt-2 rounded-xl border border-white/70 px-4 py-3 font-semibold disabled:opacity-60">Uji suara di HP</button>
    <p role="status" className="mt-2 text-sm">{message}</p>
  </div>;
}
function Partner({owner}:{owner:string}){
  const [data,setData]=useState<PartnerData|null>(null);
  const [revision,setRevision]=useState(0);
  const [hidden,setHidden]=useState(true);
  useEffect(()=>{
    if(!owner)return;
    const controller=new AbortController();
    async function check(){
      try{
        const res=await fetch('/api/fundraiser/push',{signal:controller.signal,cache:'no-store'});
        const result=await res.json();
        if(!controller.signal.aborted)setData(res.ok?result:{state:[400,404].includes(res.status)?'profile':'error'});
      }catch{if(!controller.signal.aborted)setData({state:'error'});}
    }
    void check();
    return ()=>controller.abort();
  },[owner,revision]);
  useEffect(()=>{
    if(!owner)return;
    const refresh=()=>{if(!document.hidden)setRevision(n=>n+1);};
    document.addEventListener('visibilitychange',refresh);
    const timer=window.setInterval(refresh,data?.pending?10000:data?.state==='verify'?30000:180000);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[owner,data?.state,data?.pending]);
  const verified=data?.state==='verified';
  const dates=data?.expires||[];
  const events=data?.events||[];
  const message=!owner?'Masuk dengan akun fundraiser untuk memeriksa perangkat dan donasi referral.':
    !data?'Memeriksa pendaftaran…':data.state==='error'?'Status belum dapat diperiksa. Coba lagi.':
    data.state==='profile'?'Lengkapi nomor WhatsApp di Akun.':
    data.state==='inactive'?'Periksa status akun di Fundraiser Center. Akun harus aktif dan terhubung ke nomor Anda.':
    data.state==='verify'?'Verifikasi nomor WhatsApp fundraiser melalui admin BMA.':
    data.automatic?data.automatic+' perangkat terdaftar otomatis tanpa perpanjangan mingguan.':
    data.pending?'Login diterima. Pendaftaran HP belum selesai. Kembali ke layar login dan ketuk “Kembali ke aplikasi BMA” sebelum sesi tiga menit berakhir.':
    dates.length?dates.length+' pendaftaran perangkat belum kedaluwarsa.':'HP belum terdaftar. Mulai dari menu Mitra di aplikasi BMA Android.';
  return <section className="space-y-4 py-4">
    <div className="rounded-2xl bg-gradient-to-br from-[#074533] to-[#087763] p-4 text-white">
      <div className="flex items-center gap-2"><Smartphone size={20}/><h2 className="flex-1 font-bold">Notifikasi fundraiser</h2>
        {owner && <button type="button" className="p-2" aria-label="Perbarui status perangkat" disabled={!data} onClick={()=>{setData(null);setRevision(n=>n+1)}}><RefreshCw size={18}/></button>}
      </div>
      <p role="status" className="mt-2 text-[15px] leading-relaxed">{message}</p>
      {verified && <span className="mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-950">✓ WhatsApp terverifikasi</span>}
      {verified && !data?.automatic && dates.length>0 && <p className="mt-2 text-sm">Masa berlaku {dates.length>1?'terdekat ':''}sampai {stamp(dates[0])}.</p>}
      {verified && data?.configured && (data.automatic||0)>0 && <SoundTest key={owner}/>}
      {verified && !data?.configured && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Pengiriman notifikasi belum dikonfigurasi di server BMA. Hubungi admin.</p>}
      <Link className="mt-4 block rounded-xl bg-white px-2 py-3 text-center font-semibold text-emerald-800" prefetch={false}
        href={!owner?loginUrl('/notifikasi#mitra'):data?.state==='profile'?'/akun':'/referral'}>
        {!owner?'Masuk sebagai mitra':data?.state==='profile'?'Buka akun':'Buka Fundraiser Center'}</Link>
    </div>
    <details open={!verified||!data?.automatic} className="group rounded-2xl border border-slate-200 px-4">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-[15px] font-bold">Cara mengaktifkan di Android<ChevronRight className="group-open:rotate-90" size={18}/></summary>
      <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700">
        <li>Halaman web ini hanya menampilkan status. Tutup tab dengan tombol X jika ada, lalu buka aplikasi BMA Android versi 0.12.0 (build 35) atau lebih baru.</li>
        <li>Di baris bawah aplikasi, ketuk <strong>Mitra</strong> di antara Ibadah dan Akun. Jika muncul pilihan, ketuk <strong>Aktifkan notifikasi</strong> atau <strong>Masuk sebagai mitra</strong>. Masuk dengan akun fundraiser yang sama.</li>
        <li>Izinkan notifikasi Android. Jika browser tidak kembali otomatis, ketuk <strong>Kembali ke aplikasi BMA</strong>.</li>
        <li>Setelah terdaftar, kembali ke halaman ini dan ketuk <strong>Uji suara di HP</strong>. Suara donasi aktif otomatis. Anda dapat mematikannya di menu Mitra. Periksa volume notifikasi dan mode Jangan Ganggu.</li>
      </ol>
      <p className="my-4 text-sm leading-relaxed text-slate-600">Status perangkat tidak menunjukkan izin suara di HP. Versi lama masih menggunakan kode sementara. Perbarui aplikasi untuk beralih ke login otomatis.</p>
    </details>
    {verified && <div>
      <div className="flex items-center justify-between"><h2 className="font-bold">Donasi referral terbaru</h2>
        <button type="button" aria-label={hidden?'Tampilkan nominal':'Sembunyikan nominal'} onClick={()=>setHidden(!hidden)} className="p-3 text-emerald-800">{hidden?<Eye size={18}/>:<EyeOff size={18}/>}</button>
      </div>
      <p className="mb-2 text-sm text-slate-600">Maksimal 20 donasi terverifikasi yang sudah tercatat untuk Anda.</p>
      {!events.length && <p className="py-4 text-[15px]">Belum ada donasi referral terverifikasi.</p>}
      {events.map((event,i)=><article key={i} className="flex items-start gap-3 border-b border-slate-100 py-4">
        <CheckCircle2 size={20} className="shrink-0 text-emerald-700"/>
        <div className="min-w-0"><h3 className="break-words font-semibold">{event.title||'Program BMA'}</h3>
          <p className="my-1 text-sm text-slate-600">{stamp(event.date)}</p>
          <strong className="text-emerald-800">{hidden?'Rp ••••••':'Rp '+Number(event.amount).toLocaleString('id-ID')}</strong>
        </div>
      </article>)}
    </div>}
    <Link className="flex items-center justify-between py-3 font-semibold text-emerald-800" href="/referral" prefetch={false}>Fundraiser Center<ChevronRight size={18}/></Link>
  </section>;
}
