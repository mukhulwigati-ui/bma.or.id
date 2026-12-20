'use client';

import PrayerWall from './PrayerWall';
import { cleanPrayer, prayerError, prayerLimit } from '@/lib/donor-prayer';
import FavoriteButton from '@/components/FavoriteButton';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PortableText } from '@portabletext/react';
import {
  ArrowLeft,
  Share2,
  Copy,
  Check,
  MessageCircle,
  Eye, ChevronRight, Landmark, QrCode, X, Users, CalendarDays,
} from 'lucide-react';

import { supabase } from '@/lib/supabase/client';
import { useContentView, formatViews } from '@/lib/useContentView';

// ===================================================================
// KONFIGURASI
// ===================================================================

const CANONICAL_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.bma.or.id'
).replace(/\/+$/, '');

const PRESET_AMOUNTS = [
  10000,
  15000,
  25000,
  50000,
  100000,
  250000,
];

type PaymentMethod = 'qris' | 'ewallet';
type BankProvider = 'bri' | 'bsi';
type DetailTab = 'doa' | 'cerita' | 'donatur' | 'fundraiser' | 'laporan';

type FundraiserItem = {
  id: string;
  name: string;
  phoneMasked: string;
  totalAmount: number;
  donorsCount: number;
};

// ===================================================================
// HELPER
// ===================================================================

function formatRupiah(value: number) {
  return Number(value || 0).toLocaleString('id-ID');
}

function parseAmount(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }

  const parsed = Number(
    String(value ?? '').replace(/[^0-9-]/g, '')
  );

  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Sanity slug dapat berbentuk:
 * - "program-donasi"
 * - { current: "program-donasi" }
 */
function getSlugValue(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (
    value &&
    typeof value === 'object' &&
    'current' in value
  ) {
    const current = (value as { current?: unknown }).current;

    return typeof current === 'string'
      ? current.trim()
      : '';
  }

  return '';
}

/**
 * Pertahankan tanda hubung dan underscore.
 * Jangan menghapus seluruh tanda baca karena dapat
 * menyebabkan slug yang berbeda menjadi sama.
 */
function normalizeSlug(value: unknown): string {
  return getSlugValue(value)
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9_-]/g, '');
}

function cleanPhoneNumber(value: unknown): string {
  return String(value || '').replace(/[^0-9]/g, '');
}

function validPhone(value: unknown) {
  const length = cleanPhoneNumber(value).length;
  return length >= 9 && length <= 15;
}

function getErrorMessage(error: unknown, fallback: string) {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }

  return fallback;
}

/**
 * Merapikan daftar fundraiser dari API.
 * Nomor yang diterima sudah disamarkan oleh server.
 */
function normalizeFundraisers(value: unknown): FundraiserItem[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item: any, index: number): FundraiserItem => ({
      id: String(item?.id || item?._id || `fundraiser-${index}`),
      name:
        String(item?.name || '').trim() || 'Fundraiser',
      phoneMasked: String(item?.phoneMasked || '').trim(),
      totalAmount: Math.max(0, parseAmount(item?.totalAmount, 0)),
      donorsCount: Math.max(0, parseAmount(item?.donorsCount, 0)),
    }))
    .sort(
      (a: FundraiserItem, b: FundraiserItem) =>
        b.totalAmount - a.totalAmount
    );
}

/**
 * Memastikan tautan pembayaran hanya menuju halaman
 * pembayaran milik BMA.
 */
function validatePaymentUrl(value: string): string {
  const paymentUrl = new URL(
    value,
    window.location.origin
  );

  const canonicalOrigin = new URL(CANONICAL_SITE_URL).origin;

  const allowedOrigins = new Set([
    window.location.origin,
    canonicalOrigin,
    'https://bma.or.id',
    'https://www.bma.or.id',
  ]);

  const isLocalDevelopment =
    ['localhost', '127.0.0.1'].includes(paymentUrl.hostname) &&
    paymentUrl.origin === window.location.origin;

  if (!allowedOrigins.has(paymentUrl.origin) && !isLocalDevelopment) {
    throw new Error(
      'Tautan pembayaran bukan berasal dari situs BMA.'
    );
  }

  if (
    paymentUrl.protocol !== 'https:' &&
    !isLocalDevelopment
  ) {
    throw new Error(
      'Tautan pembayaran harus menggunakan koneksi HTTPS.'
    );
  }

  if (paymentUrl.pathname !== '/payment') {
    throw new Error(
      'Tautan pembayaran tidak menuju halaman pembayaran BMA.'
    );
  }

  return paymentUrl.toString();
}

// ===================================================================
// 1. HEADER DETAIL
// ===================================================================

function DetailHeader({
  title = 'Program Donasi',
  onOpenShare,
}: {
  title?: string;
  onOpenShare: () => void;
}) {
  const router = useRouter();

  const handleBack = () => {
    try {
      if (document.referrer) {
        const referrerUrl = new URL(document.referrer);

        if (referrerUrl.origin === window.location.origin) {
          router.back();
          return;
        }
      }

      router.push('/');
    } catch (error) {
      console.error('Gagal kembali:', error);
      window.location.href = '/';
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-stone-100 bg-white text-[#164638]">
      <div className="mx-auto flex h-14 w-full bma-shell-width items-center justify-between px-4">
        <button
          type="button"
          onClick={handleBack}
          className="relative z-[60] flex cursor-pointer items-center justify-center rounded-full p-3 hover:bg-emerald-50"
          aria-label="Kembali"
          title="Kembali"
        >
          <ArrowLeft className="pointer-events-none h-5 w-5" />
        </button>

        <span className="min-w-0 flex-1 text-center truncate text-sm font-bold tracking-tight sm:max-w-[280px] sm:text-base">
          {title}
        </span>

        <button
          type="button"
          onClick={onOpenShare}
          className="relative z-[60] flex cursor-pointer items-center justify-center rounded-full p-3 hover:bg-emerald-50"
          aria-label="Bagikan"
          title="Bagikan"
        >
          <Share2 className="pointer-events-none h-5 w-5" />
        </button>
      </div>
    </header>
  );
}

// ===================================================================
// 2. KALKULATOR ZAKAT
// ===================================================================

function EmbeddedZakatCalculator({
  onApplyAmount,
}: {
  onApplyAmount: (value: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<
    'penghasilan' | 'maal' | 'emas'
  >('penghasilan');

  const [input1, setInput1] = useState('');
  const [input2, setInput2] = useState('');

  const HARGA_EMAS = 1400000;
  const NISHAB_TAHUNAN = 85 * HARGA_EMAS;
  const NISHAB_BULANAN = Math.round(NISHAB_TAHUNAN / 12);

  const formatInput = (value: string) => {
    const raw = value.replace(/[^0-9]/g, '');

    return raw ? Number(raw).toLocaleString('id-ID') : '';
  };

  const getNumber = (value: string) =>
    Number(value.replace(/\./g, '')) || 0;

  let totalZakat = 0;
  let isWajib = false;

  if (activeTab === 'penghasilan') {
    const total = getNumber(input1) + getNumber(input2);

    isWajib = total >= NISHAB_BULANAN;
    totalZakat = isWajib ? Math.round(total * 0.025) : 0;
  } else if (activeTab === 'maal') {
    const total = getNumber(input1) + getNumber(input2);

    isWajib = total >= NISHAB_TAHUNAN;
    totalZakat = isWajib ? Math.round(total * 0.025) : 0;
  } else {
    const berat = Number(input1) || 0;

    isWajib = berat >= 85;

    totalZakat = isWajib
      ? Math.round(berat * HARGA_EMAS * 0.025)
      : 0;
  }

  const changeTab = (
    tab: 'penghasilan' | 'maal' | 'emas'
  ) => {
    setActiveTab(tab);
    setInput1('');
    setInput2('');
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex border-b border-gray-200 bg-gray-50 text-xs font-bold">
        {(['penghasilan', 'maal', 'emas'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => changeTab(tab)}
            className={`flex-1 border-b-2 py-3 text-center uppercase transition ${
              activeTab === tab
                ? 'border-emerald-900 bg-white text-emerald-900'
                : 'border-transparent text-slate-500'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="space-y-4 p-4 text-left">
        {activeTab !== 'emas' ? (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 sm:text-sm">
                Pendapatan Utama / Tabungan Per Bulan (Rp)
              </label>

              <input
                type="text"
                inputMode="numeric"
                className="w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-emerald-900 sm:text-base"
                placeholder="0"
                value={input1}
                onChange={(e) =>
                  setInput1(formatInput(e.target.value))
                }
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 sm:text-sm">
                Tunjangan / Bonus / THR (Rp)
              </label>

              <input
                type="text"
                inputMode="numeric"
                className="w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-emerald-900 sm:text-base"
                placeholder="0"
                value={input2}
                onChange={(e) =>
                  setInput2(formatInput(e.target.value))
                }
              />
            </div>
          </>
        ) : (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 sm:text-sm">
              Total Berat Emas (Gram)
            </label>

            <input
              type="number"
              min="0"
              className="w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-emerald-900 sm:text-base"
              placeholder="Contoh: 90"
              value={input1}
              onChange={(e) => setInput1(e.target.value)}
            />
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4 text-center">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 sm:text-sm">
            Estimasi Wajib Zakat Anda
          </span>

          <span className="block text-xl font-extrabold text-emerald-900 sm:text-2xl">
            Rp {formatRupiah(totalZakat)}
          </span>

          <button
            type="button"
            disabled={totalZakat <= 0}
            onClick={() =>
              onApplyAmount(formatRupiah(totalZakat))
            }
            className="w-full cursor-pointer rounded-lg bg-emerald-900 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-emerald-950 disabled:cursor-not-allowed disabled:bg-gray-300 sm:text-sm"
          >
            Masukkan ke Form Nominal
          </button>
        </div>

        <p className="text-center text-[11px] text-slate-400 sm:text-xs">
          Nilai di atas merupakan estimasi. Perhitungan zakat perlu
          memperhatikan ketentuan nishab dan haul sesuai jenis hartanya.
        </p>
      </div>
    </div>
  );
}

// ===================================================================
// 3. FORM DONASI
// ===================================================================

interface DonationFormFieldsProps {
  title: string;
  onClose: () => void;
  profile: any;
  setProfile: React.Dispatch<React.SetStateAction<any>>;
  amount: string;
  setAmount: (value: string) => void;

  paymentMethod: PaymentMethod;
  setPaymentMethod: (value: PaymentMethod) => void;

  bankProvider: BankProvider;
  setBankProvider: (value: BankProvider) => void;

  handleDonate: (prayer:string) => void;
  handleInlineSavePhone: () => void;

  submitting: boolean;
  isLoggedIn: boolean;

  inlinePhone: string;
  setInlinePhone: (value: string) => void;

  savingPhone: boolean;
}

function DonationFormFields({
  title, onClose,
  profile,
  setProfile,
  amount,
  setAmount,
  paymentMethod,
  setPaymentMethod,
  bankProvider,
  setBankProvider,
  handleDonate,
  handleInlineSavePhone,
  submitting,
  isLoggedIn,
  inlinePhone,
  setInlinePhone,
  savingPhone,
}: DonationFormFieldsProps) {
  const cleanAmountNum =
    Number(String(amount || '').replace(/[^0-9]/g, '')) || 0;

  const [prayer,setPrayer]=useState('');
  const [publish,setPublish]=useState(false);
  const text=cleanPrayer(prayer);
  const warning=text ? prayerError(text) : '';
  const [step,setStep] = useState<1|2|3>(1);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const busy = submitting || savingPhone;
  const valid = Number.isSafeInteger(cleanAmountNum) && cleanAmountNum >= 1000 && cleanAmountNum <= 1_000_000_000;
  const hasPhone = validPhone(profile?.phone);
  const phoneReady = hasPhone || (isLoggedIn && validPhone(inlinePhone));
  const methods = [
    {id:'qris', label:'QRIS', note:'Pindai dengan aplikasi bank atau dompet digital'},
    {id:'bri', label:'Bank BRI', note:'Transfer bank'},
    {id:'bsi', label:'Bank BSI', note:'Transfer bank'},
  ] as const;
  const selected = paymentMethod === 'qris' ? 'qris' : bankProvider;
  const back = () => {
    if (busy) return;
    if (step === 1) onClose();
    else setStep(step === 3 ? 2 : 1);
  };

  useEffect(() => {
    const node = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0,0);
    heading.current?.focus({preventScroll:true});
  }, [step]);

  return (
    <dialog ref={dialog} aria-labelledby="donation-heading"
      onCancel={e => { e.preventDefault(); back(); }}
      className="fixed inset-0 m-auto h-dvh max-h-dvh w-full max-w-[480px] bg-white text-[#183e32] backdrop:bg-black/40">
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between px-2 py-1.5">
          <button type="button" aria-label="Kembali" disabled={busy} onClick={back} className="grid size-11 place-items-center"><ArrowLeft size={21}/></button>
          <span className="text-[14px] font-semibold">Langkah {step} dari 3</span>
          <button type="button" aria-label="Tutup formulir" disabled={busy} onClick={onClose} className="grid size-11 place-items-center"><X size={20}/></button>
        </div>
        <div className="h-1 shrink-0 bg-[#edf4ef]"><div className="h-full bg-[#078063]" style={{width:step*100/3+'%'}}/></div>
        <div ref={body} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5">
          <div>
            <p className="mb-1 break-words text-[14px] text-slate-600">{title}</p>
            <h2 ref={heading} tabIndex={-1} id="donation-heading" className="text-xl font-bold outline-none">
              {step === 1 ? 'Pilih nominal donasi' : step === 2 ? 'Pilih metode pembayaran' : 'Periksa donasi'}
            </h2>
          </div>
          {step === 1 ? <>
            <div className="grid grid-cols-2 gap-3">
              {PRESET_AMOUNTS.map(value => (
                <button key={value} type="button" aria-pressed={cleanAmountNum === value}
                  className="flex min-h-14 items-center justify-between rounded-xl border border-[#d5e4dc] px-3 text-[15px] font-semibold hover:bg-emerald-50 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-50"
                  onClick={() => {setAmount(formatRupiah(value));setStep(2);}}>
                  Rp {formatRupiah(value)}<ChevronRight size={16} aria-hidden="true"/>
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="amount" className="mb-2 block font-semibold">Atau masukkan nominal lain</label>
              <div className="flex items-center gap-3 rounded-xl border border-[#b8cfc4] px-4 focus-within:border-emerald-700">
                <span className="font-bold text-[#087b65]">Rp</span>
                <input id="amount" inputMode="numeric" enterKeyHint="next" placeholder="0" value={amount}
                  aria-invalid={!valid} aria-describedby="amount-note"
                  className="min-w-0 flex-1 py-4 font-bold text-slate-900 outline-none"
                  onKeyDown={e=>{if (e.key==='Enter' && valid) {e.preventDefault();setStep(2);}}}
                  onChange={e => {
                    const raw = e.target.value.replace(/[^0-9]/g,'');
                    setAmount(raw ? raw.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g,'.') : '');
                  }}/>
              </div>
              <p id="amount-note" className={'mt-2 text-[13px] '+(valid?'text-slate-600':'text-red-700')}>Minimal Rp 1.000 dan maksimal Rp 1.000.000.000.</p>
            </div>
          </> : <>
            <div className="divide-y divide-[#dbe9e1] rounded-xl bg-[#eff7f2] px-4">
              <div className="flex items-center justify-between gap-2 py-3">
                <div><p className="text-[13px] text-slate-600">Nominal donasi</p><strong className="break-words text-lg">Rp {formatRupiah(cleanAmountNum)}</strong></div>
                <button aria-label="Ubah nominal" disabled={busy} onClick={()=>setStep(1)} className="py-2 text-[14px] font-semibold text-[#087b65]">Ubah</button>
              </div>
              {step === 3 && <div className="flex items-center justify-between gap-2 py-3">
                <div><p className="text-[13px] text-slate-600">Metode pembayaran</p><strong>{selected==='qris'?'QRIS':'Transfer '+selected.toUpperCase()}</strong></div>
                <button aria-label="Ubah metode" disabled={busy} onClick={()=>setStep(2)} className="py-2 text-[14px] font-semibold text-[#087b65]">Ubah</button>
              </div>}
            </div>
            {step === 2 ? <div>
              {methods.map(({id,label,note})=>{
                const Icon = id==='qris' ? QrCode : Landmark;
                return <button key={id} type="button" aria-label={label}
                  className="flex w-full items-center gap-3 border-b border-stone-100 py-4 text-left hover:bg-emerald-50"
                  onClick={()=>{
                    if (id==='qris') setPaymentMethod('qris');
                    else {setBankProvider(id);setPaymentMethod('ewallet');}
                    setStep(3);
                  }}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eff7f2] text-[#087b65]"><Icon size={22}/></span>
                  <span className="min-w-0 flex-1"><strong className="block">{label}</strong><span className="block text-[13px] text-slate-600">{note}</span></span>
                  <ChevronRight size={18}/>
                </button>;
              })}
            </div> : <>
              <h3 className="font-semibold">Data donatur</h3>
      {/* PROFIL DONATUR */}
      {isLoggedIn ? (
        hasPhone ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50 p-3.5">
            <div className="space-y-0.5 overflow-hidden">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                LOGIN ✓ • {profile?.name || 'Donatur'}
              </span>

              <p className="truncate text-xs font-extrabold text-slate-900">
                WhatsApp: {profile?.phone}
              </p>
            </div>

            <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
              Siap Donasi
            </span>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div>
              <span className="mb-0.5 block text-xs font-bold text-amber-900">
                Halo, {profile?.name || 'Dermawan'}!
              </span>

              <p className="text-[11px] text-amber-700">
                Lengkapi nomor WhatsApp untuk pengiriman kuitansi dan
                laporan donasi.
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="tel" aria-label="Nomor WhatsApp" autoComplete="tel"
                inputMode="tel"
                disabled={savingPhone || submitting}
                placeholder="Contoh: 081234567890"
                className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-emerald-900"
                value={inlinePhone}
                onChange={(e) => setInlinePhone(e.target.value)}
              />

              <button
                type="button"
                onClick={handleInlineSavePhone}
                disabled={savingPhone || submitting}
                className="shrink-0 cursor-pointer rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                {savingPhone ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Donatur
            </label>

            <input
              type="text"
              disabled={submitting}
              aria-label="Nama donatur" autoComplete="name" placeholder="Kosongkan untuk Hamba Allah"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-slate-800"
              value={profile?.name || ''}
              onChange={(e) =>
                setProfile((prev: any) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nomor WhatsApp *
            </label>

            <input
              type="tel" aria-label="Nomor WhatsApp" autoComplete="tel"
              inputMode="tel"
              disabled={submitting}
              placeholder="Contoh: 081234567890"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-slate-800"
              value={profile?.phone || ''}
              onChange={(e) =>
                setProfile((prev: any) => ({
                  ...prev,
                  phone: e.target.value,
                }))
              }
            />
          </div>
        </div>
      )}

              <div className="space-y-2 rounded-2xl bg-[#eff8f4] p-4">
                <label htmlFor="donor-prayer" className="font-semibold">Doa Anda <span className="font-normal">(opsional)</span></label>
                <textarea id="donor-prayer" rows={3} maxLength={prayerLimit} disabled={busy}
                  value={prayer} onChange={e=>{setPrayer(e.target.value);if(!e.target.value.trim())setPublish(false)}}
                  placeholder="Semoga Allah memudahkan urusan kita semua."
                  className="block w-full rounded-xl border border-[#cdded6] bg-white p-3 text-base"/>
                <p className="text-[14px] leading-relaxed text-slate-600">Hindari data pribadi. {prayer.length}/{prayerLimit}</p>
                {warning && <p role="alert" className="text-[14px] text-red-800">{warning}</p>}
                {text && <label className="flex items-start gap-2 text-[14px] leading-relaxed">
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[#087b65]" disabled={busy}
                    checked={publish} onChange={e=>setPublish(e.target.checked)}/>
                  Saya setuju doa ini ditampilkan sebagai Hamba Allah di halaman program setelah pembayaran berhasil.
                </label>}
                {text && !publish && <p className="text-[14px]">Tanpa centang, doa tidak dikirim atau disimpan.</p>}
              </div>
              {!phoneReady && <p role="status" className="text-[13px] text-slate-600">Masukkan nomor WhatsApp yang terdiri dari 9–15 angka untuk melanjutkan.</p>}
              <p className="text-[14px] leading-relaxed text-slate-600">Tagihan dibuat melalui Casaku. {selected === 'qris' ? 'Pindai kode QR di halaman pembayaran.' : 'Transfer sesuai total dan rekening yang tertera di halaman pembayaran.'}</p>
            </>}
          </>}
        </div>
        {step !== 2 && <div className="shrink-0 border-t border-stone-100 bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button key={step} type="button" disabled={busy || !valid || (step===3 && (!phoneReady || (publish && !!warning)))}
            onClick={step===1 ? ()=>setStep(2) : ()=>handleDonate(publish?text:'')}
            className="min-h-12 w-full rounded-xl bg-[#087b65] px-3 py-3 font-bold text-white disabled:bg-slate-200 disabled:text-slate-600">
            {step===1 ? 'Lanjutkan' : submitting ? 'Memproses…' : 'Buat tagihan'}
          </button>
        </div>}
      </div>
    </dialog>
  );
}

// ===================================================================
// 4. MAIN DETAIL CLIENT COMPONENT
// ===================================================================

interface CampaignDetailClientProps {
  slug: string;
  referral: string | null;
}

export default function CampaignDetailClient({
  slug,
  referral,
}: CampaignDetailClientProps) {
  const [program, setProgram] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [amount, setAmount] = useState('10.000');

  const [profile, setProfile] = useState<any>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [inlinePhone, setInlinePhone] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('qris');

  const [bankProvider, setBankProvider] =
    useState<BankProvider>('bri');

  const [isMobileFormOpen, setIsMobileFormOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const [activeTab, setActiveTab] = useState<DetailTab>('cerita');

  // =================================================================
  // VIEWS
  // =================================================================

  const { views, loadingViews } = useContentView('campaign', slug);
  useEffect(()=>{
    if(!loading && window.location.hash==='#doa'){
      setActiveTab('doa');
      document.getElementById('doa')?.scrollIntoView({block:'start'});
    }
  },[loading,slug]);

  // =================================================================
  // URL SHARE
  // =================================================================

  const canonicalUrl =
    `${CANONICAL_SITE_URL}/campaign/${encodeURIComponent(slug)}`;

  const shareVersion =
    String(program?.shareVersion || '1')
      .replace(/[^0-9A-Za-z]/g, '')
      .slice(0, 40) || '1';

  const canonicalShareUrl =
    `${canonicalUrl}?v=${encodeURIComponent(shareVersion)}`;

  // =================================================================
  // AUTH / PROFILE
  // =================================================================

  useEffect(() => {
    let mounted = true;

    async function loadProfileFromDatabase() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;

        if (!session) {
          setIsLoggedIn(false);
          setProfile(null);
          setInlinePhone('');
          return;
        }

        const user = session.user;
        const meta = user.user_metadata || {};

        setIsLoggedIn(true);

        const { data: prof, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (!mounted) return;

        if (error) {
          console.error('Gagal mengambil profil:', error);
        }

        if (prof) {
          setProfile({
            ...prof,
            name:
              prof.name ||
              prof.full_name ||
              meta.full_name ||
              meta.name ||
              'Dermawan',
            phone: prof.phone || '',
          });
        } else {
          setProfile({
            id: user.id,
            name:
              meta.full_name ||
              meta.name ||
              user.email?.split('@')[0] ||
              'Dermawan',
            email: user.email,
            avatar: meta.avatar_url || meta.picture || '',
            phone: '',
          });
        }
      } catch (error) {
        console.error('Gagal memuat profil:', error);

        if (mounted) {
          setIsLoggedIn(false);
          setProfile(null);
        }
      }
    }

    void loadProfileFromDatabase();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void loadProfileFromDatabase();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // =================================================================
  // SIMPAN NOMOR WHATSAPP
  // =================================================================

  const handleInlineSavePhone = async () => {
    const clean = cleanPhoneNumber(inlinePhone);

    if (clean.length < 9 || clean.length > 15) {
      alert('Masukkan nomor WhatsApp yang valid!');
      return;
    }

    if (!profile?.id) {
      alert('Sesi login tidak ditemukan. Silakan login kembali.');
      return;
    }

    if (savingPhone || submitting) return;

    setSavingPhone(true);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ phone: clean })
        .eq('id', profile.id);

      if (error) {
        throw error;
      }

      setProfile((prev: any) => ({
        ...prev,
        phone: clean,
      }));

      setInlinePhone('');

      alert('Nomor WhatsApp berhasil disimpan!');
    } catch (error: any) {
      console.error('Gagal menyimpan nomor WhatsApp:', error);

      alert(
        getErrorMessage(
          error,
          'Gagal menyimpan nomor WhatsApp.'
        )
      );
    } finally {
      setSavingPhone(false);
    }
  };

  // =================================================================
  // DONASI - CASAKU QRIS / TRANSFER BANK
  // =================================================================

  const handleDonate = async (prayer:string) => {
    if (submitting) return;

    const cleanAmount = Number(
      String(amount || '').replace(/[^0-9]/g, '')
    );

    if (
      !Number.isSafeInteger(cleanAmount) ||
      cleanAmount < 1000 ||
      cleanAmount > 1000000000
    ) {
      alert('Masukkan nominal donasi antara Rp 1.000 sampai Rp 1 miliar!');
      return;
    }

    const activePhone = validPhone(profile?.phone) ? profile.phone : isLoggedIn ? inlinePhone : '';
    const cleanPhone = cleanPhoneNumber(activePhone);

    if (
      !cleanPhone ||
      cleanPhone.length < 9 ||
      cleanPhone.length > 15
    ) {
      alert('Nomor WhatsApp wajib diisi dengan benar!');
      return;
    }

    if (
      paymentMethod === 'ewallet' &&
      !['bri', 'bsi'].includes(bankProvider)
    ) {
      alert('Silakan pilih bank tujuan transfer.');
      return;
    }

    const programSlug =
      getSlugValue(program?.slug) || slug.trim();

    if (!programSlug) {
      alert('Slug program tidak ditemukan. Silakan muat ulang halaman.');
      return;
    }

    setSubmitting(true);

    try {
      const checkoutPayload: Record<string, any> = {
        slug: programSlug,
        donorName:
          String(profile?.name || '').trim() || 'Hamba Allah',
        ...(prayer ? {prayerPublic:true,prayerText:prayer} : {}),
        donorPhone: cleanPhone,
        amount: cleanAmount,
        paymentMethod,
        fundraiserPhone: referral || null,
      };

      if (paymentMethod === 'ewallet') {
        checkoutPayload.bankProvider = bankProvider;
      }

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify(checkoutPayload),
      });

      let json: any;

      try {
        json = await response.json();
      } catch {
        throw new Error(
          'Respons server tidak valid. Silakan coba lagi.'
        );
      }

      if (!response.ok || !json?.success) {
        throw new Error(
          json?.error ||
          json?.message ||
          `Gagal membuat tagihan pembayaran (HTTP ${response.status}).`
        );
      }

      if (!json?.orderId) {
        throw new Error(
          'Nomor transaksi tidak diterima dari server.'
        );
      }

      if (
        typeof json?.paymentUrl !== 'string' ||
        !json.paymentUrl.trim()
      ) {
        throw new Error(
          'Server belum mengirimkan tautan pembayaran. Periksa konfigurasi Casaku pada server.'
        );
      }

      const paymentUrl = validatePaymentUrl(
        json.paymentUrl.trim()
      );

      // Jika berhasil, pengguna langsung diarahkan
      // ke halaman pembayaran. Konfirmasi pembayaran
      // tetap dilakukan oleh webhook / rekonsiliasi server.
      window.location.assign(paymentUrl);
    } catch (error: any) {
      console.error('Checkout Casaku error:', error);

      alert(
        getErrorMessage(
          error,
          'Terjadi kesalahan saat memproses pembayaran. Silakan coba kembali.'
        )
      );

      setSubmitting(false);
    }
  };

  // =================================================================
  // LOAD / REFRESH PROGRAM
  // =================================================================

  useEffect(() => {
    let isMounted = true;

    const loadProgram = async (showLoader = false) => {
      if (showLoader && isMounted) {
        setLoading(true);
      }

      try {
        const response = await fetch(
          `/api/programs?t=${Date.now()}`,
          {
            method: 'GET',
            cache: 'no-store',
            headers: {
              Accept: 'application/json',
            },
          }
        );

        if (!response.ok) {
          throw new Error(
            `API programs HTTP ${response.status}`
          );
        }

        const json = await response.json();

        if (
          !json?.success ||
          !Array.isArray(json?.data)
        ) {
          throw new Error(
            'Format data /api/programs tidak valid.'
          );
        }

        const wantedSlug = normalizeSlug(slug);

        const found = json.data.find((item: any) => {
          const itemSlug = normalizeSlug(item?.slug);

          const itemId = String(
            item?._id || item?.id || ''
          );

          return (
            (wantedSlug && itemSlug === wantedSlug) ||
            itemId === slug
          );
        });

        if (!isMounted) return;

        if (!found) {
          setProgram(null);
          return;
        }

        const collectedAmount = parseAmount(
          found?.collectedAmount ??
          found?.collectedRaw ??
          found?.collected ??
          0
        );

        const targetAmount = Math.max(
          0,
          parseAmount(
            found?.targetAmount ??
            found?.target ??
            0,
            0
          )
        );

        const donors = Array.isArray(found?.donors)
          ? found.donors
          : [];

        const reports = Array.isArray(found?.reports)
          ? found.reports
          : [];

        const fundraisers = normalizeFundraisers(
          found?.fundraisers
        );

        const donorsCount = Math.max(
          donors.length,
          parseAmount(found?.donorsCount, donors.length)
        );

        setProgram({
          ...found,
          slug: getSlugValue(found?.slug) || slug,
          collectedAmount,
          collectedRaw: collectedAmount,
          targetAmount,
          donors,
          donorsCount,
          fundraisers,
          reports,
        });
      } catch (error) {
        console.error(
          'Fetch detail campaign error:',
          error
        );
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    const refresh = () => {
      void loadProgram(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    };

    void loadProgram(true);

    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    const intervalId = window.setInterval(
      refresh,
      15000
    );

    return () => {
      isMounted = false;

      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );

      window.clearInterval(intervalId);
    };
  }, [slug]);

  // =================================================================
  // COPY LINK
  // =================================================================

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        canonicalShareUrl
      );

      setCopied(true);

      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch (error) {
      console.error('Gagal menyalin link:', error);

      alert(
        'Tidak dapat menyalin tautan. Silakan salin secara manual.'
      );
    }
  };

  // =================================================================
  // LOADING
  // =================================================================

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <DetailHeader
          title="Program Donasi"
          onOpenShare={() =>
            setIsShareModalOpen(true)
          }
        />

        <div className="py-20 text-center text-sm font-medium text-slate-500 sm:text-base">
          Memuat detail program...
        </div>
      </div>
    );
  }

  // =================================================================
  // NOT FOUND
  // =================================================================

  if (!program) {
    return (
      <div className="min-h-screen bg-gray-50">
        <DetailHeader
          title="Program Donasi"
          onOpenShare={() =>
            setIsShareModalOpen(true)
          }
        />

        <div className="py-20 text-center text-sm font-medium text-red-500 sm:text-base">
          Program tidak ditemukan.
        </div>
      </div>
    );
  }

  // =================================================================
  // DATA PROGRAM
  // =================================================================

  const rawTarget = Math.max(
    0,
    parseAmount(
      program.targetAmount ??
      program.target ??
      0,
      0
    )
  );

  const currentCollected = Math.max(
    0,
    parseAmount(
      program.collectedAmount ??
      program.collectedRaw ??
      program.collected ??
      0
    )
  );

  const donorList = Array.isArray(program.donors)
    ? program.donors
    : [];

  const donorCount = Math.max(
    donorList.length,
    parseAmount(
      program.donorsCount,
      donorList.length
    )
  );

  const fundraiserList: FundraiserItem[] = Array.isArray(
    program.fundraisers
  )
    ? program.fundraisers
    : [];

  const reportList = Array.isArray(program.reports)
    ? program.reports
    : [];

  const percentage = rawTarget > 0 ? Math.min(
    Math.max(
      (currentCollected / rawTarget) * 100,
      0
    ),
    100
  ) : 0;

  const whatsappText =
    `${program?.title || 'Program Kebaikan'}\n\n${canonicalShareUrl}`;

  const tabItems: ReadonlyArray<readonly [DetailTab, string]> = [
    ['cerita', 'Cerita'],
    ['doa', 'Doa'],
    ['donatur', `Donatur (${donorCount})`],
    ['fundraiser', `Fundraiser (${fundraiserList.length})`],
    ['laporan', `Laporan (${reportList.length})`],
  ];

  // =================================================================
  // RENDER
  // =================================================================

  return (
    <div className="min-h-screen bg-white pb-28">
      <DetailHeader
        title="Program Donasi"
        onOpenShare={() =>
          setIsShareModalOpen(true)
        }
      />

      <div className="mx-auto w-full bma-shell-width min-w-0">
        <div className="space-y-4 bg-white px-4 pb-5">

          {/* GAMBAR */}
          <div className="aspect-[16/9] -mx-4 overflow-hidden bg-gray-100">
            {program.image ? (
              <img
                src={program.image}
                alt={program.title || 'Program Donasi'}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Gambar program belum tersedia
              </div>
            )}
          </div>

          {/* JUDUL */}
          <h1 className="text-xl font-bold leading-snug tracking-tight text-slate-900">
            {program.title}
          </h1>
          <div className="flex flex-wrap items-center justify-between gap-2"><FavoriteButton slug={slug} title={String(program.title || 'Program Donasi')} />

          {/* VIEWS */}
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Eye className="h-3.5 w-3.5" />

            <span>
              {loadingViews
                ? 'Memuat tayangan…'
                : `${formatViews(views)} kali dilihat`}
            </span>
          </div>

          </div>
          <section aria-label="Progres donasi" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <div>
                <p className="text-[13px] text-slate-600">Dana terkumpul</p>
                <strong className="text-2xl tabular-nums text-[#087b65]">Rp {formatRupiah(currentCollected)}</strong>
              </div>
              {rawTarget > 0 && <span className="text-[13px] text-slate-600">dari Rp {formatRupiah(rawTarget)}</span>}
            </div>
            {rawTarget > 0 && <div role="progressbar" aria-label="Pencapaian target" aria-valuenow={Math.round(percentage)}
                className="h-2 overflow-hidden rounded-full bg-[#e3eee7]">
              <div className="h-full rounded-full bg-[#079b78]" style={{width:percentage+'%'}}/>
            </div>}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
              <span className="flex items-center gap-1"><Users size={16}/>{formatRupiah(donorCount)} donatur</span>
              {rawTarget > 0 && <span>{percentage.toLocaleString('id-ID',{maximumFractionDigits:2})}% tercapai</span>}
              {Number(program.daysLeft)>0 && <span className="flex items-center gap-1"><CalendarDays size={15}/>{program.daysLeft} hari lagi</span>}
            </div>
          </section>
          <section className="-mx-4 border-y-[7px] border-[#f2f5f3] px-4 py-4">
            <h2 className="mb-3 font-bold text-[#163e32]">Pengelola program</h2>
            <a href="/tentang-kami" className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e5f5ec] text-[#087b65]"><Landmark size={22}/></span>
              <span className="min-w-0 flex-1"><strong className="block text-[15px] text-slate-900">Baitul Maal Al Muttaqin</strong>
                <span className="text-[13px] text-slate-600">Jepara · Tentang BMA</span></span><ChevronRight size={18}/>
            </a>
          </section>

          {/* TAB NAVIGATION */}
          <div id="doa" className="sticky top-[57px] scroll-mt-[57px] z-20 flex justify-between gap-1 overflow-x-auto border-b border-gray-200 bg-white text-slate-600">
            {tabItems.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={activeTab===key}
                onClick={event => {
                  setActiveTab(key);
                  const bar=event.currentTarget.parentElement;
                  if (bar && bar.getBoundingClientRect().top < 60) bar.scrollIntoView({block:'start'});
                }}
                className={`shrink-0 cursor-pointer border-b-2 px-1 py-3 font-semibold leading-tight transition ${
                  activeTab === key
                    ? 'border-emerald-900 text-emerald-900'
                    : 'border-transparent'
                }`}
              >
                <span className="block text-[13.5px]">{label.split(" (")[0]}</span>{key !== "cerita" && key !== 'doa' && <span className="mt-1 block text-[13.5px] tabular-nums">{label.match(/\((\d+)\)/)?.[1]}</span>}
              </button>
            ))}
          </div>

          {/* ISI TAB */}
          <div className="py-2 text-left">

            {/* CERITA */}
            {activeTab === 'cerita' && (
              <div className="space-y-4">
                {String(program.category || '').toUpperCase() === 'ZAKAT' && (
                  <EmbeddedZakatCalculator
                    onApplyAmount={value => {setAmount(value);setIsMobileFormOpen(true);}}
                  />
                )}

                <h2 className="text-lg font-bold text-[#163e32]">Tentang program</h2>
                <div className="space-y-4 break-words text-base font-normal leading-relaxed text-slate-800 [&_img]:max-w-full [&_img]:h-auto">
                  {program.description ? (
                    typeof program.description === 'string' ? (
                      <p>{program.description}</p>
                    ) : (
                      <PortableText
                        value={program.description}
                      />
                    )
                  ) : (
                    <p className="italic text-slate-400">
                      Belum ada cerita detail.
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab==='doa' && <PrayerWall key={slug} slug={getSlugValue(program?.slug)||slug}/>}
            {/* DONATUR */}
            {activeTab === 'donatur' && (
              <div className="space-y-3 py-1">
                {donorList.length > 0 ? (
                  [...donorList]
                    .reverse()
                    .map((donor: any, idx: number) => (
                      <div
                        key={
                          donor._id ||
                          donor.id ||
                          idx
                        }
                        className="flex items-center justify-between border-b border-gray-200 py-3"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-base font-bold text-emerald-900 shadow-inner">
                            {String(donor.name || 'H')
                              .toUpperCase()
                              .slice(0, 1)}
                          </div>

                          <div>
                            <p className="text-sm font-bold text-slate-800 sm:text-base">
                              {donor.name || 'Hamba Allah'}
                            </p>

                            <p className="text-xs font-normal text-slate-400">
                              {donor.date || 'Baru Saja'}
                            </p>
                          </div>
                        </div>

                        <p className="text-sm font-bold text-emerald-900 sm:text-base">
                          +Rp {formatRupiah(
                            Number(donor.amount || 0)
                          )}
                        </p>
                      </div>
                    ))
                ) : (
                  <p className="py-8 text-center text-sm text-slate-400 sm:text-base">
                    Belum ada donatur.
                  </p>
                )}
              </div>
            )}

            {/* FUNDRAISER */}
            {activeTab === 'fundraiser' && (
              <div className="space-y-3 py-1">
                {fundraiserList.length > 0 ? (
                  fundraiserList.map((fundraiser, idx) => (
                    <div
                      key={fundraiser.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-200/80 bg-gray-50 p-3.5"
                    >
                      <div className="flex min-w-0 items-center space-x-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold shadow-inner ${
                            idx === 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          {idx + 1}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800 sm:text-base">
                            {fundraiser.name}
                          </p>

                          <p className="truncate text-xs font-normal text-slate-400">
                            {fundraiser.donorsCount} donasi
                            {fundraiser.phoneMasked
                              ? ` • ${fundraiser.phoneMasked}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <p className="shrink-0 text-sm font-bold text-emerald-900 sm:text-base">
                        Rp {formatRupiah(fundraiser.totalAmount)}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-sm text-slate-400 sm:text-base">
                    Belum ada fundraiser.
                  </p>
                )}
              </div>
            )}

            {/* LAPORAN */}
            {activeTab === 'laporan' && (
              <div className="space-y-4 py-1">
                {reportList.length > 0 ? (
                  [...reportList]
                    .reverse()
                    .map((report: any, idx: number) => (
                      <div
                        key={
                          report._id ||
                          report.id ||
                          idx
                        }
                        className="space-y-2.5 border-b border-gray-200 py-4"
                      >
                        <div className="flex items-center justify-between border-b border-gray-200 pb-2.5">
                          <h4 className="text-sm font-bold text-slate-800 sm:text-base">
                            {report.title || 'Laporan Penyaluran'}
                          </h4>

                          <span className="text-xs font-medium text-slate-400">
                            {report.date}
                          </span>
                        </div>

                        <div className="text-sm leading-relaxed text-slate-800 sm:text-base">
                          {typeof report.content === 'string' ? (
                            <p>{report.content}</p>
                          ) : (
                            <PortableText
                              value={report.content || []}
                            />
                          )}
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="py-8 text-center text-sm text-slate-400 sm:text-base">
                    Belum ada pembaruan laporan.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FLOATING BUTTON */}
      <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-50 flex justify-center">
        <div className="pointer-events-auto flex items-center gap-3 w-full bma-shell-width border-t border-gray-200 bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button type="button" aria-label="Bagikan program" onClick={()=>setIsShareModalOpen(true)}
            className="grid size-12 shrink-0 place-items-center rounded-xl border border-[#b4d8cc] text-[#087b65]"><Share2 size={20}/></button>
          <button type="button" onClick={() => setIsMobileFormOpen(true)}
            className="h-12 flex-1 cursor-pointer rounded-xl bg-[#087b65] font-bold text-white hover:bg-[#075d4e]">
            Donasi Sekarang
          </button>
        </div>
      </div>

      {/* MODAL DONASI */}
      {isMobileFormOpen && (
        <DonationFormFields
              title={program.title || 'Program Donasi'}
              onClose={() => setIsMobileFormOpen(false)}
              profile={profile}
              setProfile={setProfile}
              amount={amount}
              setAmount={setAmount}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              bankProvider={bankProvider}
              setBankProvider={setBankProvider}
              handleDonate={handleDonate}
              handleInlineSavePhone={handleInlineSavePhone}
              submitting={submitting}
              isLoggedIn={isLoggedIn}
              inlinePhone={inlinePhone}
              setInlinePhone={setInlinePhone}
              savingPhone={savingPhone}
            />
      )}

      {/* MODAL SHARE */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs">
          <button
            type="button"
            aria-label="Tutup berbagi"
            className="absolute inset-0 cursor-default"
            onClick={() =>
              setIsShareModalOpen(false)
            }
          />

          <div className="relative z-10 w-full bma-shell-width space-y-4 rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 sm:text-base">
                Bagikan Program Kebaikan
              </h3>

              <button
                type="button"
                onClick={() =>
                  setIsShareModalOpen(false)
                }
                className="cursor-pointer p-1 text-lg font-bold text-slate-400 hover:text-slate-600"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            {/* LINK PROGRAM */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 sm:text-sm">
                Tautan Program
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={canonicalShareUrl}
                  className="min-w-0 flex-1 truncate rounded-lg border border-gray-300 bg-gray-50 px-3.5 py-2.5 font-mono text-xs text-slate-700 focus:outline-none sm:text-sm"
                />

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-950 sm:text-sm"
                >
                  {copied ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}

                  <span>
                    {copied ? 'Tersalin' : 'Salin'}
                  </span>
                </button>
              </div>
            </div>

            {/* SOSIAL MEDIA */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  whatsappText
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-800 shadow-sm transition hover:bg-emerald-100"
              >
                <MessageCircle className="h-6 w-6 text-emerald-600" />

                <span className="text-xs font-bold sm:text-sm">
                  WhatsApp
                </span>
              </a>

              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                  canonicalShareUrl
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center space-y-1.5 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-blue-800 shadow-sm transition hover:bg-blue-100"
              >
                <svg
                  className="h-6 w-6 fill-current text-blue-600"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>

                <span className="text-xs font-bold sm:text-sm">
                  Facebook
                </span>
              </a>

              <a
                href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(
                  canonicalShareUrl
                )}&text=${encodeURIComponent(
                  program?.title || ''
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center space-y-1.5 rounded-xl border border-gray-200 bg-gray-100 p-3.5 text-slate-800 shadow-sm transition hover:bg-gray-200"
              >
                <svg
                  className="mt-0.5 h-5 w-5 fill-current text-slate-900"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>

                <span className="mt-0.5 text-xs font-bold sm:text-sm">
                  Twitter/X
                </span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}