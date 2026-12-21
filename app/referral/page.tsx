"use client";

import React, {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import ReferralQR from "@/components/ReferralQR";

import {
  ArrowLeft,
  Copy,
  Check,
  TrendingUp,
  Loader2,
  Search,
  Lock,
  Wallet,
  Users,
  ExternalLink,
  ChevronDown,
  Banknote,
  Clock3,
  History,
  Landmark,
  RefreshCw,
  Share2,
  ShieldCheck,
  XCircle,
  CircleDollarSign,
  HandCoins,
  X,
  Eye,
} from "lucide-react";

// ============================================================================
// TYPES
// ============================================================================

type Profile = {
  id?: string;
  name?: string;
  full_name?: string;
  phone?: string;
  whatsapp?: string;
  whatsapp_number?: string;
  phone_number?: string;
  bank_name?: string;
  account_name?: string;
  account_number?: string;
};

type Program = {
  _id?: string;
  title?: string;
  slug?: string;
};

type DonationHistory = {
  _id?: string;
  donorName?: string;
  amount?: number;
  programTitle?: string;
  createdAt?: string;
  paidAt?: string;
};

type WithdrawalStatus =
  | "pending"
  | "approved"
  | "paid"
  | "completed"
  | "rejected"
  | "cancelled";

type WithdrawalHistory = {
  _id?: string;
  amount?: number;
  status?: WithdrawalStatus;
  requestedAt?: string;
  processedAt?: string;
  paidAt?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  referenceNumber?: string;
  note?: string;
  adminNote?: string;
};

type FundraiserStats = {
  success?: boolean;
  verified?: boolean;
  referralCode?: string;
  hasActiveWithdrawal?: boolean;
  profile?: {
    name?: string;
    status?: string;
    feePaid?: number;
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
  };
  totalEarnings?: number;
  donationCount?: number;
  totalCommission?: number;
  totalWithdrawn?: number;
  pendingWithdrawal?: number;
  availableCommission?: number;
  commissionRate?: number;
  history?: DonationHistory[];
  withdrawals?: WithdrawalHistory[];
  withdrawalConfig?: {
    enabled?: boolean;
    minimum?: number;
    maximum?: number;
  };
};

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

// Isi NEXT_PUBLIC_SITE_URL (mis. https://www.bma.or.id) supaya link referral
// selalu memakai domain resmi, bukan domain preview Vercel / tanpa-www.
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");

const MIN_PHONE_DIGITS = 9;

const EMPTY_STATS: FundraiserStats = {
  totalEarnings: 0,
  donationCount: 0,
  history: [],
  withdrawals: [],
  totalCommission: 0,
  totalWithdrawn: 0,
  pendingWithdrawal: 0,
  availableCommission: 0,
};

function rupiah(value?: number | null) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

function cleanPhone(value?: string) {
  return String(value || "").replace(/[^0-9]/g, "");
}

// Urutan kolom sama dengan server (PHONE_KEYS).
function profilePhone(p?: Profile | null) {
  return (
    [p?.phone, p?.whatsapp, p?.whatsapp_number, p?.phone_number]
      .find((v) => typeof v === "string" && v.trim())
      ?.trim() ?? ""
  );
}

function maskAccount(value?: string) {
  const digits = String(value || "").replace(/\s/g, "");
  if (!digits) return "-";
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : digits;
}

function formatDate(value?: string) {
  if (!value) return "-";

  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "-";
  }
}

async function fetchJson(url: string, init?: RequestInit) {
  const res = await fetch(url, { cache: "no-store", ...init });
  const json: any = await res.json().catch(() => ({}));
  return { res, json };
}

function legacyCopy(text: string) {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function withdrawalStatus(status?: WithdrawalStatus) {
  switch (status) {
    case "paid":
    case "completed":
      return {
        label: "Sudah Dibayar",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
        Icon: Check,
      };
    case "approved":
      return {
        label: "Disetujui",
        className: "border-blue-200 bg-blue-50 text-blue-700",
        Icon: ShieldCheck,
      };
    case "rejected":
      return {
        label: "Ditolak",
        className: "border-red-200 bg-red-50 text-red-700",
        Icon: XCircle,
      };
    case "cancelled":
      return {
        label: "Dibatalkan",
        className: "border-slate-200 bg-slate-50 text-slate-600",
        Icon: X,
      };
    default:
      return {
        label: "Menunggu",
        className: "border-amber-200 bg-amber-50 text-amber-700",
        Icon: Clock3,
      };
  }
}

// ============================================================================
// PAGE
// ============================================================================

export default function ReferralPage() {
  // ---------------------------------------------------------------- state
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [stats, setStats] = useState<FundraiserStats | null>(null);
  const [statsError, setStatsError] = useState("");
  const [phoneConflict, setPhoneConflict] = useState("");
  const [allPrograms, setAllPrograms] = useState<Program[]>([]);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(false);

  const [selectedSlug, setSelectedSlug] = useState("");
  const [searchProgram, setSearchProgram] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeHistory, setActiveHistory] = useState<
    "donations" | "withdrawals"
  >("donations");

  const [referralViews, setReferralViews] = useState(0);
  const [referralViewsLoading, setReferralViewsLoading] = useState(false);

  const [showWithdrawalForm, setShowWithdrawalForm] = useState(false);
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [withdrawalNote, setWithdrawalNote] = useState("");
  const [withdrawalLoading, setWithdrawalLoading] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState("");
  const [withdrawalSuccess, setWithdrawalSuccess] = useState("");

  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statsRequest = useRef(0);
  const viewsRequest = useRef(0);

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  // ---------------------------------------------------------------- loaders

  const loadStats = useCallback(async () => {
    // Hanya respons dari request terbaru yang dipakai (hindari balapan data).
    const requestId = ++statsRequest.current;
    setStatsLoading(true);
    setStatsError("");

    try {
      // Identitas fundraiser dibaca server dari session Supabase.
      const { res, json } = await fetchJson("/api/fundraiser/stats");

      if (requestId !== statsRequest.current) return;

      if (res.ok && json.success) {
        setStats(json);
      } else {
        // Gagal: JANGAN timpa data lama dengan nol.
        setStatsError(json.message || "Data belum bisa dimuat.");
      }
    } catch (error) {
      if (requestId !== statsRequest.current) return;
      console.error("[REFERRAL] Stats error:", error);
      setStatsError("Periksa koneksi Anda lalu coba lagi.");
    } finally {
      if (requestId === statsRequest.current) setStatsLoading(false);
    }
  }, []);

  const loadReferralViews = useCallback(async (referralCode: string) => {
    const requestId = ++viewsRequest.current;

    if (!referralCode) {
      setReferralViews(0);
      return;
    }

    setReferralViewsLoading(true);

    try {
      const { res, json } = await fetchJson(
        `/api/views?type=referral&slug=${encodeURIComponent(
          referralCode
        )}&t=${Date.now()}`
      );

      if (requestId !== viewsRequest.current) return;

      setReferralViews(res.ok && json.success ? Number(json.views || 0) : 0);
    } catch (error) {
      if (requestId !== viewsRequest.current) return;
      console.error("[REFERRAL] Gagal mengambil referral views:", error);
      setReferralViews(0);
    } finally {
      if (requestId === viewsRequest.current) setReferralViewsLoading(false);
    }
  }, []);

  // Supabase profile -> /api/fundraiser/sync -> Sanity (_type = fundraiser).
  // Identitas diambil server dari session, bukan dikirim dari browser.
  const syncFundraiser = useCallback(async () => {
    try {
      const { res, json } = await fetchJson("/api/fundraiser/sync", {
        method: "POST",
      });

      // Nomor dipakai akun lain: jangan tampilkan link referral.
      setPhoneConflict(
        res.status === 409 && String(json.message || "").includes("akun lain")
          ? json.message
          : ""
      );

      if (!res.ok || !json.success) {
        console.warn("[REFERRAL] Fundraiser sync gagal:", json);
        return false;
      }

      return true;
    } catch (error) {
      console.error("[REFERRAL] Fundraiser sync error:", error);
      return false;
    }
  }, []);

  // ---------------------------------------------------------------- initial load

  useEffect(() => {
    let active = true;

    const loadPrograms = async () => {
      try {
        const { json } = await fetchJson(`/api/programs?t=${Date.now()}`);

        if (active && json.success && Array.isArray(json.data)) {
          setAllPrograms(json.data);
        }
      } catch (error) {
        console.error("[REFERRAL] Programs error:", error);
      }
    };

    const loadAccount = async () => {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError && authError.name !== "AuthSessionMissingError") {
          console.error("[REFERRAL] Auth error:", authError);
        }

        if (!active) return;

        setIsLoggedIn(Boolean(user));
        if (!user) return;

        const { data: prof, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("[REFERRAL] Profile error:", profileError);
        }

        if (!active) return;
        if (prof) setProfile(prof);

        if (cleanPhone(profilePhone(prof)).length >= MIN_PHONE_DIGITS) {
          await syncFundraiser();
          if (active) await loadStats();
        } else {
          setStats(EMPTY_STATS);
        }
      } catch (error) {
        console.error("[REFERRAL] Load error:", error);
      }
    };

    // Program & akun dimuat paralel agar halaman lebih cepat tampil.
    (async () => {
      await Promise.all([loadPrograms(), loadAccount()]);
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [supabase, loadStats, syncFundraiser]);

  // ---------------------------------------------------------------- derived values

  const phone = profilePhone(profile);
  const cleanedPhone = cleanPhone(phone);
  const hasPhone = cleanedPhone.length >= MIN_PHONE_DIGITS;

  const baseUrl =
    SITE_URL || (typeof window !== "undefined" ? window.location.origin : "");

  useEffect(()=>{
    if(!isLoggedIn || !hasPhone)return;
    const refresh=()=>{if(!document.hidden)void loadStats();};
    document.addEventListener('visibilitychange',refresh);
    const timer=window.setInterval(refresh,stats?.verified===false?60000:180000);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[isLoggedIn,hasPhone,loadStats,stats?.verified]);

  const referralCode = stats?.referralCode ?? "";
  const defaultReferralLink = referralCode ? `${baseUrl}/?ref=${referralCode}` : "";

  useEffect(() => {
    void loadReferralViews(referralCode);
  }, [referralCode, loadReferralViews]);

  const programs = useMemo(
    () => allPrograms.filter((program) => program.slug),
    [allPrograms]
  );

  const selectedProgram = programs.find(
    (program) => program.slug === selectedSlug
  );

  // Campaign terpilih tetap ada di dropdown walau tidak cocok dengan pencarian.
  const filteredPrograms = useMemo(() => {
    const query = searchProgram.trim().toLowerCase();
    const list = query
      ? programs.filter((program) =>
          (program.title || "").toLowerCase().includes(query)
        )
      : programs;

    return selectedProgram && !list.includes(selectedProgram)
      ? [selectedProgram, ...list]
      : list;
  }, [programs, searchProgram, selectedProgram]);

  const affiliateUrl = selectedProgram && referralCode
    ? `${baseUrl}/campaign/${encodeURIComponent(
        selectedProgram.slug!
      )}?ref=${referralCode}`
    : "";

  const totalEarnings = Number(stats?.totalEarnings || 0);
  const donationCount = Number(stats?.donationCount || 0);

  const hasRate = typeof stats?.commissionRate === "number";
  const commissionRate = hasRate ? Number(stats!.commissionRate) : 0.1;

  // Mendukung API baru; fallback ke 10% bila API lama.
  const totalCommission = Number(
    stats?.totalCommission ?? Math.round(totalEarnings * commissionRate)
  );

  // Mendukung feePaid lama.
  const totalWithdrawn = Number(
    stats?.totalWithdrawn ?? stats?.profile?.feePaid ?? 0
  );

  const pendingWithdrawal = Number(stats?.pendingWithdrawal ?? 0);

  const availableCommission = Math.max(
    0,
    Number(
      stats?.availableCommission ??
        totalCommission - totalWithdrawn - pendingWithdrawal
    )
  );

  const rawWithdrawals = stats?.withdrawals;
  const withdrawals = Array.isArray(rawWithdrawals) ? rawWithdrawals : [];

  const rawHistory = stats?.history;
  const donationHistory = Array.isArray(rawHistory) ? rawHistory : [];

  const withdrawalConfig = stats?.withdrawalConfig;
  const withdrawalEnabled = withdrawalConfig?.enabled !== false;
  const minWithdraw = Number(withdrawalConfig?.minimum || 0);
  const maxWithdraw = Number(withdrawalConfig?.maximum || 0);
  const maxWithdrawable =
    maxWithdraw > 0
      ? Math.min(maxWithdraw, availableCommission)
      : availableCommission;

  const bankName = stats?.profile?.bankName || profile?.bank_name || "";
  const accountName =
    stats?.profile?.accountName || profile?.account_name || "";
  const accountNumber =
    stats?.profile?.accountNumber || profile?.account_number || "";
  const hasBank = Boolean(bankName && accountName && accountNumber);

  const accountBlocked = ["rejected", "blocked", "inactive", "suspended"].includes(
    String(stats?.profile?.status || "").toLowerCase()
  );

  const withdrawBlockedReason = !withdrawalEnabled
    ? "Penarikan sedang dinonaktifkan sementara."
    : accountBlocked
    ? "Akun fundraiser sedang tidak aktif."
    : stats?.verified === false
    ? "Nomor WhatsApp belum diverifikasi. Hubungi admin sebelum penarikan pertama."
    : stats?.hasActiveWithdrawal
    ? "Masih ada pengajuan penarikan yang diproses."
    : availableCommission <= 0
    ? "Belum ada saldo komisi yang bisa ditarik."
    : minWithdraw > 0 && availableCommission < minWithdraw
    ? `Saldo belum mencapai minimal penarikan ${rupiah(minWithdraw)}.`
    : "";

  const amountPreview = Number(withdrawalAmount || 0);

  // ---------------------------------------------------------------- actions

  const handleRefresh = async () => {
    if (!hasPhone || statsLoading) return;

    await syncFundraiser();
    await Promise.all([loadStats(), loadReferralViews(referralCode)]);
  };

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;

    let ok = false;

    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopy(text);
    }

    if (!ok) return;

    setCopiedKey(key);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleWhatsAppShare = (url: string, title?: string) => {
    if (!url) return;

    const text = [
      title
        ? `Mari ikut mendukung program "${title}".`
        : "Mari ikut mendukung program kebaikan ini.",
      "",
      url,
    ].join("\n");

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleWithdrawal = async (event: FormEvent) => {
    event.preventDefault();
    if (withdrawalLoading) return;
    if (withdrawBlockedReason) {
      setWithdrawalError(withdrawBlockedReason);
      return;
    }

    setWithdrawalError("");
    setWithdrawalSuccess("");

    const amount = Number(withdrawalAmount.replace(/[^0-9]/g, ""));

    if (!amount || amount <= 0) {
      setWithdrawalError("Masukkan nominal penarikan yang benar.");
      return;
    }

    if (!hasBank) {
      setWithdrawalError(
        "Lengkapi data rekening bank di pengaturan terlebih dahulu."
      );
      return;
    }

    if (minWithdraw > 0 && amount < minWithdraw) {
      setWithdrawalError(`Minimal penarikan ${rupiah(minWithdraw)}.`);
      return;
    }

    if (maxWithdraw > 0 && amount > maxWithdraw) {
      setWithdrawalError(`Maksimal penarikan ${rupiah(maxWithdraw)}.`);
      return;
    }

    if (amount > availableCommission) {
      setWithdrawalError("Nominal penarikan melebihi saldo komisi tersedia.");
      return;
    }

    setWithdrawalLoading(true);

    try {
      const { res, json } = await fetchJson("/api/fundraiser/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Phone sengaja tidak dikirim; API membaca identitas dari session.
        body: JSON.stringify({
          amount,
          note: withdrawalNote.trim().slice(0, 200),
        }),
      });

      if (!res.ok || !json.success) {
        setWithdrawalError(json.message || "Pengajuan penarikan gagal.");
        await loadStats();
        return;
      }

      setWithdrawalSuccess(
        json.message || "Pengajuan penarikan berhasil dikirim."
      );
      setWithdrawalAmount("");
      setWithdrawalNote("");

      await loadStats();
      setActiveHistory("withdrawals");
    } catch (error) {
      console.error("[REFERRAL] Withdraw error:", error);
      setWithdrawalError(
        "Terjadi gangguan saat mengirim pengajuan penarikan."
      );
    } finally {
      setWithdrawalLoading(false);
    }
  };

  // ---------------------------------------------------------------- loading

  if (loading) {
    return (
      <main className="min-h-screen w-full bg-[#f7f8fa]">
        <div className="mx-auto flex min-h-screen w-full max-w-md items-center justify-center px-3">
          <div className="flex flex-col items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0b2742] shadow-lg">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
            </div>

            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
              Memuat pusat fundraiser
            </span>
          </div>
        </div>
      </main>
    );
  }

  // ---------------------------------------------------------------- output

  return (
    <main className="min-h-screen w-full bg-[#f7f8fa] pb-28 text-slate-900">
      <div className="mx-auto w-full max-w-md space-y-3 px-3 pt-3">
        {/* HEADER */}
        <header className="flex w-full items-center justify-between gap-3 bg-white px-3 py-3 shadow-sm">
          <Link
            href="/akun"
            aria-label="Kembali ke akun"
            className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200/70 bg-white transition hover:border-slate-300"
          >
            <ArrowLeft className="h-[17px] w-[17px] text-slate-600 transition group-hover:-translate-x-0.5" />
          </Link>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Fundraiser Center
            </p>

            <h1 className="truncate text-[15px] font-bold tracking-tight text-[#102a43]">
              Afiliasi & Komisi
            </h1>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={statsLoading || !hasPhone}
            aria-label="Muat ulang data"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#102a43] shadow-sm disabled:opacity-50"
          >
            <RefreshCw
              className={`h-[16px] w-[16px] text-[#d8b76a] ${
                statsLoading ? "animate-spin" : ""
              }`}
            />
          </button>
        </header>

        {/* HERO */}
        <section className="relative w-full overflow-hidden bg-[#102a43] p-5 shadow-sm">
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-8 -top-12 h-32 w-32 rounded-full border border-[#d8b76a]/20" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d8b76a]" />
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8d7aa]">
                Fundraiser bma.or.id
              </span>
            </div>

            <h2 className="mt-5 text-[22px] font-bold leading-[1.2] tracking-tight text-white">
              Sebarkan Kebaikan.
              <br />
              Pantau Hasilnya.
            </h2>

            <p className="mt-3 max-w-[300px] text-[11px] leading-[1.8] text-slate-300">
              Bagikan campaign melalui link referral Anda, pantau donasi dan
              kelola pencairan komisi secara transparan.
            </p>
          </div>
        </section>

        {phoneConflict ? (
          <InlineAlert tone="error">{phoneConflict}</InlineAlert>
        ) : !hasPhone ? (
          /* LOCKED */
          <section className="w-full border border-slate-200/70 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#f0dfb5] bg-[#fff8e8]">
              <Lock className="h-6 w-6 text-[#b4862c]" />
            </div>

            <h2 className="mt-4 text-[14px] font-bold text-[#102a43]">
              {isLoggedIn ? "Aktivasi Fundraiser Diperlukan" : "Masuk Diperlukan"}
            </h2>

            <p className="mx-auto mt-2 max-w-[280px] text-[11px] leading-[1.7] text-slate-500">
              {isLoggedIn
                ? "Lengkapi nomor WhatsApp untuk mengaktifkan link fundraiser pribadi."
                : "Masuk ke akun Anda untuk mengaktifkan dan mengelola link fundraiser."}
            </p>

            <Link
              href={isLoggedIn ? "/pengaturan" : "/akun"}
              className="mt-5 inline-flex items-center justify-center bg-[#102a43] px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-white"
            >
              {isLoggedIn ? "Lengkapi Sekarang" : "Masuk Sekarang"}
            </Link>
          </section>
        ) : (
          <>
            {/* PERFORMANCE */}
            {!stats && statsLoading ? (
              <section className="w-full border border-slate-200/70 bg-white p-6 text-center shadow-sm">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#102a43]" />
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                  Mengambil performa
                </p>
              </section>
            ) : !stats && statsError ? (
              <section className="w-full border border-slate-200/70 bg-white p-6 text-center shadow-sm">
                <p className="text-[12px] font-bold text-[#102a43]">
                  Data belum bisa dimuat
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {statsError}
                </p>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="mt-4 bg-[#102a43] px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-white"
                >
                  Coba Lagi
                </button>
              </section>
            ) : (
              <div
                className={`space-y-3 transition-opacity ${
                  statsLoading ? "opacity-60" : ""
                }`}
              >
                {statsError && (
                  <InlineAlert tone="warning">
                    Gagal memperbarui data, menampilkan data terakhir.{" "}
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="font-bold underline"
                    >
                      Coba lagi
                    </button>
                  </InlineAlert>
                )}

                {/* SUMMARY */}
                <section className="grid grid-cols-2 gap-2">
                  <MiniStat
                    icon={<Wallet className="h-4 w-4" />}
                    label="Dana Dihimpun"
                    value={rupiah(totalEarnings)}
                  />
                  <MiniStat
                    icon={<Users className="h-4 w-4" />}
                    label="Donasi Sukses"
                    value={String(donationCount)}
                  />
                  <MiniStat
                    icon={<CircleDollarSign className="h-4 w-4" />}
                    label="Total Komisi"
                    value={rupiah(totalCommission)}
                  />
                  <MiniStat
                    icon={<Banknote className="h-4 w-4" />}
                    label="Sudah Dicairkan"
                    value={rupiah(totalWithdrawn)}
                  />
                  <MiniStat
                    className="col-span-2"
                    icon={<Eye className="h-4 w-4" />}
                    label="Views Referral"
                    value={
                      referralViewsLoading
                        ? "..."
                        : Number(referralViews || 0).toLocaleString("id-ID")
                    }
                  />
                </section>

                {/* AVAILABLE BALANCE */}
                <section className="overflow-hidden border border-[#e9e3d4] bg-[#f8f7f3] shadow-sm">
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9b7528]">
                          Saldo Komisi
                        </p>

                        <p className="mt-2 text-[24px] font-black tracking-tight text-[#102a43]">
                          {rupiah(availableCommission)}
                        </p>

                        {typeof stats?.verified==="boolean" && <span role="status" className={stats.verified?"mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900":"mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950"}>
                          {stats.verified?"✓ WhatsApp terverifikasi":"WhatsApp belum terverifikasi"}
                        </span>}
                        {pendingWithdrawal > 0 && (
                          <p className="mt-1.5 text-[10px] font-medium text-amber-700">
                            {rupiah(pendingWithdrawal)} sedang diproses
                          </p>
                        )}
                      </div>

                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#9b7528] shadow-sm">
                        <HandCoins className="h-5 w-5" />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(withdrawBlockedReason)}
                      onClick={() => {
                        setShowWithdrawalForm((prev) => !prev);
                        setWithdrawalError("");
                        setWithdrawalSuccess("");
                      }}
                      className="mt-4 flex w-full items-center justify-center gap-2 bg-[#102a43] px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      <Landmark className="h-4 w-4" />
                      Ajukan Penarikan
                    </button>

                    {withdrawBlockedReason && (
                      <p className="mt-2 text-center text-[10px] text-slate-500">
                        {withdrawBlockedReason}
                      </p>
                    )}
                  </div>

                  {/* WITHDRAW FORM */}
                  {showWithdrawalForm && (
                    <form
                      onSubmit={handleWithdrawal}
                      className="border-t border-[#e9e3d4] bg-white p-4"
                    >
                      <div className="mb-4 border border-slate-200 bg-[#f7f8fa] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Dicairkan ke
                        </p>

                        {hasBank ? (
                          <p className="mt-1 text-[11px] font-semibold text-slate-700">
                            {bankName} {maskAccount(accountNumber)}
                            {accountName ? ` a.n. ${accountName}` : ""}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Data rekening belum lengkap.{" "}
                            <Link
                              href="/pengaturan"
                              className="font-bold underline"
                            >
                              Lengkapi di pengaturan
                            </Link>
                          </p>
                        )}
                      </div>

                      <label
                        htmlFor="withdraw-amount"
                        className="text-[10px] font-bold uppercase tracking-wider text-slate-400"
                      >
                        Nominal Penarikan
                      </label>

                      <input
                        id="withdraw-amount"
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        placeholder="Contoh: 100000"
                        value={withdrawalAmount}
                        onChange={(event) =>
                          setWithdrawalAmount(
                            event.target.value.replace(/[^0-9]/g, "")
                          )
                        }
                        className="mt-2 w-full border border-slate-200 bg-[#f7f8fa] px-3.5 py-3 text-[12px] font-bold text-slate-700 outline-none focus:border-[#9b7528]"
                      />

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span>
                          {amountPreview > 0 ? rupiah(amountPreview) : ""}
                          {minWithdraw > 0 &&
                            `${amountPreview > 0 ? " · " : ""}Min ${rupiah(
                              minWithdraw
                            )}`}
                          {maxWithdraw > 0 && ` · Maks ${rupiah(maxWithdraw)}`}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            setWithdrawalAmount(String(maxWithdrawable))
                          }
                          className="shrink-0 font-bold text-[#9b7528] underline"
                        >
                          Tarik semua
                        </button>
                      </div>

                      <label
                        htmlFor="withdraw-note"
                        className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                      >
                        Catatan
                      </label>

                      <textarea
                        id="withdraw-note"
                        rows={3}
                        maxLength={200}
                        placeholder="Opsional"
                        value={withdrawalNote}
                        onChange={(event) =>
                          setWithdrawalNote(event.target.value)
                        }
                        className="mt-2 w-full resize-none border border-slate-200 bg-[#f7f8fa] px-3.5 py-3 text-[11px] text-slate-700 outline-none focus:border-[#9b7528]"
                      />

                      {withdrawalError && (
                        <div className="mt-3">
                          <InlineAlert tone="error">
                            {withdrawalError}
                          </InlineAlert>
                        </div>
                      )}

                      {withdrawalSuccess && (
                        <div className="mt-3">
                          <InlineAlert tone="success">
                            {withdrawalSuccess}
                          </InlineAlert>
                        </div>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setShowWithdrawalForm(false)}
                          className="border border-slate-200 bg-white px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500"
                        >
                          Batal
                        </button>

                        <button
                          type="submit"
                          disabled={withdrawalLoading || Boolean(withdrawBlockedReason) || !hasBank}
                          className="flex items-center justify-center gap-2 bg-[#9b7528] px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-white disabled:opacity-50"
                        >
                          {withdrawalLoading ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Mengirim
                            </>
                          ) : (
                            <>
                              <Banknote className="h-3.5 w-3.5" />
                              Kirim
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              </div>
            )}

            {/* REFERRAL TOOLS */}
            <section className="w-full border border-slate-200/70 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                    Referral Tools
                  </p>

                  <h2 className="mt-1 text-[14px] font-bold text-[#102a43]">
                    Tautan Fundraiser
                  </h2>
                </div>

                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f3f6f8]">
                  <ExternalLink className="h-4 w-4 text-[#102a43]" />
                </div>
              </div>

              <div className="p-4">
                {/* GENERAL */}
                <label
                  htmlFor="general-link"
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-400"
                >
                  Tautan Umum
                </label>

                <div className="mt-2 flex items-center border border-slate-200 bg-[#f7f8fa]">
                  <input
                    id="general-link"
                    type="text"
                    readOnly
                    value={defaultReferralLink}
                    className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-[11px] text-slate-600 outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => handleCopy(defaultReferralLink, "general")}
                    className={`flex shrink-0 items-center gap-1.5 px-3.5 py-3 text-[10px] font-bold text-white ${
                      copiedKey === "general" ? "bg-emerald-600" : "bg-[#102a43]"
                    }`}
                  >
                    {copiedKey === "general" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === "general" ? "Tersalin" : "Salin"}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(defaultReferralLink)}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 bg-emerald-600 px-3 py-3 text-[10px] font-bold text-white"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Bagikan ke WhatsApp
                </button>

                {/* CAMPAIGN */}
                <div className="mt-5 border-t border-slate-100 pt-5">
                  <label
                    htmlFor="campaign-search"
                    className="text-[10px] font-bold uppercase tracking-wider text-slate-400"
                  >
                    Campaign Spesifik
                  </label>

                  <div className="relative mt-2">
                    <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />

                    <input
                      id="campaign-search"
                      type="search"
                      placeholder="Cari campaign..."
                      value={searchProgram}
                      onChange={(event) => setSearchProgram(event.target.value)}
                      className="w-full border border-slate-200 bg-[#f7f8fa] py-3 pl-10 pr-3 text-[11px] font-medium text-slate-700 outline-none focus:border-[#9b7528]"
                    />
                  </div>

                  <div className="relative mt-2">
                    <select
                      aria-label="Pilih campaign"
                      value={selectedSlug}
                      onChange={(event) => {
                        setSelectedSlug(event.target.value);
                        setCopiedKey(null);
                      }}
                      className="w-full appearance-none border border-slate-200 bg-[#f7f8fa] px-3.5 py-3 pr-10 text-[11px] font-semibold text-slate-700 outline-none focus:border-[#9b7528]"
                    >
                      <option value="">
                        Pilih dari {filteredPrograms.length} campaign
                      </option>

                      {filteredPrograms.map((program) => (
                        <option
                          key={program._id ?? program.slug}
                          value={program.slug}
                        >
                          {program.title}
                        </option>
                      ))}
                    </select>

                    <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  </div>

                  {affiliateUrl && (
                    <div className="mt-3 border border-[#eee9dc] bg-[#f8f7f3]">
                      <div className="p-3">
                        <p className="break-all font-mono text-[10px] leading-relaxed text-slate-500">
                          {affiliateUrl}
                        </p>
                      </div>

                      <ReferralQR url={affiliateUrl} />
                      <div className="grid grid-cols-2 border-t border-[#eee9dc]">
                        <button
                          type="button"
                          onClick={() => handleCopy(affiliateUrl, "campaign")}
                          className="flex items-center justify-center gap-1.5 border-r border-[#eee9dc] bg-white px-3 py-3 text-[10px] font-bold text-[#102a43]"
                        >
                          {copiedKey === "campaign" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === "campaign" ? "Tersalin" : "Salin"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleWhatsAppShare(
                              affiliateUrl,
                              selectedProgram?.title
                            )
                          }
                          className="flex items-center justify-center gap-1.5 bg-emerald-600 px-3 py-3 text-[10px] font-bold text-white"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          WhatsApp
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* HISTORY */}
            <section className="w-full overflow-hidden border border-slate-200/70 bg-white shadow-sm">
              <div role="tablist" className="grid grid-cols-2 border-b border-slate-100">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeHistory === "donations"}
                  onClick={() => setActiveHistory("donations")}
                  className={`flex items-center justify-center gap-2 py-3.5 text-[10px] font-bold uppercase tracking-wider ${
                    activeHistory === "donations"
                      ? "border-b-2 border-[#102a43] bg-slate-50 text-[#102a43]"
                      : "text-slate-400"
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Donasi
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeHistory === "withdrawals"}
                  onClick={() => setActiveHistory("withdrawals")}
                  className={`flex items-center justify-center gap-2 py-3.5 text-[10px] font-bold uppercase tracking-wider ${
                    activeHistory === "withdrawals"
                      ? "border-b-2 border-[#9b7528] bg-[#fbfaf6] text-[#9b7528]"
                      : "text-slate-400"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Penarikan
                  {withdrawals.length > 0 && (
                    <span className="rounded-full bg-[#f0e6cf] px-1.5 py-0.5 text-[10px]">
                      {withdrawals.length}
                    </span>
                  )}
                </button>
              </div>

              {activeHistory === "donations" ? (
                donationHistory.length > 0 ? (
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {donationHistory.map((item, index) => (
                      <div
                        key={item._id ?? index}
                        className="flex items-center gap-3 px-4 py-4"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                          <Check className="h-4 w-4 text-emerald-600" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold text-slate-800">
                            {item.donorName || "Hamba Allah"}
                          </p>

                          <p className="mt-1 truncate text-[10px] text-slate-400">
                            {item.programTitle || "Sedekah Umum"}
                          </p>

                          {(item.paidAt || item.createdAt) && (
                            <p className="mt-1 text-[10px] text-slate-400">
                              {formatDate(item.paidAt || item.createdAt)}
                            </p>
                          )}
                        </div>

                        <p className="shrink-0 text-[11px] font-bold text-emerald-600">
                          +{rupiah(item.amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyHistory
                    icon={<Wallet className="h-5 w-5" />}
                    title="Belum ada donasi"
                    description="Donasi dari tautan fundraiser Anda akan muncul di sini."
                  />
                )
              ) : withdrawals.length > 0 ? (
                <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
                  {withdrawals.map((item, index) => {
                    const status = withdrawalStatus(item.status);
                    const StatusIcon = status.Icon;

                    return (
                      <div key={item._id ?? index} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[14px] font-black text-[#102a43]">
                              {rupiah(item.amount)}
                            </p>

                            <p className="mt-1 text-[10px] text-slate-400">
                              {formatDate(item.requestedAt)}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${status.className}`}
                          >
                            <StatusIcon className="h-3 w-3" />
                            {status.label}
                          </span>
                        </div>

                        {(item.bankName ||
                          item.accountNumber ||
                          item.referenceNumber ||
                          item.adminNote ||
                          item.paidAt) && (
                          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[10px] text-slate-500">
                            {(item.bankName || item.accountNumber) && (
                              <p>
                                Rekening:{" "}
                                <strong className="text-slate-700">
                                  {item.bankName || "-"}{" "}
                                  {maskAccount(item.accountNumber)}
                                </strong>
                              </p>
                            )}

                            {item.paidAt && (
                              <p>
                                Dibayar:{" "}
                                <strong className="text-slate-700">
                                  {formatDate(item.paidAt)}
                                </strong>
                              </p>
                            )}

                            {item.referenceNumber && (
                              <p>
                                Referensi:{" "}
                                <strong className="font-mono text-slate-700">
                                  {item.referenceNumber}
                                </strong>
                              </p>
                            )}

                            {item.adminNote && (
                              <p>Keterangan: {item.adminNote}</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyHistory
                  icon={<Landmark className="h-5 w-5" />}
                  title="Belum ada penarikan"
                  description="Pengajuan dan riwayat pencairan komisi akan muncul di sini."
                />
              )}
            </section>

            {/* FOOTNOTE */}
            <div className="px-4 pb-2 pt-1 text-center">
              <p className="text-[10px] leading-relaxed text-slate-400">
                Komisi
                {hasRate ? ` ${Math.round(commissionRate * 100)}%` : ""}{" "}
                dihitung dari donasi sukses yang masuk melalui tautan
                fundraiser Anda.
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

// ============================================================================
// SMALL COMPONENTS
// ============================================================================

function MiniStat({
  icon,
  label,
  value,
  className = "",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div
      className={`border border-slate-200/70 bg-white p-4 shadow-sm ${className}`}
    >
      <div className="flex items-center gap-2 text-slate-400">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-wider">
          {label}
        </span>
      </div>

      <p className="mt-3 break-words text-[15px] font-black tracking-tight text-[#102a43]">
        {value}
      </p>
    </div>
  );
}

function InlineAlert({
  tone,
  children,
}: {
  tone: "error" | "success" | "warning";
  children: React.ReactNode;
}) {
  const styles = {
    error: "border-red-200 bg-red-50 text-red-700",
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    warning: "border-amber-200 bg-amber-50 text-amber-700",
  };

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`border px-3 py-2.5 text-[11px] font-medium ${styles[tone]}`}
    >
      {children}
    </div>
  );
}

function EmptyHistory({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="px-5 py-10 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-slate-300">
        {icon}
      </div>

      <p className="mt-3 text-[11px] font-semibold text-slate-500">{title}</p>

      <p className="mx-auto mt-1 max-w-[250px] text-[10px] leading-relaxed text-slate-400">
        {description}
      </p>
    </div>
  );
}
