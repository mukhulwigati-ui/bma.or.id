// app/akun/page.tsx
'use client';

import MemberWelcome, {AboutBma} from '@/components/MemberWelcome';
import {readId,useReadIds} from '@/lib/notification-read';
import {monthKey} from '@/lib/donation-summary';
import React, { useEffect, useState, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bell, History,
  FileText,
  Bookmark,
  Phone,
  Settings,

  LogOut,
  ChevronRight,
  Target,
  HandCoins,
  X,
  Loader2,
  Eye, EyeOff,
  ShieldCheck,
  Users,
  CalendarDays,
  Calculator,
} from 'lucide-react';
import { normalizePhone } from '@/lib/fundraiser/core';
import {
  donationTitle, ensureProfile, fetchMyDonations, getCurrentUser,
  isSuccessful, sumAmount,
} from '@/lib/member';

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';
const SITE_LOCATION = 'Jepara';

export default function AkunPage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [donations, setDonations] = useState<any[]>([]);
  const [referralClicks, setReferralClicks] = useState<number>(0);
  const [hidden,setHidden] = useState(true);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [loadError, setLoadError] = useState('');

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const router = useRouter();

  useEffect(() => {
    let active = true;

    // Views memakai kode referral; hanya membaca, tidak membuat kode baru.
    const loadViews = async () => {
      try {
        const stats = await fetch('/api/fundraiser/stats', { cache: 'no-store' }).then((r) => r.json());
        if (!stats?.referralCode) return;
        const views = await fetch(
          `/api/views?type=referral&slug=${encodeURIComponent(stats.referralCode)}`,
          { cache: 'no-store' }
        ).then((r) => r.json());
        if (active && views?.success) setReferralClicks(Number(views.views) || 0);
      } catch (err) {
        console.warn('Gagal memuat views referral:', err);
      }
    };

    (async () => {
      try {
        const current = await getCurrentUser(supabase);
        if (!current) {
          if (active) setLoading(false);
          return;
        }

        const [prof, rows] = await Promise.all([
          ensureProfile(supabase, current),
          fetchMyDonations(supabase, current),
        ]);
        if (!active) return;

        setUser(current);
        setProfile({ ...prof, email: prof.email || current.email });
        setNewPhone(prof.phone || '');
        setDonations(rows);
        setLoading(false);

        if (prof.phone) void loadViews();
      } catch (err) {
        console.error('Gagal memuat akun:', err);
        if (active) {
          setLoadError('Data akun belum bisa dimuat.');
          setLoading(false);
        }
      }
    })();

    const {data:{subscription}} = supabase.auth.onAuthStateChange(event=>{
      if (event==='SIGNED_OUT') {
        active=false;
        setUser(null); setDonations([]); setProfile(null); setNewPhone('');
        setIsModalOpen(false); setLoading(false);
      }
    });
    return () => {
      subscription.unsubscribe();
      active = false;
    };
  }, [supabase, router]);

  const {ids}=useReadIds(user?.id||'');
  const unread=donations.filter(d=>!ids.has(readId(d.id,d.status))).length;
  const successfulDonations = donations.filter((d) => isSuccessful(d.status));
  const totalAmount = sumAmount(successfulDonations);
  const uniqueProgramsCount = new Set(successfulDonations.map(donationTitle)).size;

  const month = monthKey(new Date());
  const monthAmount = sumAmount(successfulDonations.filter(d=>monthKey(d.created_at)===month));
  const rupiah = (value:number)=>hidden ? 'Rp ••••••' : 'Rp '+value.toLocaleString('id-ID');

  let levelInfo = {
    name: 'Dermawan',
    level: 'LEVEL 1',
    min: 0,
    next: 500000,
  };

  if (totalAmount >= 5000000) {
    levelInfo = {
      name: 'Wakif',
      level: 'LEVEL 5',
      min: 5000000,
      next: 10000000,
    };
  } else if (totalAmount >= 2000000) {
    levelInfo = {
      name: 'Muhsin',
      level: 'LEVEL 4',
      min: 2000000,
      next: 5000000,
    };
  } else if (totalAmount >= 1000000) {
    levelInfo = {
      name: 'Pejuang',
      level: 'LEVEL 3',
      min: 1000000,
      next: 2000000,
    };
  } else if (totalAmount >= 500000) {
    levelInfo = {
      name: 'Sahabat',
      level: 'LEVEL 2',
      min: 500000,
      next: 1000000,
    };
  }

  const [targetBulanan, setTargetBulanan] = useState(500000);
  useEffect(() => {
    try {
      const plan = JSON.parse(localStorage.getItem('bma-istiqamah') || 'null');
      const amount = Number(plan?.amount);
      const factor = plan?.frequency === 'daily' ? 30 : plan?.frequency === 'weekly' ? 4 : plan?.frequency === 'monthly' ? 1 : 0;
      if (Number.isSafeInteger(amount) && amount >= 1000 && amount <= 100000000 && factor) setTargetBulanan(amount * factor);
    } catch { /* keep default */ }
  }, []);

  const progressPercent = Math.min(
    Math.floor((monthAmount / targetBulanan) * 100),
    100
  );

  const handleUpdatePhone = async (e: React.FormEvent) => {
    e.preventDefault();

    const clean = newPhone.replace(/[^0-9]/g, '');
    if (!normalizePhone(clean).valid) {
      alert('Masukkan nomor WhatsApp yang valid!');
      return;
    }
    if (
      profile?.phone &&
      normalizePhone(profile.phone).international !== normalizePhone(clean).international &&
      !confirm('Mengganti nomor dapat membuat riwayat komisi nomor lama tidak tampil dan perlu verifikasi ulang. Lanjutkan?')
    ) {
      return;
    }

    setSavingPhone(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ phone: clean, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (error) throw error;

      setProfile((prev: any) => ({ ...prev, phone: clean }));
      setIsModalOpen(false);

      const res = await fetch('/api/fundraiser/sync', { method: 'POST' });
      const sync = await res.json().catch(() => ({}));
      alert(
        res.ok
          ? 'Nomor WhatsApp berhasil diperbarui!'
          : `Nomor tersimpan, tetapi akun fundraiser belum tersinkron: ${sync.message || 'coba lagi nanti.'}`
      );
    } catch (err: any) {
      alert('Gagal memperbarui: ' + (err?.message || 'Terjadi kesalahan.'));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleLogout = async () => {
    try{
      const res=await fetch('/api/fundraiser/mobile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'}),signal:AbortSignal.timeout(6000)});
      if(!res.ok && ![400,404].includes(res.status))throw new Error();
    }catch{alert('Status notifikasi belum dapat diperbarui. Nonaktifkan notifikasi di menu Mitra pada HP Anda.');}
    await supabase.auth.signOut();

    router.push('/login');
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f8f6] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-[#073f2e] flex items-center justify-center shadow-lg">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>

          <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">
            Memuat akun
          </span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <main className="min-h-screen bg-[#f8f8f6] flex items-center justify-center px-4">
        <div className="w-full bma-shell-width bg-white border border-slate-200 p-6 text-center">
          <p className="text-[12px] font-bold text-slate-800">{loadError}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white">
            Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  if (!user) return <MemberWelcome account/>;

  const displayName = profile?.name?.trim() || profile?.full_name?.trim() || profile?.email?.split('@')[0] || 'Dermawan BMA';

  return (
    <main className="mx-auto max-w-[480px] min-h-screen bg-[#f3f6f4] text-slate-900">
      <div className="space-y-2 pb-4">
        <section className="bg-white p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-[#173e32]">Akun</h1>
            <div className="flex items-center gap-1">
              <Link href="/notifikasi" prefetch={false} aria-label={'Notifikasi, '+unread+' belum dibaca'} className="relative p-3 text-emerald-800"><Bell size={21}/>
                {unread>0 && <span className="absolute right-0 top-0 rounded-full bg-rose-600 px-1.5 text-xs font-bold text-white">{unread>99?'99+':unread}</span>}
              </Link>
            <Link href="/pengaturan" aria-label="Pengaturan akun" className="p-2 text-[#087b65]"><Settings size={21}/></Link></div>
          </div>
          <div className="my-4 flex items-center gap-3">
            {profile?.avatar ? <img alt="" src={profile.avatar} className="size-14 shrink-0 rounded-full object-cover"/> :
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#e5f5ec] text-xl font-bold text-[#087b65]">{displayName.charAt(0).toUpperCase()}</span>}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-bold">{displayName}</h2>
              <p className="truncate text-[14px] text-slate-600">{profile?.email}</p>
            </div>
          </div>
          <Link href="/referral" prefetch={false} className="flex items-center gap-3 rounded-t-2xl bg-gradient-to-r from-[#073f32] to-[#087763] p-4 text-white">
            <HandCoins className="shrink-0 text-[#f2d698]" size={26}/>
            <span className="flex-1"><strong className="block">Fundraiser Center</strong><span className="text-[13px] text-emerald-50">Referral dan komisi · {referralClicks.toLocaleString('id-ID')} tayangan</span></span>
            <ChevronRight size={18}/>
          </Link>
          <Link href="/notifikasi#mitra" prefetch={false} className="flex min-h-12 items-center gap-2 rounded-b-2xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-900">
            <Bell size={17}/><span className="flex-1">Notifikasi donasi referral</span><ChevronRight size={16}/>
          </Link>
          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-[13px] text-slate-500">Total donasi berhasil</p>
              <strong className="break-words text-xl text-[#087b65]">{rupiah(totalAmount)}</strong>
            </div>
            <button type="button" className="p-3 text-[#087b65]" aria-label={hidden?'Tampilkan nominal':'Sembunyikan nominal'} onClick={()=>setHidden(!hidden)}>
              {hidden?<Eye size={20}/>:<EyeOff size={20}/>}
            </button>
          </div>
          <Link href="/donasi-saya" className="mt-1 flex items-center justify-between py-2 text-[14px] font-medium">
            <span>{successfulDonations.length} donasi · {uniqueProgramsCount} program{!hidden && ' · '+levelInfo.name+' ('+levelInfo.level+')'}</span><ChevronRight size={17}/>
          </Link>
        </section>
        <nav aria-label="Pintasan akun" className="grid grid-cols-4 bg-white px-2 py-4">
          {[{title:'Donasi',path:'/donasi-saya',icon:History},{title:'Kuitansi',path:'/kuitansi',icon:FileText},{title:'Favorit',path:'/favorit',icon:Bookmark},{title:'Notifikasi',path:'/notifikasi',icon:Bell}].map(({title,path,icon:Icon})=>
            <Link href={path} key={path} prefetch={false} className="flex flex-col items-center gap-2 text-[13px] font-semibold text-slate-800">
              <span className="grid size-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-800"><Icon size={21}/></span>{title}
            </Link>)}
        </nav>
        <section className="bg-white px-4">
          <Link href="/istiqamah" className="block border-b border-stone-100 py-4">
            <div className="flex items-center justify-between"><h2 className="font-bold text-[#173e32]">Rencana sedekah bulanan</h2><ChevronRight size={18}/></div>
            <p className="mt-2 text-[14px] text-slate-600">{rupiah(monthAmount)} dari {rupiah(targetBulanan)}</p>
            {!hidden && <progress aria-label="Progres target bulanan" className="mt-2 h-2 w-full accent-[#087b65]" max="100" value={progressPercent}/>}
          </Link>
          <div className="flex items-center gap-3 py-3">
            <Phone size={19} className="text-[#087b65]"/>
            <div className="min-w-0 flex-1"><p className="text-[13px] text-slate-600">WhatsApp referral</p><p className="font-medium">{profile?.phone || 'Belum diatur'}</p></div>
            <button className="p-2 font-semibold text-[#087b65]" onClick={()=>{setNewPhone(profile?.phone || '');setIsModalOpen(true);}}>Ubah</button>
          </div>
        </section>

        {[
          { title: 'Program & Komunitas', items: [
            { href: '/amanah', label: 'BMA Amanah', detail: 'Laporan penyaluran', icon: ShieldCheck },
            { href: '/relawan', label: 'BMA Community', detail: 'Komunitas dan relawan', icon: Users },
            { href: '/istiqamah', label: 'BMA Istiqamah', detail: 'Rencana sedekah rutin', icon: CalendarDays },
            { href: '/kurban/target', label: 'Target Kurban', icon: Target },
            { href: '/kalkulator', label: 'Kalkulator Zakat', icon: Calculator },
            { href: '/jadwal-sholat', label: 'BMA Adzan & Jadwal Sholat', detail: 'Pengingat waktu ibadah', icon: CalendarDays },
          ] },
          { title: 'Akun & Bantuan', items: [
            { href: '/pengaturan', label: 'Pengaturan Akun', icon: Settings },

          ] },
        ].map(group => (
          <section key={group.title} className="overflow-hidden bg-white">
            <h2 className="px-4 pt-4 pb-2 font-bold text-[#073f2e]">{group.title}</h2>
            <div className="divide-y divide-slate-100 px-3">
              {group.items.map(({href,label,icon: Icon, ...item}) => (
                <Link key={href} href={href} prefetch={false} className="group flex min-h-[60px] items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#edf4f0] text-[#073f2e]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{label}</span>{'detail' in item && <span className="block text-xs text-slate-500">{item.detail}</span>}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#073f2e]" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        ))}

        {/* =========================================================
            LOGOUT
        ========================================================= */}
        <AboutBma/>
        <button
          onClick={handleLogout}
          className="w-full py-3.5 bg-white border-y border-slate-200/70 text-sm font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50/50 transition flex items-center justify-center gap-2 cursor-pointer shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar dari Akun
        </button>

        {/* =========================================================
            BRAND FOOTER
        ========================================================= */}
        <div className="text-center pt-1 pb-2">
          <p className="text-[8px] leading-relaxed text-slate-400">
            Terima kasih telah menjadi bagian dari gerakan kebaikan
            {' '}
            {SITE_NAME}.
          </p>

          <p className="mt-1 text-[7px] font-semibold uppercase tracking-[0.15em] text-slate-300">
            {SITE_DOMAIN} • {SITE_LOCATION}
          </p>
        </div>

      </div>

      {/* =========================================================
          MODAL WHATSAPP
      ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-[#071521]/70 backdrop-blur-sm z-[70] flex items-center justify-center p-4">

          <div className="relative w-full max-w-sm overflow-hidden bg-white border border-slate-200 shadow-[0_25px_70px_rgba(0,0,0,0.25)]">

            <div className="h-1 bg-gradient-to-r from-[#a37c32] via-[#dfc27e] to-[#a37c32]" />

            <div className="p-5">

              <div className="flex items-center justify-between">

                <div>
                  <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    Pengaturan akun {SITE_SHORT_NAME}
                  </p>

                  <h3 className="mt-1 text-[14px] font-bold text-slate-800">
                    Nomor WhatsApp
                  </h3>
                </div>

                <button
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Tutup"
                  className="w-9 h-9 bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

              </div>

              <form
                onSubmit={handleUpdatePhone}
                className="mt-5 space-y-4"
              >

                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Nomor WhatsApp Baru
                  </label>

                  <input
                    type="tel"
                    placeholder="Contoh: 081234567890"
                    value={newPhone}
                    onChange={(e) =>
                      setNewPhone(e.target.value)
                    }
                    className="mt-2 w-full border border-slate-200 bg-[#f8f8f6] px-4 py-3 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-[#073f2e] focus:bg-white"
                  />

                  <p className="mt-2 text-[8px] leading-relaxed text-slate-400">
                    Nomor ini digunakan untuk identitas referral dan
                    komunikasi terkait akun {SITE_DOMAIN}.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={savingPhone}
                  className="w-full bg-[#073f2e] hover:bg-[#052e21] text-white font-bold py-3 text-[9px] uppercase tracking-[0.16em] transition disabled:bg-slate-300 shadow-md cursor-pointer"
                >
                  {savingPhone
                    ? 'Menyimpan...'
                    : 'Simpan Nomor Baru'}
                </button>

              </form>

            </div>
          </div>
        </div>
      )}
    </main>
  );
}