'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import { getCurrentUser } from '@/lib/member';
import { authDestination } from '@/lib/auth-destination';

const screens = {
  login: ['Masuk', 'Masuk ke akun BMA', 'Lihat riwayat donasi, kuitansi, dan kabar program yang Anda dukung.', 'Masuk'],
  register: ['Daftar', 'Buat akun BMA', 'Simpan riwayat donasi dan ikuti perkembangan program pilihan Anda.', 'Daftar'],
  forgot: ['Lupa kata sandi', 'Atur ulang kata sandi', 'Masukkan email akun BMA untuk menerima tautan pemulihan.', 'Kirim tautan pemulihan'],
  update: ['Pemulihan akun', 'Buat kata sandi baru', 'Masukkan kata sandi baru untuk akun Anda.', 'Simpan kata sandi'],
} as const;
type Mode = keyof typeof screens;
const inputStyle = 'mt-2 block min-h-12 w-full rounded-xl border border-[#d6e2dc] bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#087b65]';
const primary = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#087b65] px-4 py-3 font-bold text-white hover:bg-[#06694f] disabled:opacity-60';
const accent = 'font-semibold text-[#087b65] hover:underline';
const callbackUrl = () => window.location.origin + '/auth/callback';

function Password({id,label,value,onChange,current=false}:{
  id:string;label:string;value:string;onChange:(v:string)=>void;current?:boolean;
}) {
  const [visible,setVisible]=useState(false);
  return <div>
    <label htmlFor={id} className="text-[15px] font-semibold">{label}</label>
    <div className="relative">
      <input id={id} name={id} type={visible?'text':'password'} required autoComplete={current?'current-password':'new-password'}
        value={value} onChange={e=>onChange(e.target.value)} className={inputStyle+' pr-14'}
        placeholder={id==='confirm'?'Ulangi kata sandi':current?'Masukkan kata sandi':'Minimal 6 karakter'} />
      <button type="button" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-slate-500"
        aria-label={(visible?'Sembunyikan ':'Tampilkan ')+label.toLowerCase()} aria-pressed={visible}
        onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button>
    </div>
  </div>;
}

function Waiting() {
  return <div role="status" className="flex min-h-[55dvh] items-center justify-center gap-2 text-[#087b65]">
    <Loader2 size={20} className="animate-spin"/> Memuat akun…
  </div>;
}

function AuthForm() {
  const params=useSearchParams();
  const router=useRouter();
  const raw=params.get('mode');
  const mode:Mode=raw==='register'||raw==='forgot'||raw==='update'?raw:'login';
  const target=authDestination(params.get('redirect'));
  const register=mode==='register', update=mode==='update', forgot=mode==='forgot';
  const [bar,title,description,submitLabel]=screens[mode];
  const [email,setEmail]=useState('');
  const [name,setName]=useState('');
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false);
  const [checking,setChecking]=useState(true);
  const [error,setError]=useState('');
  const [sent,setSent]=useState(false);
  const [saved,setSaved]=useState(false);
  const supabase=useMemo(()=>createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ),[]);

  function change(next:Mode) {
    if(busy) return;
    const url=new URL(window.location.href);
    url.searchParams.delete('error');
    if(next==='login') url.searchParams.delete('mode'); else url.searchParams.set('mode',next);
    window.history.replaceState(null,'',url);
    setPassword('');setConfirm('');setError('');setSent(false);
    window.scrollTo(0,0);
  }

  useEffect(()=>{
    let active=true;
    async function check(){
      try {
        const user=await getCurrentUser(supabase);
        if(!active) return;
        if(user && !update){router.replace(target);return;}
        if(!user && update){router.replace('/login?mode=forgot&error=callback&redirect='+encodeURIComponent(target));return;}
      } catch {
        if(!active) return;
        if(update){router.replace('/login?mode=forgot&error=callback');return;}
      }
      if(active) setChecking(false);
    }
    void check();
    return ()=>{active=false;};
  },[supabase,router,update,target]);

  // Keep the provider callback URL fixed. Only the internal destination goes into this cookie.
  function rememberDestination() {
    document.cookie='bma-auth-next='+encodeURIComponent(target)+'; Path=/auth/callback; Max-Age=3600; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');
  }

  function report(cause:unknown){
    const message=cause instanceof Error?cause.message:'';
    setError(/invalid login credentials/i.test(message)?'Email atau kata sandi salah. Silakan coba lagi.'
      :/email not confirmed/i.test(message)?'Email belum diverifikasi. Periksa kotak masuk Anda.'
      :/rate limit|too many|after \d+ seconds/i.test(message)?'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'
      :/weak password|password should/i.test(message)?'Gunakan kata sandi yang lebih panjang dan sulit ditebak.'
      :/same password|different from/i.test(message)?'Pilih kata sandi yang berbeda dari sebelumnya.'
      :/already registered/i.test(message)?'Coba masuk atau gunakan fitur lupa kata sandi.'
      :'Permintaan belum berhasil. Periksa koneksi lalu coba lagi.');
    setBusy(false);
  }

  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy) return;
    setError('');
    if(register && !name.trim()) return setError('Masukkan nama lengkap Anda.');
    if((register||update) && password.length<6) return setError('Gunakan minimal 6 karakter untuk kata sandi.');
    if((register||update) && password!==confirm) return setError('Konfirmasi kata sandi belum cocok.');
    setBusy(true);
    try {
      if(update){
        const {error}=await supabase.auth.updateUser({password});
        if(error) throw error;
        setPassword('');setConfirm('');setSaved(true);setBusy(false);return;
      }
      if(forgot||register){
        rememberDestination();
        if(forgot){
          const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:callbackUrl()});
          if(error) throw error;
        }else{
          const {data,error}=await supabase.auth.signUp({email:email.trim(),password,
            options:{data:{full_name:name.trim()},emailRedirectTo:callbackUrl()}});
          if(error) throw error;
          if(data.session){router.replace(target);router.refresh();return;}
        }
        setPassword('');setConfirm('');setSent(true);setBusy(false);return;
      }
      const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(error) throw error;
      router.replace(target);router.refresh();
    }catch(err){report(err);}
  }

  async function google(){
    if(busy) return;
    setBusy(true);setError('');
    try{
      rememberDestination();
      const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:callbackUrl()}});
      if(error) throw error;
    }catch(err){report(err);}
  }

  if(checking) return <Waiting/>;
  const message=error || (params.get('error')==='callback'?'Tautan tidak dapat digunakan. Buka tautan terbaru di browser yang sama atau coba lagi.':'');
  return <main className="min-h-dvh bg-white text-[#163e32]">
    <header className="flex h-[60px] items-center gap-2 border-b border-stone-100 px-3">
      <button type="button" disabled={busy} aria-label="Kembali" className="grid size-11 place-items-center rounded-full hover:bg-emerald-50"
        onClick={()=>{if(register||forgot) change('login');else router.replace(params.has('redirect')?target:'/');}}>
        <ArrowLeft size={22}/>
      </button>
      <span className="font-semibold">{bar}</span>
      <Link href="/" aria-label="Beranda BMA" className="ml-auto mr-2"><img alt="BMA" src="/images/logo-bma.png" className="h-7 w-auto max-w-24 object-contain"/></Link>
    </header>
    <section className="px-5 pb-10 pt-7">
      {sent||saved ? <div role="status" className="space-y-4 pt-6 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#e7f6ee] text-[#087b65]"><MailCheck size={31}/></span>
        <h1 className="text-2xl font-bold">{saved?'Kata sandi diperbarui':'Periksa email Anda'}</h1>
        {saved?<Link href={target} className={primary}>Lanjutkan</Link>:<>
          <p className="break-words text-[15px] leading-relaxed text-slate-600">{forgot?'Jika email ini terdaftar, tautan pemulihan akan dikirim ke ':'Periksa tautan verifikasi di '}<strong>{email.trim()}</strong>. Buka tautan di browser ini. Periksa juga folder spam.</p>
          <button className={primary} onClick={()=>change('login')}>Kembali ke halaman masuk</button>
          <button className={accent} onClick={()=>setSent(false)}>Ubah email</button>
        </>}
      </div> : <>
        <h1 className="text-[24px] font-bold leading-tight tracking-tight">{title}</h1>
        <p className="mb-6 mt-2 text-[15px] leading-relaxed text-slate-600">{description}</p>
        {mode==='login' && params.get('reason')==='canonical-payment' && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-[14px] leading-relaxed text-emerald-900">Untuk menjaga riwayat donasi, masuk dengan akun BMA yang sama sebelum melanjutkan pembayaran. Sesi lama di alamat tanpa www tidak dipindahkan.</p>}
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="min-w-0 space-y-4" key={mode}>
            {register && <div><label htmlFor="full-name" className="text-[15px] font-semibold">Nama lengkap</label>
              <input id="full-name" name="name" required autoComplete="name" maxLength={100} placeholder="Masukkan nama lengkap"
                value={name} onChange={e=>setName(e.target.value)} className={inputStyle}/></div>}
            {!update && <div><label htmlFor="email" className="text-[15px] font-semibold">Alamat email</label>
              <input id="email" name="email" required type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
                value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com" className={inputStyle}/></div>}
            {!forgot && <Password id="password" label={update?'Kata sandi baru':'Kata sandi'} current={mode==='login'} value={password} onChange={setPassword}/>}
            {(register||update) && <Password id="confirm" label="Konfirmasi kata sandi" value={confirm} onChange={setConfirm}/>}
            {mode==='login' && <div className="text-right"><button type="button" className={accent+' text-[14px]'} onClick={()=>change('forgot')}>Lupa kata sandi?</button></div>}
            {register && <p className="text-[13px] leading-relaxed text-slate-600">Dengan mendaftar, Anda menyetujui <Link className={accent} href="/syarat-ketentuan">Syarat dan Ketentuan</Link> serta <Link className={accent} href="/kebijakan-privasi">Kebijakan Privasi</Link> BMA.</p>}
            {message && <p role="alert" className="rounded-xl bg-red-50 p-3 text-[14px] text-red-800">{message}</p>}
            <button type="submit" className={primary}>{busy?<><Loader2 className="animate-spin" size={19}/>Memproses…</>:submitLabel}</button>
          </fieldset>
        </form>
        {!update && <p className="mt-5 text-center text-[15px] text-slate-600">{forgot?'':register?'Sudah punya akun? ':'Belum punya akun? '}
          <button type="button" disabled={busy} className={accent} onClick={()=>change(register||forgot?'login':'register')}>
            {forgot?'Kembali ke halaman masuk':register?'Masuk sekarang':'Daftar sekarang'}
          </button></p>}
        {!forgot && !update && <>
          <div className="my-6 flex items-center gap-4 text-[14px] text-slate-500"><span className="h-px flex-1 bg-stone-200"/>atau<span className="h-px flex-1 bg-stone-200"/></div>
          <button type="button" disabled={busy} onClick={google}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-stone-200 font-semibold text-slate-800 hover:bg-stone-50">
            <img src="/google-icon.svg" alt="" className="size-5"/>{register?'Daftar':'Masuk'} dengan Google
          </button>
        </>}
        <Link href="/bantuan" className="mt-6 block text-center text-[14px] font-medium text-[#087b65]">Butuh bantuan?</Link>
      </>}
    </section>
  </main>;
}

export default function LoginPage(){
  return <Suspense fallback={<Waiting/>}><AuthForm/></Suspense>;
}
