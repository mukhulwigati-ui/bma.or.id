'use client';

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
  Eye,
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
type DetailTab = 'cerita' | 'donatur' | 'fundraiser' | 'laporan';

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
    <header className="sticky top-0 z-50 w-full border-b border-emerald-900 bg-emerald-950 text-white shadow-sm">
      <div className="mx-auto flex h-14 w-full bma-shell-width items-center justify-between px-4">
        <button
          type="button"
          onClick={handleBack}
          className="relative z-[60] flex cursor-pointer items-center justify-center rounded-lg border border-white/30 p-2 transition-colors hover:bg-white/10"
          aria-label="Kembali"
          title="Kembali"
        >
          <ArrowLeft className="pointer-events-none h-5 w-5 text-white" />
        </button>

        <h1 className="min-w-0 flex-1 text-center truncate text-sm font-bold tracking-tight sm:max-w-[280px] sm:text-base">
          {title}
        </h1>

        <button
          type="button"
          onClick={onOpenShare}
          className="relative z-[60] flex cursor-pointer items-center justify-center rounded-lg border border-white/30 p-2 transition-colors hover:bg-white/10"
          aria-label="Bagikan"
          title="Bagikan"
        >
          <Share2 className="pointer-events-none h-5 w-5 text-white" />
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
  profile: any;
  setProfile: React.Dispatch<React.SetStateAction<any>>;
  amount: string;
  setAmount: (value: string) => void;

  paymentMethod: PaymentMethod;
  setPaymentMethod: (value: PaymentMethod) => void;

  bankProvider: BankProvider;
  setBankProvider: (value: BankProvider) => void;

  handleDonate: () => void;
  handleInlineSavePhone: () => void;

  submitting: boolean;
  isLoggedIn: boolean;

  inlinePhone: string;
  setInlinePhone: (value: string) => void;

  savingPhone: boolean;
}

function DonationFormFields({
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

  const hasPhone = Boolean(
    profile?.phone &&
    cleanPhoneNumber(profile.phone).length >= 9
  );

  const isQris = paymentMethod === 'qris';
  const isBriSelected = !isQris && bankProvider === 'bri';
  const isBsiSelected = !isQris && bankProvider === 'bsi';

  return (
    <div className="space-y-4 text-left">
      {/* NOMINAL DONASI */}
      <div>
        <label className="mb-2 block text-xs font-extrabold text-slate-900 sm:text-sm">
          Pilih Nominal Donasi
        </label>

        <div className="grid grid-cols-3 gap-2">
          {PRESET_AMOUNTS.map((value) => (
            <button
              key={value}
              type="button"
              disabled={submitting}
              onClick={() => setAmount(formatRupiah(value))}
              className={`cursor-pointer rounded-xl border px-2 py-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                cleanAmountNum === value
                  ? 'border-emerald-900 bg-emerald-50 text-emerald-900 shadow-sm ring-1 ring-emerald-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Rp {value >= 1000000
                ? `${value / 1000000}jt`
                : `${value / 1000}rb`}
            </button>
          ))}
        </div>
      </div>

      {/* NOMINAL MANUAL */}
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Masukkan Donasi Lainnya
        </label>

        <div className="relative flex items-center">
          <span className="absolute left-3.5 text-sm font-bold text-slate-400">
            Rp
          </span>

          <input
            type="text"
            inputMode="numeric"
            disabled={submitting}
            placeholder="Min. 1.000"
            className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-10 pr-3.5 text-sm font-bold text-slate-900 focus:outline-emerald-900 sm:text-base"
            value={amount}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^0-9]/g, '');

              setAmount(
                raw ? Number(raw).toLocaleString('id-ID') : ''
              );
            }}
          />
        </div>
      </div>

      {/* METODE PEMBAYARAN */}
      <div>
        <label className="mb-2 block text-xs font-extrabold text-slate-900 sm:text-sm">
          Pilih Metode Pembayaran
        </label>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={submitting}
            aria-pressed={isQris}
            onClick={() => setPaymentMethod('qris')}
            className={`cursor-pointer rounded-xl border p-3 text-center transition disabled:opacity-50 ${
              isQris
                ? 'border-emerald-800 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="block text-sm font-extrabold">
              QRIS
            </span>

            <span className="mt-1 block text-[10px]">
              Scan QR
            </span>
          </button>

          <button
            type="button"
            disabled={submitting}
            aria-pressed={isBriSelected}
            onClick={() => {
              setBankProvider('bri');
              setPaymentMethod('ewallet');
            }}
            className={`cursor-pointer rounded-xl border p-3 text-center transition disabled:opacity-50 ${
              isBriSelected
                ? 'border-emerald-800 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="block text-sm font-extrabold">
              BRI
            </span>

            <span className="mt-1 block text-[10px]">
              Transfer bank
            </span>
          </button>

          <button
            type="button"
            disabled={submitting}
            aria-pressed={isBsiSelected}
            onClick={() => {
              setBankProvider('bsi');
              setPaymentMethod('ewallet');
            }}
            className={`cursor-pointer rounded-xl border p-3 text-center transition disabled:opacity-50 ${
              isBsiSelected
                ? 'border-emerald-800 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="block text-sm font-extrabold">
              BSI
            </span>

            <span className="mt-1 block text-[10px]">
              Transfer bank
            </span>
          </button>
        </div>

        {isQris && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
            <p className="text-sm font-extrabold text-emerald-950">
              Pembayaran QRIS
            </p>

            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Scan kode QR menggunakan aplikasi DANA, GoPay, OVO,
              ShopeePay, LinkAja, atau mobile banking yang mendukung QRIS.
            </p>
          </div>
        )}

        {!isQris && (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3.5">
            <p className="text-sm font-extrabold text-blue-950">
              Transfer Bank {bankProvider.toUpperCase()}
            </p>

            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Setelah melanjutkan, halaman pembayaran akan menampilkan
              informasi rekening tujuan. Silakan transfer sesuai nominal
              yang tertera pada halaman tersebut.
            </p>
          </div>
        )}
      </div>

      <hr className="my-2 border-slate-100" />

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
                type="tel"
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
              placeholder="Hamba Allah (Boleh Kosong)"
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
              type="tel"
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

      {/* TOMBOL BAYAR */}
      <button
        type="button"
        onClick={handleDonate}
        disabled={submitting || savingPhone}
        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e91e63] py-4 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-pink-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-300 sm:text-base"
      >
        {submitting
          ? 'Memproses Pembayaran...'
          : 'DONASI SEKARANG'}
      </button>

      <p className="text-center text-[10px] leading-relaxed text-slate-400">
        Pembayaran diproses melalui Casaku. Pastikan nominal dan
        informasi donasi sudah benar sebelum melanjutkan.
      </p>
    </div>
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

  const handleDonate = async () => {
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

    const activePhone = profile?.phone || inlinePhone;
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
          <div className="aspect-[16/10] -mx-4 overflow-hidden bg-gray-100">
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
                ? 'Memuat views...'
                : `${formatViews(views)} kali dilihat`}
            </span>
          </div>

          </div>
          {/* PROGRES DONASI */}
          <div className="space-y-2 border-y border-emerald-100 py-4">
            <p className="text-2xl font-bold text-emerald-900">
              Rp {formatRupiah(currentCollected)}
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs font-medium text-slate-600">
              <span>
                {rawTarget > 0 ? <>Terkumpul dari{' '}<strong className="text-slate-800">Rp {formatRupiah(rawTarget)}</strong></> : 'Target belum ditetapkan'}
              </span>

              <span>
                {program.daysLeft
                  ? `${program.daysLeft} hari lagi`
                  : 'Batas waktu tidak tersedia'}
              </span>
            </div>

            {rawTarget > 0 && <><div className="h-2 w-full overflow-hidden rounded-full bg-emerald-50">
              <div
                className="h-full bg-emerald-700 transition-all duration-500"
                style={{
                  width: `${percentage}%`,
                }}
              />
            </div>

            <p className="text-right text-[11px] font-semibold text-emerald-900">
              {percentage.toLocaleString("id-ID", { maximumFractionDigits: 2 })}% tercapai
            </p></>}
          </div>

          {/* TAB NAVIGATION */}
          <div className="grid grid-cols-4 gap-0 border-b border-gray-200 text-slate-600">
            {tabItems.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`min-w-0 cursor-pointer border-b-2 px-0.5 py-3 font-semibold leading-tight transition ${
                  activeTab === key
                    ? 'border-emerald-900 text-emerald-900'
                    : 'border-transparent'
                }`}
              >
                <span className="block text-[12px]">{label.split(" (")[0]}</span>{key !== "cerita" && <span className="mt-1 block text-[12px] tabular-nums">{label.match(/\((\d+)\)/)?.[1]}</span>}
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
                    onApplyAmount={setAmount}
                  />
                )}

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
        <div className="pointer-events-auto w-full bma-shell-width border-t border-gray-200 bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setIsMobileFormOpen(true)}
            className="w-full cursor-pointer rounded-lg bg-gradient-to-r from-[#b48b42] via-[#efd69a] to-[#b48b42] py-4 text-sm font-extrabold uppercase tracking-wide text-[#073f2e] transition-all hover:brightness-95 active:scale-[0.99] sm:text-base"
          >
            Donasi Sekarang
          </button>
        </div>
      </div>

      {/* MODAL DONASI */}
      {isMobileFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-3">
          <button
            type="button"
            aria-label="Tutup formulir"
            className="absolute inset-0 cursor-default"
            onClick={() => {
              if (!submitting) {
                setIsMobileFormOpen(false);
              }
            }}
          />

          <div className="relative z-10 max-h-[90vh] w-full bma-shell-width space-y-4 overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 sm:text-base">
                Pilih Nominal dan Metode Donasi
              </h3>

              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  setIsMobileFormOpen(false)
                }
                className="cursor-pointer p-1 text-lg font-bold text-slate-400 hover:text-slate-600 disabled:opacity-40"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            <DonationFormFields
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
          </div>
        </div>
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