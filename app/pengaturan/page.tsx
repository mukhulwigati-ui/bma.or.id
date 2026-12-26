// app/pengaturan/page.tsx
'use client';

import React, {
  useEffect,
  useRef,
  useMemo,
  useState,
} from 'react';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { normalizePhone } from '@/lib/fundraiser/core';
import { ensureProfile, getCurrentUser, loginUrl } from '@/lib/member';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  UserRound,
  Mail,
  Phone,
  Save,
  Sparkles,
} from 'lucide-react';

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';
const SITE_LOCATION = 'Jepara';

const PHONE_CHANGE_WARNING =
  'Mengganti nomor dapat membuat riwayat komisi nomor lama tidak tampil dan perlu verifikasi ulang.';

export default function PengaturanPage() {
  const [profile, setProfile] =
    useState<any>(null);

  const [name, setName] =
    useState('');

  const [phone, setPhone] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [needPhoneConfirm, setNeedPhoneConfirm] = useState(false);

  const [nickname, setNickname] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loadError, setLoadError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  // ============================================================
  // LOAD PROFILE
  // ============================================================
  useEffect(() => {
    let active = true;
    let loaded = false;

    (async () => {
      try {
        const user = await getCurrentUser(supabase);
        if (!user) {
          router.replace(loginUrl('/pengaturan'));
          return;
        }

        const data = await ensureProfile(supabase, user);
        if (!active) return;

        setProfile({ ...data, email: data.email || user.email });
        setName(data.name || data.full_name || '');
        setPhone(data.phone || '');
        setNickname(data.nickname || '');
        setBankName(data.bank_name || '');
        setAccountName(data.account_name || '');
        setAccountNumber(data.account_number || '');
        setLoading(false);
        loaded = true;

        if (data.phone) {
          try {
            const stats = await fetch('/api/fundraiser/stats', { cache: 'no-store' }).then((r) => r.json());
            if (active) setReferralCode(stats?.referralCode || '');
          } catch (e) {
            // Gagal ambil kode referral tidak boleh menggagalkan halaman.
            console.error('Gagal memuat kode referral:', e);
          }
        }
      } catch (error) {
        console.error('Gagal memuat profil:', error);
        if (active) {
          // Jika profil gagal dimuat, form tidak ditampilkan agar data lama tidak tertimpa.
          if (!loaded) setLoadError('Profil belum bisa dimuat.');
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [supabase, router]);

  // ============================================================
  // SAVE PROFILE
  // ============================================================
  const save = async (phoneConfirmed: boolean) => {
    setSaving(true);
    setMessage('');
    setErrorMessage('');
    if (timer.current) clearTimeout(timer.current);

    try {
      const user = await getCurrentUser(supabase);
      if (!user) {
        throw new Error('Sesi login telah berakhir. Silakan masuk kembali.');
      }

      const cleanPhone = phone.replace(/[^0-9]/g, '');
      if (!name.trim()) throw new Error('Nama lengkap wajib diisi.');
      if (cleanPhone && !normalizePhone(cleanPhone).valid) {
        throw new Error('Nomor WhatsApp tidak valid.');
      }

      const bank = [bankName.trim(), accountName.trim(), accountNumber.trim()];
      if (bank.some(Boolean) && !bank.every(Boolean)) {
        throw new Error('Lengkapi ketiga data rekening, atau kosongkan semuanya.');
      }

      // Konfirmasi ganti nomor ditampilkan di halaman (bukan window.confirm),
      // karena confirm() sering diblokir di browser dalam aplikasi/WebView
      // sehingga tombol simpan terlihat "tidak bereaksi".
      if (profile?.phone && !phoneConfirmed) {
        const oldNumber = normalizePhone(profile.phone).international || profile.phone;
        const newNumber = cleanPhone ? normalizePhone(cleanPhone).international || cleanPhone : '';
        if (oldNumber !== newNumber) {
          setNeedPhoneConfirm(true);
          return;
        }
      }
      setNeedPhoneConfirm(false);

      const values = {
        name: name.trim(),
        phone: cleanPhone,
        nickname: nickname.trim(),
        bank_name: bank[0],
        account_name: bank[1],
        account_number: bank[2],
      };

      // UPDATE lebih aman daripada UPSERT: upsert butuh izin INSERT *dan* UPDATE (RLS),
      // sedangkan profil sudah dibuat oleh ensureProfile saat halaman dimuat.
      const { data: updated, error: updateError } = await supabase
        .from('profiles')
        .update(values)
        .eq('id', user.id)
        .select('id');

      if (updateError) throw updateError;

      if (!updated || updated.length === 0) {
        // Tidak ada baris yang terubah: profil belum ada, atau RLS menolak update.
        const { error: insertError } = await supabase
          .from('profiles')
          .insert({ id: user.id, email: user.email, ...values });
        if (insertError) throw insertError;
      }

      setPhone(cleanPhone);
      setProfile((prev: any) => ({ ...prev, ...values }));

      let warning = '';
      if (cleanPhone) {
        try {
          const res = await fetch('/api/fundraiser/sync', { method: 'POST' });
          const sync = await res.json().catch(() => ({}));
          if (res.ok) setReferralCode(sync.referralCode || referralCode);
          else warning = ` Akun fundraiser belum tersinkron: ${sync.message || 'coba lagi nanti.'}`;
        } catch {
          warning = ' Akun fundraiser belum tersinkron: koneksi bermasalah, coba lagi nanti.';
        }
      }

      setMessage(`Pengaturan akun berhasil disimpan.${warning}`);
      if (!warning) timer.current = setTimeout(() => setMessage(''), 3000);
    } catch (err: any) {
      console.error('Gagal menyimpan profil:', err);
      const detail = [err?.message, err?.details, err?.hint].filter(Boolean).join(' — ');
      setErrorMessage(`Gagal menyimpan: ${detail || 'Terjadi kesalahan.'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    save(false);
  };

  // ============================================================
  // LOADING
  // ============================================================
  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f8f6] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-[#073f2e] flex items-center justify-center shadow-lg">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>

          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Memuat pengaturan {SITE_SHORT_NAME}
          </p>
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

  return (
    <main className="min-h-screen bg-[#f8f8f6] text-slate-900 pb-28 pt-2 flex justify-center">
      <div className="w-full bma-shell-width space-y-3 px-0">

        {/* =====================================================
            PREMIUM HEADER
        ===================================================== */}
        <section className="relative overflow-hidden bg-[#073f2e] shadow-[0_4px_20px_rgba(7,63,46,0.12)] border-y border-[#073f2e]/20">

          <div className="absolute -right-16 -top-16 w-48 h-48 rounded-full border border-white/8" />

          <div className="absolute right-4 bottom-[-80px] w-44 h-44 rounded-full border border-[#d7b66a]/15" />

          <div className="relative z-10 p-4">

            <div className="flex items-center gap-3">

              <Link
                href="/akun"
                aria-label="Kembali ke akun"
                className="w-9 h-9 shrink-0 bg-white/8 border border-white/15 flex items-center justify-center hover:bg-white/20 transition"
              >
                <ArrowLeft className="w-4 h-4 text-white" />
              </Link>

              <div className="min-w-0 flex-1">

                <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#d7b66a]">
                  {SITE_SHORT_NAME} Account Settings
                </p>

                <h1 className="mt-0.5 text-[15px] font-bold text-white">
                  Pengaturan Akun
                </h1>

              </div>

              <div className="w-9 h-9 shrink-0 bg-white/8 border border-white/15 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-[#d7b66a]" />
              </div>

            </div>

            <p className="mt-3 text-[10px] leading-relaxed text-slate-200">
              Kelola informasi profil yang digunakan
              pada layanan digital {SITE_NAME}.
            </p>

            <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-1.5">

              <ShieldCheck className="w-3 h-3 text-[#d7b66a]" />

              <span className="text-[8px] font-semibold uppercase tracking-[0.15em] text-[#e6d19d]">
                {SITE_DOMAIN} • {SITE_LOCATION}
              </span>

            </div>

          </div>

          <div className="h-[3px] bg-gradient-to-r from-[#b08a3d] via-[#dfc27e] to-[#b08a3d]" />

        </section>

        {/* =====================================================
            PROFILE INTRO
        ===================================================== */}
        <section className="relative overflow-hidden bg-white border-y border-slate-200/70 p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">

          <div className="absolute -right-10 -top-10 w-28 h-28 rounded-full bg-[#f7f2e7]" />

          <div className="relative z-10 flex items-center gap-3">

            <div className="w-9 h-9 bg-[#f7f2e7] border border-[#eadfca] flex items-center justify-center">
              <UserRound className="w-4 h-4 text-[#a37c32]" />
            </div>

            <div>

              <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">
                Profil Member
              </p>

              <h2 className="mt-0.5 text-[12px] font-bold text-slate-800">
                Informasi Akun Anda
              </h2>

            </div>

          </div>

          <p className="relative z-10 mt-2.5 text-[9px] leading-relaxed text-slate-500">
            Pastikan nama dan nomor WhatsApp Anda
            selalu benar agar pencatatan transaksi,
            referral, dan komunikasi akun berjalan
            dengan baik.
          </p>

        </section>

        {/* =====================================================
            FORM PENGATURAN
        ===================================================== */}
        <form
          onSubmit={handleSave}
          className="bg-white border-y border-slate-200/70 p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4"
        >

          {/* NAME */}
          <div>

            <label className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400 block">
              Nama Lengkap
            </label>

            <div className="relative mt-1.5">

              <UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

              <input
                type="text"
                value={name}
                onChange={(e) =>
                  setName(e.target.value)
                }
                placeholder="Nama lengkap"
                className="w-full h-11 pl-10 pr-4 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]"
              />

            </div>

          </div>

          {/* EMAIL */}
          <div>

            <label className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400 block">
              Email Terdaftar
            </label>

            <div className="relative mt-1.5">

              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />

              <input
                type="email"
                disabled
                value={
                  profile?.email || ''
                }
                className="w-full h-11 pl-10 pr-4 bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-400 cursor-not-allowed"
              />

            </div>

            <div className="mt-2 flex items-start gap-1.5">

              <ShieldCheck className="w-3 h-3 shrink-0 mt-0.5 text-[#a37c32]" />

              <p className="text-[8px] leading-relaxed text-slate-400">
                Email digunakan sebagai identitas
                autentikasi akun dan tidak dapat
                diubah melalui halaman ini.
              </p>

            </div>

          </div>

          {/* PHONE */}
          <div>

            <label className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400 block">
              Nomor WhatsApp
            </label>

            <div className="relative mt-1.5">

              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />

              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setNeedPhoneConfirm(false);
                }}
                placeholder="Contoh: 081234567890"
                className="w-full h-11 pl-10 pr-4 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]"
              />

            </div>

            <p className="mt-1.5 text-[8px] leading-relaxed text-slate-400">
              Nomor WhatsApp dapat digunakan untuk
              komunikasi layanan dan identitas referral.
            </p>

          </div>

          {referralCode ? (
            // Kode sudah dibuat: tampilkan sebagai informasi, bukan kolom isian.
            <div className="border border-[#eadfca] bg-[#f7f2e7]/60 p-3.5">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Kode Referral Anda</p>
              <p className="mt-1.5 select-all break-all font-mono text-[15px] font-bold text-[#073f2e]">{referralCode}</p>
              <p className="mt-1.5 text-[9px] leading-relaxed text-slate-500">
                Kode hanya dibuat sekali dan tidak dapat diubah.
              </p>
            </div>
          ) : (
            <label className="block">
              <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Nama Panggilan (untuk link referral)</span>
              <input type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Contoh: budi" maxLength={16}
                className="mt-1.5 w-full h-11 px-3.5 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]" />
              <span className="mt-1.5 block text-[9px] leading-relaxed text-slate-400">
                Isi sebelum menyimpan nomor WhatsApp. Kode referral hanya dibuat sekali.
              </span>
            </label>
          )}

          <label className="block">
            <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Nama Bank / E-Wallet</span>
            <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Contoh: BSI" maxLength={50}
              className="mt-1.5 w-full h-11 px-3.5 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]" />
          </label>

          <label className="block">
            <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Nomor Rekening</span>
            <input type="text" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Hanya angka" inputMode="numeric" maxLength={30}
              className="mt-1.5 w-full h-11 px-3.5 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]" />
          </label>

          <label className="block">
            <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Nama Pemilik Rekening</span>
            <input type="text" value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Sesuai buku rekening" maxLength={80}
              className="mt-1.5 w-full h-11 px-3.5 bg-[#f8f8f6] border border-slate-200 text-[11px] font-semibold text-slate-800 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-[#073f2e]" />
          </label>

          {/* PHONE CHANGE CONFIRMATION */}
          {needPhoneConfirm && (
            <div className="border border-amber-200 bg-amber-50 p-3" role="alert">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p className="text-[9px] font-semibold leading-relaxed text-amber-800">
                  {PHONE_CHANGE_WARNING} Lanjutkan?
                </p>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => save(true)}
                  className="flex-1 h-9 bg-[#073f2e] text-white text-[9px] font-bold uppercase tracking-wider disabled:bg-slate-300"
                >
                  Ya, Lanjutkan
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setNeedPhoneConfirm(false)}
                  className="flex-1 h-9 border border-slate-300 bg-white text-slate-600 text-[9px] font-bold uppercase tracking-wider"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {/* ERROR MESSAGE */}
          {errorMessage && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-100 p-3" role="alert">

              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />

              <p className="text-[9px] font-semibold leading-relaxed text-red-700 break-words">
                {errorMessage}
              </p>

            </div>
          )}

          {/* SUCCESS MESSAGE */}
          {message && (
            <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-100 p-3">

              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />

              <p className="text-[9px] font-semibold leading-relaxed text-emerald-700">
                {message}
              </p>

            </div>
          )}

          {/* SAVE BUTTON */}
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 bg-[#073f2e] hover:bg-[#052e21] disabled:bg-slate-300 text-white font-bold text-[9px] uppercase tracking-[0.16em] transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menyimpan
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Simpan Perubahan
              </>
            )}
          </button>

        </form>

        {/* =====================================================
            SECURITY CARD
        ===================================================== */}
        <section className="border border-[#eadfca] bg-[#f7f2e7]/60 p-3.5">

          <div className="flex items-start gap-3">

            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#a37c32]" />

            <div>

              <p className="text-[9px] font-bold text-slate-800">
                Informasi Profil
              </p>

              <p className="mt-0.5 text-[8px] leading-relaxed text-slate-500">
                Perubahan data profil akan tersimpan
                pada akun Anda dan digunakan pada
                layanan terkait di {SITE_DOMAIN}.
              </p>

            </div>

          </div>

        </section>

        <section className="rounded-xl border border-red-100 bg-white p-4" aria-labelledby="penghapusan-akun">
          <h2 id="penghapusan-akun" className="text-base font-bold text-slate-800">Penghapusan akun</h2>
          <p className="my-2 text-sm text-slate-600">Ajukan permintaan penutupan akun dan penghapusan data pribadi terkait kepada admin BMA.</p>
          <Link href="/hapus-akun" className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700">Hapus akun BMA</Link>
        </section>

        {/* =====================================================
            BRAND FOOTER
        ===================================================== */}
        <div className="pt-1 pb-2 text-center">

          <p className="text-[8px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            {SITE_NAME}
          </p>

          <p className="mt-0.5 text-[7px] text-slate-400">
            {SITE_DOMAIN} • {SITE_LOCATION}
          </p>

        </div>

      </div>
    </main>
  );
}
