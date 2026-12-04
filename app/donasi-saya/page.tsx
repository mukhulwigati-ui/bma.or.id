
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
  Heart,
  CheckCircle2,
  Clock,
  Search,
  Download,
  RefreshCw,
  Sparkles,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  X,
  ShieldCheck,
} from 'lucide-react';

// ============================================================================
// KONFIGURASI
// ============================================================================

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';
const SITE_LOCATION = 'Jepara';

const DONATION_STATUS_ENDPOINT = '/api/donation/status';
const AUTO_REFRESH_INTERVAL = 15000;

const SUCCESSFUL_STATUSES = [
  'success',
  'paid',
  'completed',
  'settlement',
];

const PENDING_STATUSES = [
  'pending',
  'unpaid',
  'waiting',
  'processing',
];

type DonationRecord = {
  id: string | number;
  user_id?: string;
  donor_name?: string;
  program_name?: string;
  programTitle?: string;
  category?: string;
  amount?: number | string;
  status?: string;
  payment_url?: string;
  payment_method?: string;
  payment_provider?: string;
  invoice_id?: string;
  transaction_id?: string;
  casaku_transaction_id?: string;
  slug?: string;
  created_at?: string;
  paid_at?: string;
  [key: string]: any;
};

type ProfileRecord = {
  id?: string;
  name?: string;
  full_name?: string;
  email?: string;
  avatar?: string;
  avatar_url?: string;
  created_at?: string;
  [key: string]: any;
};

// ============================================================================
// HELPER
// ============================================================================

function normalizeStatus(status: unknown): string {
  return String(status || 'pending').trim().toLowerCase();
}

function isSuccessful(status: unknown): boolean {
  return SUCCESSFUL_STATUSES.includes(normalizeStatus(status));
}

function isPending(status: unknown): boolean {
  return PENDING_STATUSES.includes(normalizeStatus(status));
}

function formatRupiah(value: unknown): string {
  const amount = Number(value || 0);

  return (Number.isFinite(amount) ? amount : 0).toLocaleString(
    'id-ID'
  );
}

function formatDate(
  value: unknown,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }
): string {
  if (!value) return '-';

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString('id-ID', options);
}

function getDisplayName(
  profile: ProfileRecord | null,
  user: any
): string {
  return (
    profile?.name?.trim() ||
    profile?.full_name?.trim() ||
    user?.user_metadata?.name?.trim() ||
    user?.user_metadata?.full_name?.trim() ||
    profile?.email?.split('@')[0] ||
    user?.email?.split('@')[0] ||
    'Dermawan BMA'
  );
}

function getDonationTitle(donation: DonationRecord): string {
  return (
    donation.program_name ||
    donation.programTitle ||
    'Sedekah Umum BMA'
  );
}

// ============================================================================
// HALAMAN DONASI SAYA
// ============================================================================

export default function DonasiSayaPage() {
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [refreshMessage, setRefreshMessage] = useState('');

  const [activeTab, setActiveTab] = useState<
    'semua' | 'pending' | 'sukses'
  >('semua');

  const [selectedCategory, setSelectedCategory] =
    useState('Semua');

  const [searchQuery, setSearchQuery] = useState('');

  const [sortBy, setSortBy] = useState<
    'terbaru' | 'terlama' | 'terbesar' | 'terkecil'
  >('terbaru');

  const [selectedDonation, setSelectedDonation] =
    useState<DonationRecord | null>(null);

  // ==========================================================================
  // AMBIL DATA DONASI DARI SUPABASE
  // ==========================================================================

  const loadDonations = useCallback(async (targetUserId: string) => {
    const { data, error } = await supabase
      .from('donations')
      .select('*')
      .eq('user_id', targetUserId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gagal mengambil riwayat donasi:', error);
      throw error;
    }

    const rows = (data || []) as DonationRecord[];

    setDonations(rows);

    return rows;
  }, []);

  // ==========================================================================
  // AMBIL PROFIL DAN SESSION
  // ==========================================================================

  useEffect(() => {
    let active = true;

    const withTimeout = async <T,>(
      promise: PromiseLike<T>,
      milliseconds = 10000
    ): Promise<T> => {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;

      try {
        return await Promise.race([
          Promise.resolve(promise),
          new Promise<T>((_, reject) => {
            timeoutId = setTimeout(() => {
              reject(
                new Error(
                  `Permintaan melebihi batas waktu ${milliseconds / 1000} detik.`
                )
              );
            }, milliseconds);
          }),
        ]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    };

    const fetchDashboardData = async () => {
      setLoading(true);
      setAuthError(null);

      try {
        const sessionResult = await withTimeout(
          supabase.auth.getSession(),
          8000
        );

        if (!active) return;

        if (sessionResult.error) {
          throw sessionResult.error;
        }

        const user = sessionResult.data.session?.user;

        if (!user) {
          setLoading(false);

          window.location.replace(
            '/login?redirect=%2Fdonasi-saya'
          );

          return;
        }

        setCurrentUser(user);
        setUserId(user.id);

        const [profileResult, donationResult] =
          await withTimeout(
            Promise.all([
              supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .maybeSingle(),

              supabase
                .from('donations')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', {
                  ascending: false,
                }),
            ]),
            15000
          );

        if (!active) return;

        if (profileResult.error) {
          console.error(
            'Gagal mengambil profil:',
            profileResult.error
          );

          setProfile({
            id: user.id,
            email: user.email,
            name:
              user.user_metadata?.name ||
              user.user_metadata?.full_name ||
              user.email?.split('@')[0] ||
              'Dermawan BMA',
            created_at: user.created_at,
          });
        } else {
          setProfile(
            profileResult.data || {
              id: user.id,
              email: user.email,
              name:
                user.user_metadata?.name ||
                user.user_metadata?.full_name ||
                user.email?.split('@')[0] ||
                'Dermawan BMA',
              created_at: user.created_at,
            }
          );
        }

        if (donationResult.error) {
          console.error(
            'Gagal mengambil riwayat donasi:',
            donationResult.error
          );

          throw donationResult.error;
        }

        setDonations(
          (donationResult.data || []) as DonationRecord[]
        );
      } catch (error: any) {
        console.error('DonasiSayaPage load error:', error);

        if (active) {
          setAuthError(
            error?.message ||
              'Terjadi gangguan saat memuat akun. Silakan coba lagi.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        window.location.replace(
          '/login?redirect=%2Fdonasi-saya'
        );
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // ==========================================================================
  // REKONSILIASI STATUS TRANSAKSI PENDING KE SERVER
  //
  // Endpoint yang digunakan:
  // GET /api/donation/status?orderId=INVOICE_ID
  //
  // Server akan memeriksa status ke Casaku. Jika pembayaran benar-benar
  // terverifikasi, server yang memperbarui Sanity dan Supabase.
  // Halaman ini tidak pernah mengubah status menjadi paid secara mandiri.
  // ==========================================================================

  const refreshPendingDonations = useCallback(async () => {
    if (!userId || refreshing) return;

    const pendingDonations = donations.filter((donation) => {
      return (
        isPending(donation.status) &&
        Boolean(donation.invoice_id)
      );
    });

    if (pendingDonations.length === 0) {
      setRefreshMessage('Tidak ada transaksi pending untuk diperiksa.');
      return;
    }

    setRefreshing(true);
    setRefreshMessage('');

    try {
      const results = await Promise.allSettled(
        pendingDonations.map(async (donation) => {
          const orderId = String(donation.invoice_id);

          const response = await fetch(
            `${DONATION_STATUS_ENDPOINT}?orderId=${encodeURIComponent(orderId)}`,
            {
              method: 'GET',
              cache: 'no-store',
              headers: {
                Accept: 'application/json',
              },
            }
          );

          const result = await response.json().catch(() => null);

          if (!response.ok) {
            throw new Error(
              result?.message ||
                result?.error ||
                `Gagal memeriksa transaksi ${orderId}`
            );
          }

          return result;
        })
      );

      const failedChecks = results.filter(
        (result) => result.status === 'rejected'
      ).length;

      // Ambil ulang data Supabase setelah pemeriksaan Casaku selesai.
      // Status yang ditampilkan tetap mengikuti data server/database.
      await loadDonations(userId);

      if (failedChecks > 0) {
        setRefreshMessage(
          `${pendingDonations.length - failedChecks} transaksi diperiksa. ${failedChecks} transaksi belum dapat diperiksa.`
        );
      } else {
        setRefreshMessage(
          `${pendingDonations.length} transaksi berhasil diperiksa.`
        );
      }
    } catch (error: any) {
      console.error('Gagal memperbarui status donasi:', error);

      setRefreshMessage(
        error?.message ||
          'Status donasi belum dapat diperbarui. Silakan coba lagi.'
      );
    } finally {
      setRefreshing(false);
    }
  }, [userId, donations, refreshing, loadDonations]);

  // ==========================================================================
  // PEMERIKSAAN OTOMATIS SETIAP 15 DETIK SELAMA ADA TRANSAKSI PENDING
  // ==========================================================================

  const hasPendingTransactions = useMemo(() => {
    return donations.some(
      (donation) =>
        isPending(donation.status) &&
        Boolean(donation.invoice_id)
    );
  }, [donations]);

  useEffect(() => {
    if (!userId || !hasPendingTransactions) return;

    const intervalId = window.setInterval(() => {
      refreshPendingDonations();
    }, AUTO_REFRESH_INTERVAL);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    userId,
    hasPendingTransactions,
    refreshPendingDonations,
  ]);

  // ==========================================================================
  // STATISTIK DONASI
  // ==========================================================================

  const successfulDonations = useMemo(() => {
    return donations.filter((donation) =>
      isSuccessful(donation.status)
    );
  }, [donations]);

  const totalAmount = useMemo(() => {
    return successfulDonations.reduce(
      (total, donation) =>
        total + Number(donation.amount || 0),
      0
    );
  }, [successfulDonations]);

  const successfulDonationsCount =
    successfulDonations.length;

  const uniqueProgramsCount = new Set(
    donations
      .map((donation) =>
        getDonationTitle(donation).trim()
      )
      .filter(Boolean)
  ).size;

  let donorBadge = {
    title: 'Sahabat Kebaikan',
    level: 'LEVEL 1',
    icon: '♡',
  };

  if (totalAmount > 2000000) {
    donorBadge = {
      title: 'Donatur Istimewa',
      level: 'LEVEL 3',
      icon: '✦',
    };
  } else if (totalAmount >= 500000) {
    donorBadge = {
      title: 'Donatur Peduli',
      level: 'LEVEL 2',
      icon: '◆',
    };
  }

  // ==========================================================================
  // FILTER DAN SORTING
  // ==========================================================================

  const filteredDonations = useMemo(() => {
    return donations
      .filter((donation) => {
        const status = normalizeStatus(donation.status);
        const title = getDonationTitle(donation).toLowerCase();
        const category = String(
          donation.category || ''
        ).toLowerCase();

        if (
          activeTab === 'pending' &&
          !isPending(status)
        ) {
          return false;
        }

        if (
          activeTab === 'sukses' &&
          !isSuccessful(status)
        ) {
          return false;
        }

        if (
          selectedCategory !== 'Semua' &&
          category !== selectedCategory.toLowerCase()
        ) {
          return false;
        }

        if (
          searchQuery.trim() &&
          !title.includes(searchQuery.trim().toLowerCase())
        ) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(
          a.created_at || 0
        ).getTime();

        const dateB = new Date(
          b.created_at || 0
        ).getTime();

        if (sortBy === 'terbaru') {
          return dateB - dateA;
        }

        if (sortBy === 'terlama') {
          return dateA - dateB;
        }

        if (sortBy === 'terbesar') {
          return Number(b.amount || 0) -
            Number(a.amount || 0);
        }

        if (sortBy === 'terkecil') {
          return Number(a.amount || 0) -
            Number(b.amount || 0);
        }

        return 0;
      });
  }, [
    donations,
    activeTab,
    selectedCategory,
    searchQuery,
    sortBy,
  ]);

  // ==========================================================================
  // DATA PROFIL
  // ==========================================================================

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(
        'id-ID',
        {
          month: 'long',
          year: 'numeric',
        }
      )
    : '2026';

  const displayName = getDisplayName(
    profile,
    currentUser
  );

  const avatar =
    profile?.avatar ||
    profile?.avatar_url ||
    currentUser?.user_metadata?.avatar_url ||
    '';

  // ==========================================================================
  // LOADING
  // ==========================================================================

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f8f6] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-[#073f2e] flex items-center justify-center shadow-lg">
            <RefreshCw className="w-4 h-4 text-white animate-spin" />
          </div>

          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">
            Memuat riwayat donasi {SITE_SHORT_NAME}
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // ERROR
  // ==========================================================================

  if (authError) {
    return (
      <main className="min-h-screen bg-[#f8f8f6] flex items-center justify-center px-4">
        <div className="w-full max-w-[420px] bg-white border border-slate-200 p-6 text-center shadow-sm">
          <AlertCircle className="w-8 h-8 text-[#a37c32] mx-auto" />

          <h1 className="mt-3 text-[15px] font-bold text-slate-800">
            Riwayat donasi belum dapat dimuat
          </h1>

          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            {authError}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex items-center justify-center gap-2 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  // ==========================================================================
  // TAMPILAN UTAMA
  // ==========================================================================

  return (
    <main className="min-h-screen bg-[#f8f8f6] text-slate-900 pb-28 pt-2 flex justify-center">
      <div className="w-full max-w-[420px] space-y-3 px-0">

        {/* =====================================================
            PREMIUM HEADER
        ===================================================== */}

        <section className="relative overflow-hidden bg-[#073f2e] shadow-[0_4px_20px_rgba(7,63,46,0.12)] border-y border-[#073f2e]/20">
          <div className="absolute -right-16 -top-16 w-48 h-48 rounded-full border border-white/10" />

          <div className="absolute right-5 bottom-[-70px] w-40 h-40 rounded-full border border-[#d8b76c]/10" />

          <div className="relative z-10 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={displayName}
                    className="w-[58px] h-[58px] shrink-0 rounded-full object-cover border border-[#d7b66a]/50 shadow-xl"
                  />
                ) : (
                  <div className="w-[58px] h-[58px] shrink-0 rounded-full bg-white/10 border border-[#d7b66a]/40 flex items-center justify-center text-white font-bold text-xl">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-[#d7b66a]">
                    {SITE_SHORT_NAME} Donation Center
                  </p>

                  <h1 className="mt-1 text-[16px] font-bold text-white truncate">
                    {displayName}
                  </h1>

                  <p className="mt-0.5 text-[9px] text-slate-200">
                    Member sejak {memberSince}
                  </p>

                  <div className="mt-2 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3 h-3 text-[#d7b66a]" />

                    <span className="text-[7px] font-semibold uppercase tracking-wider text-[#e6d19d]">
                      Member {SITE_DOMAIN}
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 px-2.5 py-1.5">
                  <span className="text-[#d7b66a] text-[10px]">
                    {donorBadge.icon}
                  </span>

                  <span className="text-[8px] font-bold uppercase tracking-wider text-[#e6d19d]">
                    {donorBadge.level}
                  </span>
                </div>

                <p className="mt-1 text-[8px] text-slate-200">
                  {donorBadge.title}
                </p>
              </div>
            </div>

            {/* TOTAL DONASI */}

            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-slate-300">
                Total Donasi Berhasil
              </p>

              <div className="mt-1.5 flex items-end justify-between gap-3">
                <p className="text-[24px] leading-none font-bold tracking-tight text-white">
                  Rp {formatRupiah(totalAmount)}
                </p>

                <div className="flex items-center gap-1.5 text-[8px] text-[#d7b66a] font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3" />
                  Terverifikasi
                </div>
              </div>
            </div>

            {/* STATISTICS */}

            <div className="mt-4 grid grid-cols-3 border-t border-white/10 pt-3">
              <div>
                <p className="text-[8px] uppercase tracking-wider text-slate-300">
                  Berhasil
                </p>

                <p className="mt-1 text-[14px] font-bold text-white">
                  {successfulDonationsCount}x
                </p>
              </div>

              <div className="border-x border-white/10 px-3">
                <p className="text-[8px] uppercase tracking-wider text-slate-300">
                  Program
                </p>

                <p className="mt-1 text-[14px] font-bold text-white">
                  {uniqueProgramsCount}
                </p>
              </div>

              <div className="pl-3">
                <p className="text-[8px] uppercase tracking-wider text-slate-300">
                  Transaksi
                </p>

                <p className="mt-1 text-[14px] font-bold text-white">
                  {donations.length}
                </p>
              </div>
            </div>
          </div>

          <div className="h-[3px] bg-gradient-to-r from-[#b08a3d] via-[#dfc27e] to-[#b08a3d]" />
        </section>

        {/* =====================================================
            IMPACT CARD
        ===================================================== */}

        <section className="relative overflow-hidden bg-white border-y border-slate-200/70 p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="absolute right-0 top-0 w-24 h-24 rounded-full bg-[#f7f2e7] -translate-y-1/2 translate-x-1/2" />

          <div className="relative">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-[#f7f2e7] border border-[#eadfca] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#a37c32]" />
              </div>

              <div>
                <p className="text-[8px] uppercase tracking-[0.18em] font-bold text-slate-400">
                  Dampak Kebaikan
                </p>

                <h2 className="mt-0.5 text-[12px] font-bold text-slate-800">
                  Kebaikan yang Anda Titipkan
                </h2>
              </div>
            </div>

            <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
              Alhamdulillah, setiap donasi yang Anda titipkan melalui{' '}
              {SITE_NAME} menjadi bagian dari ikhtiar menghadirkan
              manfaat bagi masyarakat yang membutuhkan.
            </p>

            <div className="mt-3 space-y-2">
              {[
                'Program sosial untuk yatim, dhuafa, dan masyarakat membutuhkan',
                'Dukungan dakwah dan fasilitas ibadah umat',
                'Program pendidikan, santri, dan kegiatan kemaslahatan',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2"
                >
                  <div className="w-4 h-4 bg-[#f5f8f6] border border-emerald-100 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  </div>

                  <span className="text-[9px] font-medium text-slate-600">
                    {item}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3.5 border-t border-slate-100 pt-2.5">
              <p className="text-[8px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                {SITE_DOMAIN} • {SITE_LOCATION}
              </p>
            </div>
          </div>
        </section>

        {/* =====================================================
            SEARCH, FILTER, DAN REFRESH
        ===================================================== */}

        <section className="space-y-3 px-0">
          <div className="flex items-center justify-between px-1 gap-2">
            <div>
              <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-slate-400">
                Aktivitas Donasi
              </p>

              <h2 className="mt-0.5 text-[13px] font-bold text-slate-800">
                Riwayat Donasi
              </h2>
            </div>

            <button
              type="button"
              onClick={refreshPendingDonations}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-3 py-2 text-[8px] font-bold uppercase tracking-wider text-[#073f2e] hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshing ? 'animate-spin' : ''
                }`}
              />

              {refreshing ? 'Memeriksa' : 'Perbarui'}
            </button>
          </div>

          {hasPendingTransactions && (
            <div className="flex items-start gap-2 border border-[#f0dfb7] bg-[#fffaf0] p-2.5">
              <Clock className="w-3.5 h-3.5 shrink-0 text-[#a37c32] mt-0.5" />

              <p className="text-[9px] leading-relaxed text-[#8a6a2e]">
                Ada transaksi yang masih menunggu pembayaran. Status
                akan diperiksa otomatis setiap 15 detik.
              </p>
            </div>
          )}

          {refreshMessage && (
            <p className="text-[9px] leading-relaxed text-slate-500 px-1">
              {refreshMessage}
            </p>
          )}

          {/* SEARCH */}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />

            <input
              type="text"
              placeholder="Cari program donasi..."
              value={searchQuery}
              onChange={(event) =>
                setSearchQuery(event.target.value)
              }
              className="w-full h-11 bg-white border border-slate-200/80 pl-10 pr-4 text-[10px] font-medium text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#073f2e]"
            />
          </div>

          {/* STATUS TABS */}

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('semua')}
              className={`py-2 text-[9px] font-bold transition ${
                activeTab === 'semua'
                  ? 'bg-white text-[#073f2e] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Semua
              <span className="ml-1 opacity-60">
                {donations.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`py-2 text-[9px] font-bold transition ${
                activeTab === 'pending'
                  ? 'bg-white text-[#a37c32] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Pending
              <span className="ml-1 opacity-60">
                {donations.filter((d) => isPending(d.status)).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sukses')}
              className={`py-2 text-[9px] font-bold transition ${
                activeTab === 'sukses'
                  ? 'bg-white text-emerald-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Berhasil
            </button>
          </div>

          {/* SELECTS */}

          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <select
                value={selectedCategory}
                onChange={(event) =>
                  setSelectedCategory(event.target.value)
                }
                className="appearance-none w-full h-10 bg-white border border-slate-200 px-3 pr-8 text-[9px] font-semibold text-slate-600 outline-none focus:border-[#073f2e]"
              >
                <option value="Semua">Semua Kategori</option>
                <option value="zakat">Zakat</option>
                <option value="infak">Infak</option>
                <option value="sedekah">Sedekah</option>
                <option value="wakaf">Wakaf</option>
                <option value="kemanusiaan">Kemanusiaan</option>
              </select>

              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
            </div>

            <div className="relative">
              <select
                value={sortBy}
                onChange={(event) =>
                  setSortBy(
                    event.target.value as
                      | 'terbaru'
                      | 'terlama'
                      | 'terbesar'
                      | 'terkecil'
                  )
                }
                className="appearance-none w-full h-10 bg-white border border-slate-200 px-3 pr-8 text-[9px] font-semibold text-slate-600 outline-none focus:border-[#073f2e]"
              >
                <option value="terbaru">Terbaru</option>
                <option value="terlama">Terlama</option>
                <option value="terbesar">Nominal Terbesar</option>
                <option value="terkecil">Nominal Terkecil</option>
              </select>

              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
            </div>
          </div>
        </section>

        {/* =====================================================
            TRANSACTION LIST
        ===================================================== */}

        {filteredDonations.length === 0 ? (
          <section className="bg-white border-y border-slate-200/70 p-8 text-center shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
            <div className="w-12 h-12 bg-[#f7f2e7] border border-[#eadfca] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5 text-[#a37c32]" />
            </div>

            <h3 className="mt-4 text-[13px] font-bold text-slate-800">
              Belum ada riwayat ditemukan
            </h3>

            <p className="mt-1.5 text-[9px] leading-relaxed text-slate-400">
              Coba ubah filter pencarian atau mulailah menebar
              kebaikan bersama {SITE_NAME}.
            </p>

            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-2 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-md hover:bg-[#052e21] transition"
            >
              Mulai Berdonasi
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </section>
        ) : (
          <section className="space-y-2.5">
            {filteredDonations.map((donation) => {
              const status = normalizeStatus(donation.status);
              const pending = isPending(status);
              const successful = isSuccessful(status);

              return (
                <article
                  key={donation.id}
                  className="group bg-white border-y border-slate-200/70 p-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:border-[#073f2e]/40 transition-all"
                >
                  {/* TOP */}

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center bg-[#f7f2e7] border border-[#eadfca] px-2.5 py-0.5 text-[7px] font-bold uppercase tracking-wider text-[#98752d]">
                        {donation.category || 'Kemanusiaan'}
                      </span>

                      <h3 className="mt-1.5 text-[12px] font-bold leading-snug text-slate-800">
                        {getDonationTitle(donation)}
                      </h3>
                    </div>

                    {pending ? (
                      <span className="shrink-0 inline-flex items-center gap-1 bg-[#fff8e9] border border-[#f0dfb7] px-2 py-1 text-[7px] font-bold uppercase tracking-wider text-[#a37c32]">
                        <Clock className="w-3 h-3" />
                        Pending
                      </span>
                    ) : successful ? (
                      <span className="shrink-0 inline-flex items-center gap-1 bg-[#f0f8f4] border border-[#d6ebe0] px-2 py-1 text-[7px] font-bold uppercase tracking-wider text-emerald-600">
                        <CheckCircle2 className="w-3 h-3" />
                        Berhasil
                      </span>
                    ) : (
                      <span className="shrink-0 inline-flex bg-slate-50 border border-slate-200 px-2 py-1 text-[7px] font-bold uppercase tracking-wider text-slate-500">
                        {donation.status || 'Diproses'}
                      </span>
                    )}
                  </div>

                  {/* AMOUNT */}

                  <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-2.5">
                    <div>
                      <p className="text-[7px] uppercase tracking-[0.18em] font-bold text-slate-400">
                        Nominal Donasi
                      </p>

                      <p className="mt-0.5 text-[15px] font-bold tracking-tight text-[#073f2e]">
                        Rp {formatRupiah(donation.amount)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-[7px] uppercase tracking-wider font-bold text-slate-400">
                        Tanggal
                      </p>

                      <p className="mt-0.5 text-[9px] font-semibold text-slate-500">
                        {formatDate(donation.created_at)}
                      </p>
                    </div>
                  </div>

                  {/* ACTIONS */}

                  <div className="mt-3 flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDonation(donation)}
                      className="text-[8px] font-bold uppercase tracking-wider text-slate-400 hover:text-[#073f2e] transition cursor-pointer"
                    >
                      Lihat Detail
                    </button>

                    <div className="flex items-center gap-2">
                      {pending && donation.payment_url && (
                        <a
                          href={donation.payment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 bg-[#073f2e] hover:bg-[#052e21] text-white px-3 py-1.5 text-[8px] font-bold uppercase tracking-wider transition shadow-sm"
                        >
                          Bayar
                          <ArrowRight className="w-3 h-3" />
                        </a>
                      )}

                      {!pending && (
                        <Link
                          href={
                            donation.slug
                              ? `/campaign/${encodeURIComponent(donation.slug)}`
                              : '/'
                          }
                          className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 py-1.5 text-[8px] font-bold uppercase tracking-wider transition"
                        >
                          Donasi Lagi
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* =====================================================
            BRAND FOOTER
        ===================================================== */}

        <div className="pt-2 text-center pb-2">
          <p className="text-[8px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            {SITE_NAME}
          </p>

          <p className="mt-0.5 text-[7px] text-slate-400">
            {SITE_DOMAIN} • {SITE_LOCATION}
          </p>
        </div>
      </div>

      {/* =====================================================
          DETAIL MODAL
      ===================================================== */}

      {selectedDonation && (
        <div
          className="fixed inset-0 bg-[#071521]/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedDonation(null);
            }
          }}
        >
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-slate-200 shadow-[0_30px_80px_rgba(0,0,0,0.25)]">
            <div className="h-[3px] bg-gradient-to-r from-[#a37c32] via-[#dfc27e] to-[#a37c32]" />

            <div className="p-4">
              {/* MODAL HEADER */}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-slate-400">
                    Rincian Donasi {SITE_SHORT_NAME}
                  </p>

                  <h3 className="mt-0.5 text-[14px] font-bold text-slate-800">
                    Rincian Transaksi
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedDonation(null)}
                  aria-label="Tutup rincian transaksi"
                  className="w-8 h-8 bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* PROGRAM HERO */}

              <div className="mt-4 bg-[#073f2e] p-4 text-white">
                <p className="text-[7px] uppercase tracking-[0.18em] font-bold text-[#d7b66a]">
                  Program {SITE_NAME}
                </p>

                <p className="mt-1 text-[12px] leading-relaxed font-bold text-white">
                  {getDonationTitle(selectedDonation)}
                </p>

                <div className="mt-3.5">
                  <p className="text-[7px] uppercase tracking-wider text-slate-300">
                    Nominal
                  </p>

                  <p className="mt-0.5 text-[18px] font-bold text-white">
                    Rp {formatRupiah(selectedDonation.amount)}
                  </p>
                </div>

                <div className="mt-3 border-t border-white/10 pt-2.5">
                  <p className="text-[7px] uppercase tracking-[0.15em] font-semibold text-[#d7b66a]">
                    {SITE_DOMAIN} • {SITE_LOCATION}
                  </p>
                </div>
              </div>

              {/* DETAILS */}

              <div className="mt-3.5 border border-slate-200/80 bg-white overflow-hidden">
                <div className="divide-y divide-slate-100">
                  <div className="flex justify-between gap-4 px-3.5 py-2.5">
                    <span className="text-[9px] text-slate-400">
                      Status
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-[9px] font-bold ${
                        isSuccessful(selectedDonation.status)
                          ? 'text-emerald-600'
                          : isPending(selectedDonation.status)
                            ? 'text-[#a37c32]'
                            : 'text-slate-600'
                      }`}
                    >
                      {isSuccessful(selectedDonation.status) ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : isPending(selectedDonation.status) ? (
                        <Clock className="w-3 h-3" />
                      ) : (
                        <AlertCircle className="w-3 h-3" />
                      )}

                      {selectedDonation.status || 'Pending'}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4 px-3.5 py-2.5">
                    <span className="text-[9px] text-slate-400">
                      Metode Pembayaran
                    </span>

                    <span className="text-[9px] font-bold uppercase text-slate-700 text-right">
                      {selectedDonation.payment_method ||
                        selectedDonation.payment_provider ||
                        'QRIS'}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4 px-3.5 py-2.5">
                    <span className="text-[9px] text-slate-400">
                      Waktu Transaksi
                    </span>

                    <span className="text-[9px] font-semibold text-slate-700 text-right">
                      {selectedDonation.created_at
                        ? new Date(
                            selectedDonation.created_at
                          ).toLocaleString('id-ID')
                        : '-'}
                    </span>
                  </div>

                  {selectedDonation.paid_at && (
                    <div className="flex justify-between gap-4 px-3.5 py-2.5">
                      <span className="text-[9px] text-slate-400">
                        Waktu Pembayaran
                      </span>

                      <span className="text-[9px] font-semibold text-emerald-700 text-right">
                        {new Date(
                          selectedDonation.paid_at
                        ).toLocaleString('id-ID')}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-4 px-3.5 py-2.5">
                    <span className="text-[9px] text-slate-400">
                      Invoice ID
                    </span>

                    <span className="font-mono text-[8px] text-slate-600 text-right break-all">
                      {selectedDonation.invoice_id ||
                        selectedDonation.id}
                    </span>
                  </div>

                  {(selectedDonation.transaction_id ||
                    selectedDonation.casaku_transaction_id) && (
                    <div className="flex justify-between gap-4 px-3.5 py-2.5">
                      <span className="text-[9px] text-slate-400">
                        ID Transaksi
                      </span>

                      <span className="font-mono text-[8px] text-slate-600 text-right break-all">
                        {selectedDonation.transaction_id ||
                          selectedDonation.casaku_transaction_id}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* BUTTONS */}

              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    window.alert(
                      'Fitur unduh kuitansi PDF BMA segera hadir.'
                    )
                  }
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 text-[8px] uppercase tracking-wider transition flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Kuitansi
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        window.location.origin
                      );

                      window.alert(
                        `Tautan ${SITE_DOMAIN} berhasil disalin untuk dibagikan!`
                      );
                    } catch (error) {
                      console.error(
                        'Gagal menyalin tautan:',
                        error
                      );

                      window.alert(
                        'Tidak dapat menyalin tautan. Silakan salin alamat website secara manual.'
                      );
                    }
                  }}
                  className="bg-[#073f2e] hover:bg-[#052e21] text-white font-bold py-2.5 text-[8px] uppercase tracking-wider transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5" />
                  Bagikan
                </button>
              </div>

              {/* REFRESH STATUS FROM MODAL */}

              {isPending(selectedDonation.status) && (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={async () => {
                    await refreshPendingDonations();

                    // Ambil data terbaru dari Supabase setelah rekonsiliasi.
                    if (userId) {
                      try {
                        const latest = await loadDonations(userId);

                        const updated = latest.find(
                          (item) =>
                            item.id === selectedDonation.id
                        );

                        if (updated) {
                          setSelectedDonation(updated);
                        }
                      } catch (error) {
                        console.error(
                          'Gagal memperbarui detail transaksi:',
                          error
                        );
                      }
                    }
                  }}
                  className="mt-2 w-full border border-[#073f2e]/20 bg-[#f5f8f6] py-2.5 text-[8px] font-bold uppercase tracking-wider text-[#073f2e] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      refreshing ? 'animate-spin' : ''
                    }`}
                  />
                  Periksa Status Pembayaran
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
