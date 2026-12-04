// app/donasi-saya/page.tsx
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
  Heart,
  CheckCircle2,
  Clock,
  Search,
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
  'capture',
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
  invoice_id?: string;
  order_id?: string;
  orderId?: string;
  transaction_id?: string;
  casaku_transaction_id?: string;
  created_at?: string;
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
  return (Number.isFinite(amount) ? amount : 0).toLocaleString('id-ID');
}

function formatDate(value: unknown): string {
  if (!value) return '-';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getDonationIdentifier(donation: DonationRecord): string {
  return (
    donation.invoice_id ||
    donation.order_id ||
    donation.orderId ||
    donation.transaction_id ||
    donation.casaku_transaction_id ||
    ''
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

  const [activeTab, setActiveTab] = useState<'semua' | 'pending' | 'sukses'>('semua');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlama' | 'terbesar' | 'terkecil'>('terbaru');
  const [selectedDonation, setSelectedDonation] = useState<DonationRecord | null>(null);

  // Load Donations dari Supabase
  const loadDonations = useCallback(async (targetUserId: string, userEmail?: string) => {
    try {
      let query = supabase.from('donations').select('*');

      if (targetUserId) {
        query = query.or(`user_id.eq.${targetUserId}${userEmail ? `,donor_email.eq.${userEmail}` : ''}`);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) {
        const fallback = await supabase.from('donations').select('*').order('created_at', { ascending: false });
        if (fallback.error) throw fallback.error;
        const rows = (fallback.data || []) as DonationRecord[];
        setDonations(rows);
        return rows;
      }

      const rows = (data || []) as DonationRecord[];
      setDonations(rows);
      return rows;
    } catch (err) {
      console.error('Error loadDonations:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    let active = true;

    const fetchDashboardData = async () => {
      setLoading(true);
      setAuthError(null);

      try {
        const sessionResult = await supabase.auth.getSession();
        if (!active) return;

        if (sessionResult.error) throw sessionResult.error;

        const user = sessionResult.data.session?.user;
        if (!user) {
          setLoading(false);
          window.location.replace('/login?redirect=%2Fdonasi-saya');
          return;
        }

        setCurrentUser(user);
        setUserId(user.id);

        const [profileResult] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          loadDonations(user.id, user.email),
        ]);

        if (!active) return;

        if (profileResult.error || !profileResult.data) {
          setProfile({
            id: user.id,
            email: user.email,
            name: user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Dermawan BMA',
            created_at: user.created_at,
          });
        } else {
          setProfile(profileResult.data);
        }
      } catch (error: any) {
        console.error('DonasiSayaPage load error:', error);
        if (active) {
          setAuthError(error?.message || 'Terjadi gangguan saat memuat akun. Silakan coba lagi.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchDashboardData();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        window.location.replace('/login?redirect=%2Fdonasi-saya');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadDonations]);

  // Rekonsiliasi Status Transaksi Pending
  const refreshPendingDonations = useCallback(async () => {
    if (!userId || refreshing) return;

    const pendingDonations = donations.filter((d) => isPending(d.status) && Boolean(getDonationIdentifier(d)));

    if (pendingDonations.length === 0) {
      setRefreshMessage('Tidak ada transaksi pending untuk diperiksa.');
      return;
    }

    setRefreshing(true);
    setRefreshMessage('');

    try {
      await Promise.allSettled(
        pendingDonations.map(async (donation) => {
          const orderId = getDonationIdentifier(donation);
          if (!orderId) return;

          const response = await fetch(`${DONATION_STATUS_ENDPOINT}?orderId=${encodeURIComponent(orderId)}`, {
            method: 'GET',
            cache: 'no-store',
          });
          return response.json();
        })
      );

      await loadDonations(userId, currentUser?.email);
      setRefreshMessage('Status donasi berhasil diperbarui.');
    } catch (error: any) {
      setRefreshMessage(error?.message || 'Gagal memperbarui status.');
    } finally {
      setRefreshing(false);
    }
  }, [userId, currentUser, donations, refreshing, loadDonations]);

  const hasPendingTransactions = useMemo(() => {
    return donations.some((d) => isPending(d.status) && Boolean(getDonationIdentifier(d)));
  }, [donations]);

  useEffect(() => {
    if (!userId || !hasPendingTransactions) return;
    const intervalId = window.setInterval(() => {
      refreshPendingDonations();
    }, AUTO_REFRESH_INTERVAL);
    return () => window.clearInterval(intervalId);
  }, [userId, hasPendingTransactions, refreshPendingDonations]);

  const successfulDonations = useMemo(() => {
    return donations.filter((d) => isSuccessful(d.status));
  }, [donations]);

  const totalAmount = useMemo(() => {
    return successfulDonations.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  }, [successfulDonations]);

  const successfulDonationsCount = successfulDonations.length;
  const uniqueProgramsCount = new Set(donations.map((d) => getDonationTitle(d).trim()).filter(Boolean)).size;

  let donorBadge = { title: 'Sahabat Kebaikan', level: 'LEVEL 1', icon: '♡' };
  if (totalAmount > 2000000) {
    donorBadge = { title: 'Donatur Istimewa', level: 'LEVEL 3', icon: '✦' };
  } else if (totalAmount >= 500000) {
    donorBadge = { title: 'Donatur Peduli', level: 'LEVEL 2', icon: '◆' };
  }

  const filteredDonations = useMemo(() => {
    return donations
      .filter((donation) => {
        const status = normalizeStatus(donation.status);
        const title = getDonationTitle(donation).toLowerCase();
        const category = String(donation.category || '').toLowerCase();

        if (activeTab === 'pending' && !isPending(status)) return false;
        if (activeTab === 'sukses' && !isSuccessful(status)) return false;
        if (selectedCategory !== 'Semua' && category !== selectedCategory.toLowerCase()) return false;
        if (searchQuery.trim() && !title.includes(searchQuery.trim().toLowerCase())) return false;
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
  }, [donations, activeTab, selectedCategory, searchQuery, sortBy]);

  const memberSince = profile?.created_at ? new Date(profile.created_at).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : '2026';
  const displayName = profile?.name || profile?.full_name || currentUser?.user_metadata?.name || currentUser?.email?.split('@')[0] || 'Dermawan BMA';
  const avatar = profile?.avatar || profile?.avatar_url || currentUser?.user_metadata?.avatar_url || '';

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f8f6] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-[#073f2e] flex items-center justify-center shadow-lg">
            <RefreshCw className="w-4 h-4 text-white animate-spin" />
          </div>
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-400">Memuat riwayat donasi {SITE_SHORT_NAME}</p>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <main className="min-h-screen bg-[#f8f8f6] flex items-center justify-center px-4">
        <div className="w-full max-w-[420px] bg-white border border-slate-200 p-6 text-center shadow-sm">
          <AlertCircle className="w-8 h-8 text-[#a37c32] mx-auto" />
          <h1 className="mt-3 text-[15px] font-bold text-slate-800">Riwayat donasi belum dapat dimuat</h1>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">{authError}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 inline-flex items-center justify-center gap-2 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white">
            <RefreshCw className="w-3.5 h-3.5" /> Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f8f8f6] text-slate-900 pb-28 pt-2 flex justify-center">
      <div className="w-full max-w-[420px] space-y-3 px-0">
        
        {/* PREMIUM HEADER */}
        <section className="relative overflow-hidden bg-[#073f2e] shadow-[0_4px_20px_rgba(7,63,46,0.12)] border-y border-[#073f2e]/20">
          <div className="relative z-10 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {avatar ? (
                  <img src={avatar} alt={displayName} className="w-[58px] h-[58px] shrink-0 rounded-full object-cover border border-[#d7b66a]/50 shadow-xl" />
                ) : (
                  <div className="w-[58px] h-[58px] shrink-0 rounded-full bg-white/10 border border-[#d7b66a]/40 flex items-center justify-center text-white font-bold text-xl">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-[#d7b66a]">{SITE_SHORT_NAME} Donation Center</p>
                  <h1 className="mt-1 text-[16px] font-bold text-white truncate">{displayName}</h1>
                  <p className="mt-0.5 text-[9px] text-slate-200">Member sejak {memberSince}</p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 px-2.5 py-1.5">
                  <span className="text-[#d7b66a] text-[10px]">{donorBadge.icon}</span>
                  <span className="text-[8px] font-bold uppercase tracking-wider text-[#e6d19d]">{donorBadge.level}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-slate-300">Total Donasi Berhasil</p>
              <div className="mt-1.5 flex items-end justify-between gap-3">
                <p className="text-[24px] leading-none font-bold tracking-tight text-white">Rp {formatRupiah(totalAmount)}</p>
                <div className="flex items-center gap-1.5 text-[8px] text-[#d7b66a] font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3" /> Terverifikasi
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 border-t border-white/10 pt-3">
              <div>
                <p className="text-[8px] uppercase tracking-wider text-slate-300">Berhasil</p>
                <p className="mt-1 text-[14px] font-bold text-white">{successfulDonationsCount}x</p>
              </div>
              <div className="border-x border-white/10 px-3">
                <p className="text-[8px] uppercase tracking-wider text-slate-300">Program</p>
                <p className="mt-1 text-[14px] font-bold text-white">{uniqueProgramsCount}</p>
              </div>
              <div className="pl-3">
                <p className="text-[8px] uppercase tracking-wider text-slate-300">Transaksi</p>
                <p className="mt-1 text-[14px] font-bold text-white">{donations.length}</p>
              </div>
            </div>
          </div>
        </section>

        {/* SEARCH, FILTER, & REFRESH */}
        <section className="space-y-3 px-0">
          <div className="flex items-center justify-between px-1 gap-2">
            <div>
              <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-slate-400">Aktivitas Donasi</p>
              <h2 className="mt-0.5 text-[13px] font-bold text-slate-800">Riwayat Donasi</h2>
            </div>
            <button type="button" onClick={refreshPendingDonations} disabled={refreshing} className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-3 py-2 text-[8px] font-bold uppercase tracking-wider text-[#073f2e] hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Memeriksa' : 'Perbarui'}
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="text" placeholder="Cari program donasi..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full h-11 bg-white border border-slate-200/80 pl-10 pr-4 text-[10px] font-medium text-slate-800 outline-none focus:border-[#073f2e]" />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70">
            <button type="button" onClick={() => setActiveTab('semua')} className={`py-2 text-[9px] font-bold ${activeTab === 'semua' ? 'bg-white text-[#073f2e] shadow-sm' : 'text-slate-500'}`}>Semua ({donations.length})</button>
            <button type="button" onClick={() => setActiveTab('pending')} className={`py-2 text-[9px] font-bold ${activeTab === 'pending' ? 'bg-white text-[#a37c32] shadow-sm' : 'text-slate-500'}`}>Pending</button>
            <button type="button" onClick={() => setActiveTab('sukses')} className={`py-2 text-[9px] font-bold ${activeTab === 'sukses' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500'}`}>Berhasil</button>
          </div>
        </section>

        {/* TRANSACTION LIST */}
        {filteredDonations.length === 0 ? (
          <section className="bg-white border-y border-slate-200/70 p-8 text-center shadow-sm">
            <div className="w-12 h-12 bg-[#f7f2e7] border border-[#eadfca] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5 text-[#a37c32]" />
            </div>
            <h3 className="mt-4 text-[13px] font-bold text-slate-800">Belum ada riwayat donasi yang ditemukan</h3>
            <p className="mt-1 text-[9px] text-slate-400">Coba lakukan donasi baru atau pastikan Anda sudah login.</p>
            <Link className="mt-4 inline-flex items-center gap-2 bg-[#073f2e] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-white" href="/">
              Cari Program Donasi <ArrowRight className="w-3.5 h-3.5"/>
            </Link>
          </section>
        ) : (
          <section className="space-y-2">
            {filteredDonations.map((donation) => {
              const status = normalizeStatus(donation.status);
              const successful = isSuccessful(status);
              const pending = isPending(status);
              const title = getDonationTitle(donation);
              const date = formatDate(donation.created_at);
              const amount = formatRupiah(donation.amount);
              const invoiceId = getDonationIdentifier(donation) || '-';

              return (
                <div key={donation.id} onClick={() => setSelectedDonation(donation)} className="bg-white border border-slate-200/80 p-3.5 shadow-sm transition hover:border-[#073f2e]/40 cursor-pointer">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[8px] uppercase tracking-wider font-bold text-slate-400 truncate">{invoiceId}</p>
                      <h4 className="mt-1.5 text-[12px] font-bold text-slate-800 line-clamp-1">{title}</h4>
                      <p className="mt-1 text-[9px] text-slate-400">{date} • {donation.category || 'Sedekah'}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[12px] font-bold text-slate-900">Rp {amount}</p>
                      <div className="mt-1.5">
                        {successful ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[7px] font-bold uppercase tracking-wider text-emerald-700">Berhasil</span>
                        ) : pending ? (
                          <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2 py-0.5 text-[7px] font-bold uppercase tracking-wider text-amber-700">Pending</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 px-2 py-0.5 text-[7px] font-bold uppercase tracking-wider text-slate-600">{status}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* MODAL DETAIL */}
        {selectedDonation && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-[380px] bg-white border border-slate-200 shadow-xl overflow-hidden">
              <div className="bg-[#073f2e] p-4 text-white flex items-center justify-between">
                <div>
                  <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-[#d7b66a]">Detail Transaksi</p>
                  <h3 className="mt-0.5 text-[13px] font-bold truncate max-w-[280px]">{getDonationTitle(selectedDonation)}</h3>
                </div>
                <button type="button" onClick={() => setSelectedDonation(null)} className="w-7 h-7 bg-white/10 flex items-center justify-center">
                  <X className="w-4 h-4 text-white"/>
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Invoice ID</span>
                    <span className="font-mono font-bold text-slate-800">{getDonationIdentifier(selectedDonation)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200/60 pt-2">
                    <span className="text-slate-400">Status</span>
                    <span className="font-bold uppercase tracking-wider text-slate-800">{normalizeStatus(selectedDonation.status)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200/60 pt-2">
                    <span className="text-slate-400">Nominal</span>
                    <span className="font-bold text-slate-900">Rp {formatRupiah(selectedDonation.amount)}</span>
                  </div>
                </div>

                <button type="button" onClick={() => setSelectedDonation(null)} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 text-[9px] font-bold uppercase tracking-wider transition">
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}