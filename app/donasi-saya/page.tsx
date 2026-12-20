// app/donasi-saya/page.tsx
'use client';

import CopyPayment from '@/app/payment/CopyPayment';
import MemberWelcome from '@/components/MemberWelcome';
import {donationCsv,monthKey,monthLabel} from '@/lib/donation-summary';
import KindnessCalendar from '@/components/KindnessCalendar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import {
  donationId as getDonationIdentifier, donationTitle as getDonationTitle, fetchMyDonations,
  formatDate, getCurrentUser, isPending, isSuccessful, normalizeStatus, sumAmount,
} from '@/lib/member';
import Link from 'next/link';
import {Clock3, CheckCircle2, ReceiptText, RefreshCw, AlertCircle, ChevronRight, Download, X, Eye, EyeOff, CalendarDays, SlidersHorizontal} from 'lucide-react';

const SITE_SHORT_NAME = 'BMA';
const DONATION_STATUS_ENDPOINT = '/api/donation/status';
const AUTO_REFRESH_INTERVAL = 15000;

type DonationRecord = {
  id: string | number;
  user_id?: string;
  donor_name?: string;
  program_name?: string;
  programTitle?: string;
  category?: string;
  amount?: number | string;
  status?: string;
  invoice_id?: string;
  order_id?: string;
  orderId?: string;
  transaction_id?: string;
  casaku_transaction_id?: string;
  created_at?: string;
  [key: string]: any;
};

function statusText(status:unknown) {
  if(!String(status??'').trim()) return 'Perlu diperiksa';
  const value = normalizeStatus(status);
  if(isSuccessful(value)) return 'Berhasil';
  if(isPending(value)) return 'Menunggu';
  const labels:Record<string,string> = {failed:'Gagal',expired:'Kedaluwarsa',cancelled:'Dibatalkan',canceled:'Dibatalkan',refunded:'Dikembalikan'};
  return Object.hasOwn(labels,value) ? labels[value] : 'Perlu diperiksa';
}

function orderFor(d:DonationRecord){
  return String(d.invoice_id || d.order_id || d.orderId || '').trim();
}
function waiting(d:DonationRecord){
  return !!String(d.status??'').trim() && isPending(d.status);
}
function canResume(d:DonationRecord){
  return ['pending','unpaid','waiting'].includes(String(d.status||'').trim().toLowerCase()) && !!orderFor(d);
}

function formatRupiah(value: unknown): string {
  const amount = Number(value || 0);
  return (Number.isFinite(amount) ? amount : 0).toLocaleString('id-ID');
}

// ============================================================================
// HALAMAN DONASI SAYA
// ============================================================================

export default function DonasiSayaPage() {
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [period,setPeriod] = useState('');
  const [hidden,setHidden] = useState(true);
  const [filters,setFilters] = useState(false);
  const [calendar,setCalendar] = useState(false);
  const [limit,setLimit] = useState(20);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Klien yang sama dengan halaman lain (sesi berbasis cookie).
  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshMessage, setRefreshMessage] = useState('');

  const [activeTab, setActiveTab] = useState<'semua' | 'pending' | 'sukses'>('semua');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlama' | 'terbesar' | 'terkecil'>('terbaru');
  const [selectedDonation, setSelectedDonation] = useState<DonationRecord | null>(null);
  useEffect(()=>setLimit(20),[period,activeTab,searchQuery,sortBy,selectedCategory]);
  const busy = useRef(false);
  const latest = useRef<DonationRecord[]>([]);
  latest.current = donations;

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const user = await getCurrentUser(supabase);
        if (!user) {
          if (active) setLoading(false);
          return;
        }

        const rows = await fetchMyDonations(supabase,user);
        if (!active) return;

        setCurrentUser(user);
        setDonations(rows);

      } catch (error) {
        console.error('DonasiSayaPage load error:', error);
        if (active) setAuthError('Terjadi gangguan saat memuat riwayat. Silakan coba lagi.');
      }
      if (active) setLoading(false);
    })();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        active=false; setCurrentUser(null); setDonations([]); setSelectedDonation(null); setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  // Rekonsiliasi status transaksi pending (maksimal 10 terbaru per putaran).
  const refreshPendingDonations = useCallback(
    async (silent = false) => {
      if (!currentUser || busy.current) return;
      busy.current = true;
      if (!silent) {
        setRefreshing(true);
        setRefreshMessage('');
      }

      try {
        const ids = latest.current
          .filter((d) => waiting(d))
          .map(getDonationIdentifier)
          .filter(Boolean)
          .slice(0, 10);

        const results = await Promise.allSettled(
          ids.map(async (orderId) => {
            const response = await fetch(`${DONATION_STATUS_ENDPOINT}?orderId=${encodeURIComponent(orderId)}`, {
              cache: 'no-store',
            });
            if (!response.ok) throw new Error(String(response.status));
          })
        );

        setDonations(await fetchMyDonations(supabase, currentUser));

        if (!silent) {
          setRefreshMessage(
            results.some((r) => r.status === 'rejected')
              ? 'Sebagian status belum bisa diperiksa. Coba lagi nanti.'
              : 'Riwayat donasi sudah diperbarui.'
          );
        }
      } catch (error) {
        console.error('Gagal memperbarui status:', error);
        if (!silent) setRefreshMessage('Gagal memperbarui status.');
      } finally {
        busy.current = false;
        if (!silent) setRefreshing(false);
      }
    },
    [supabase, currentUser]
  );

  const hasPendingTransactions = useMemo(
    () => donations.some((d) => waiting(d) && Boolean(getDonationIdentifier(d))),
    [donations]
  );

  useEffect(() => {
    if (!currentUser || !hasPendingTransactions) return;
    const intervalId = window.setInterval(() => {
      if (!document.hidden) void refreshPendingDonations(true);
    }, AUTO_REFRESH_INTERVAL);
    return () => window.clearInterval(intervalId);
  }, [currentUser, hasPendingTransactions, refreshPendingDonations]);

  const categories = useMemo(
    () => Array.from(new Set(donations.map((d) => String(d.category || '').trim()).filter(Boolean))),
    [donations]
  );

  // Modal selalu menampilkan data terbaru.
  const openDonation = selectedDonation
    ? donations.find((d) => d.id === selectedDonation.id) ?? null
    : null;

  const successfulDonations = useMemo(() => {
    return donations.filter((d) => isSuccessful(d.status));
  }, [donations]);

  const totalAmount = useMemo(() => sumAmount(successfulDonations), [successfulDonations]);

  const successfulDonationsCount = successfulDonations.length;
  const uniqueProgramsCount = new Set(successfulDonations.map(getDonationTitle)).size;

  const months = Array.from(new Set(donations.map(d=>monthKey(d.created_at)).filter(Boolean))).sort().reverse();
  const pendingCount = donations.filter(d=>waiting(d)).length;

  const filteredDonations = useMemo(() => {
    return donations
      .filter((donation) => {
        if (period && monthKey(donation.created_at)!==period) return false;
        const status = normalizeStatus(donation.status);
        const title = getDonationTitle(donation).toLowerCase();
        const category = String(donation.category || '').trim().toLowerCase();

        if (activeTab === 'pending' && !waiting(donation)) return false;
        if (activeTab === 'sukses' && !isSuccessful(status)) return false;
        if (selectedCategory !== 'Semua' && category !== selectedCategory.toLowerCase()) return false;
        if (searchQuery.trim() && !(title+' '+getDonationIdentifier(donation).toLowerCase()).includes(searchQuery.trim().toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        if (sortBy === 'terbaru') return dateB - dateA;
        if (sortBy === 'terlama') return dateA - dateB;
        if (sortBy === 'terbesar') return Number(b.amount || 0) - Number(a.amount || 0);
        if (sortBy === 'terkecil') return Number(a.amount || 0) - Number(b.amount || 0);
        return 0;
      });
  }, [donations, activeTab, selectedCategory, searchQuery, sortBy, period]);

  const reset = () => {
    setPeriod(''); setSearchQuery(''); setSelectedCategory('Semua'); setActiveTab('semua'); setSortBy('terbaru');
  };
  function download() {
    const csv = donationCsv(filteredDonations.map(d=>[
      formatDate(d.created_at,'short'),getDonationTitle(d),String(d.category || ''),statusText(d.status),Number(d.amount)||0
    ]));
    const href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=href; a.download='donasi-bma-'+(period||'riwayat')+'.csv';
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),10000);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f8f6] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-[#073f2e] flex items-center justify-center shadow-lg">
            <RefreshCw className="w-4 h-4 text-white animate-spin" />
          </div>
          <p className="text-sm font-medium text-slate-600">Memuat riwayat donasi {SITE_SHORT_NAME}</p>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <main className="bma-service-screen min-h-screen bg-[#f8f8f6] flex items-center justify-center px-4">
        <div className="w-full bma-shell-width bg-white border border-slate-200 p-6 text-center shadow-sm">
          <AlertCircle className="w-8 h-8 text-[#a37c32] mx-auto" />
          <h1 className="mt-3 text-[15px] font-bold text-slate-800">Riwayat donasi belum dapat dimuat</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{authError}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 inline-flex items-center justify-center gap-2 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white">
            <RefreshCw className="w-3.5 h-3.5" /> Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  if (!currentUser) return <MemberWelcome/>;
  const money = (v:unknown)=>hidden ? 'Rp ••••••' : 'Rp '+formatRupiah(v);
  const order = openDonation && orderFor(openDonation);
  const hasFilters = Boolean(period || selectedCategory!=='Semua' || sortBy!=='terbaru');

  return <main className="mx-auto max-w-[480px] space-y-2 bg-[#f3f6f4] pb-6 text-[#173e32]">
    <section className="bg-white p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Donasi Saya</h1>
        <button type="button" className="inline-flex items-center gap-2 py-2 text-[14px] font-semibold text-[#087b65]"
          onClick={()=>refreshPendingDonations()} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing?'animate-spin':''}/>{refreshing?'Memeriksa':'Perbarui'}
        </button>
      </div>
      <div className="rounded-2xl bg-gradient-to-br from-[#074533] to-[#087763] p-4 text-white">
        <div className="flex items-center justify-between">
          <span className="text-[14px]">Total donasi berhasil</span>
          <button aria-label={hidden?'Tampilkan nominal':'Sembunyikan nominal'} className="p-2"
            onClick={()=>{setHidden(!hidden);setCalendar(false);}}>
            {hidden?<Eye size={20}/>:<EyeOff size={20}/>}
          </button>
        </div>
        <strong className="block break-words text-2xl tabular-nums">{money(totalAmount)}</strong>
        <p className="mt-2 text-[14px] text-emerald-50">{successfulDonationsCount} donasi · {uniqueProgramsCount} program</p>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-[14px] font-semibold">
          <button className="flex items-center gap-2 py-1" aria-expanded={calendar} aria-label={calendar?'Tutup kalender':'Buka kalender dan tampilkan nominal'}
            onClick={()=>{setHidden(false);setCalendar(!calendar);}}><CalendarDays size={17}/>Kalender</button>
          <Link href="/kuitansi" prefetch={false} className="flex items-center gap-1">Kuitansi <ChevronRight size={16}/></Link>
        </div>
      </div>
      {pendingCount>0 && activeTab!=='pending' && <button type="button" onClick={()=>{
        reset(); setActiveTab('pending');
        document.getElementById('riwayat')?.scrollIntoView({block:'start'});
      }} className="mt-3 flex w-full items-center gap-3 rounded-xl bg-amber-50 p-3 text-left text-amber-950">
        <Clock3 size={21} className="shrink-0"/>
        <span className="flex-1 text-sm"><strong className="block">{pendingCount} transaksi menunggu</strong>Periksa status pembayaran</span><ChevronRight size={18}/>
      </button>}
      {calendar && <KindnessCalendar donations={successfulDonations}/>}
      {refreshMessage && <p role="status" className="mt-3 text-[14px]">{refreshMessage}</p>}
    </section>

    <section className="bg-white p-4">
      <h2 id="riwayat" className="scroll-mt-20 font-bold">Riwayat donasi</h2>
      <div className="my-3 flex border-b border-slate-100">
        {([['semua','Semua'],['pending','Menunggu ('+pendingCount+')'],['sukses','Berhasil']] as const).map(([id,label])=>
          <button key={id} aria-pressed={activeTab===id} onClick={()=>setActiveTab(id)}
            className="min-h-12 flex-auto border-b-[3px] border-transparent px-1 text-sm font-semibold text-slate-600 aria-pressed:border-emerald-700 aria-pressed:text-emerald-800">{label}</button>)}
      </div>
      <div className="flex gap-2">
        <input type="search" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)}
          aria-label="Cari program atau nomor transaksi" placeholder="Program atau transaksi"
          className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2"/>
        <button className="flex items-center gap-1 rounded-xl border border-stone-200 px-3 text-[14px] font-medium"
          aria-expanded={filters} onClick={()=>setFilters(!filters)}><SlidersHorizontal size={16}/>Filter{hasFilters?' •':''}</button>
      </div>
      {filters && <div className="mt-3 grid grid-cols-2 gap-2">
        <select aria-label="Bulan donasi" value={period} onChange={e=>setPeriod(e.target.value)} className="col-span-2 min-w-0 rounded-lg border border-stone-200 p-2">
          <option value="">Semua bulan</option>
          {months.map(m=><option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <select aria-label="Kategori" value={selectedCategory} onChange={e=>setSelectedCategory(e.target.value)} className="min-w-0 rounded-lg border border-stone-200 p-2">
          <option value="Semua">Semua kategori</option>
          {categories.map(c=><option key={c}>{c}</option>)}
        </select>
        <select aria-label="Urutkan" value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)} className="min-w-0 rounded-lg border border-stone-200 p-2">
          <option value="terbaru">Terbaru</option><option value="terlama">Terlama</option>
          <option value="terbesar">Terbesar</option><option value="terkecil">Terkecil</option>
        </select>
        <button onClick={reset} className="py-2 text-left text-[14px] font-semibold text-[#087b65]">Atur ulang</button>
        <button disabled={!filteredDonations.length} onClick={download} className="flex items-center justify-end gap-1 text-[14px] font-semibold text-[#087b65] disabled:opacity-40"><Download size={16}/>Unduh CSV</button>
        <p className="col-span-2 text-[13px] text-slate-600">CSV berisi nominal lengkap sesuai filter, tanpa nama, kontak, atau nomor transaksi.</p>
      </div>}
      <p role="status" className="mt-4 text-[13px] text-slate-600">{filteredDonations.length} transaksi{period?' · '+monthLabel(period):''}</p>
      {!filteredDonations.length ? <div className="py-8 text-center">
        <p className="mb-3">{donations.length?'Tidak ada transaksi yang cocok.':'Belum ada riwayat donasi.'}</p>
        {donations.length ? <button className="font-semibold underline" onClick={reset}>Hapus filter</button> :
          <Link href="/program" className="font-semibold underline">Jelajahi program</Link>}
      </div> : filteredDonations.slice(0,limit).map(d=>{
        const paid=isSuccessful(d.status), pending=waiting(d);
        const Icon=paid?CheckCircle2:pending?Clock3:AlertCircle;
        const orderId=orderFor(d);
        return <article key={d.id} className="mt-3 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <button type="button" className="block w-full p-4 text-left" onClick={()=>setSelectedDonation(d)}>
            <span className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="text-slate-600">{formatDate(d.created_at,'short')}</span>
              <span className={'inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold '+(paid?'bg-emerald-50 text-emerald-800':pending?'bg-amber-50 text-amber-900':'bg-slate-100 text-slate-700')}>
                <Icon size={14}/>{statusText(d.status)}
              </span>
            </span>
            <span className="mt-3 block break-words text-[15px] font-semibold leading-snug text-slate-900">{getDonationTitle(d)}</span>
            <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <strong className="break-words text-base tabular-nums">{money(d.amount)}</strong>
              <span className="flex items-center gap-1 text-sm font-semibold text-emerald-800">Detail<ChevronRight size={15}/></span>
            </span>
          </button>
          {canResume(d) && <Link href={'/payment?order_id='+encodeURIComponent(orderId)} prefetch={false}
            className="mx-4 mb-4 block rounded-xl bg-emerald-700 px-2 py-3 text-center text-sm font-semibold text-white">Lanjutkan pembayaran</Link>}
          {paid && orderId && <Link prefetch={false} href={'/kuitansi#transaksi='+encodeURIComponent(orderId)}
            className="mx-4 flex min-h-12 items-center justify-center gap-2 border-t border-slate-100 text-sm font-semibold text-emerald-800"><ReceiptText size={16}/>Lihat kuitansi</Link>}
        </article>;
      })}
      {filteredDonations.length>limit && <button className="w-full py-4 font-semibold" onClick={()=>setLimit(n=>n+20)}>Lihat lebih banyak</button>}
    </section>
    {openDonation && <Transaction onClose={()=>setSelectedDonation(null)}>
      <h2 className="break-words text-lg font-bold">{getDonationTitle(openDonation)}</h2>
      <p>{formatDate(openDonation.created_at)} · {statusText(openDonation.status)}</p>
      <p className="break-all text-[14px] text-slate-600">Nomor transaksi · {getDonationIdentifier(openDonation)||'—'}</p>
      {getDonationIdentifier(openDonation) && <CopyPayment label="Salin nomor transaksi" value={getDonationIdentifier(openDonation)}/>}
      <p className="text-xl font-bold">{money(openDonation.amount)}</p>
      <button onClick={()=>{setHidden(!hidden);setCalendar(false);}} className="text-[14px] font-semibold underline">{hidden?'Tampilkan nominal':'Sembunyikan nominal'}</button>
      {canResume(openDonation) && order &&
        <Link href={'/payment?order_id='+encodeURIComponent(order)} prefetch={false} className="block rounded-xl bg-[#087b65] p-3 text-center font-bold text-white">Lanjutkan pembayaran</Link>}
      {isSuccessful(openDonation.status) && <Link href={order?'/kuitansi#transaksi='+encodeURIComponent(order):'/kuitansi'} prefetch={false} className="block rounded-xl bg-[#087b65] p-3 text-center font-bold text-white">{order?'Lihat kuitansi':'Buka daftar kuitansi'}</Link>}
      {order && <a className="block py-2 text-center font-semibold text-emerald-800" href={'/thank-you?order_id='+encodeURIComponent(order)}>Lihat status donasi</a>}
    </Transaction>}
  </main>;
}

function Transaction({children,onClose}:{children:React.ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    node.showModal();
    return ()=>{node.close();document.body.style.overflow=previous;};
  },[]);
  return <dialog ref={ref} onCancel={onClose} aria-label="Detail transaksi" className="fixed inset-0 m-auto max-h-[85dvh] w-[92%] max-w-[440px] space-y-3 rounded-2xl bg-white p-5 text-[#173e32] backdrop:bg-black/40">
    <div className="flex items-center justify-between text-[14px]">Detail transaksi<button aria-label="Tutup" className="p-2" onClick={onClose}><X size={19}/></button></div>
    {children}
  </dialog>;
}
