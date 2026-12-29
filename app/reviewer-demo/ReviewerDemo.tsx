"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellRing, ShieldCheck, HandCoins, Wallet, Users } from "lucide-react";

/** A detached client-only illustration. No APIs, live ledger, device tokens, or payment links. */
export default function ReviewerDemo() {
  const [simulated, setSimulated] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const simulate = () => {
    if (timer.current) clearTimeout(timer.current);
    setSimulated(false); setWaiting(true);
    timer.current = setTimeout(() => { setSimulated(true); setWaiting(false); }, 1200);
  };
  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null; setWaiting(false); setSimulated(false);
  };
  return (
    <main className="bma-service-screen mx-auto max-w-lg space-y-4 px-5 pb-28 pt-6 text-[#183e32]">
      <header><span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900"><ShieldCheck size={16} /> MODE DEMO PENINJAU</span>
        <h1 className="mt-3 text-2xl font-bold">Mitra BMA — Simulasi</h1>
        <p className="mt-2 rounded-xl bg-amber-50 p-4 text-sm">Ini contoh tampilan dengan data rekaan, bukan akun fundraiser aktif. Tidak terhubung ke pembayaran, pencairan, WhatsApp, atau notifikasi FCM asli.</p>
      </header>
      <section aria-label="Ringkasan contoh" className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-white p-4"><HandCoins size={22} /><p className="mt-2 text-xs">Donasi simulasi</p><strong>{simulated ? "Rp1.000" : "Rp0"}</strong></div>
        <div className="rounded-xl border bg-white p-4"><Users size={22} /><p className="mt-2 text-xs">Jumlah simulasi</p><strong>{simulated ? "1 contoh" : "0"}</strong></div>
        <div className="col-span-2 rounded-xl border bg-white p-4"><Wallet size={22} /><p className="mt-2 text-xs">Komisi &amp; pencairan</p><strong>Tidak tersedia dalam demo</strong><p className="mt-1 text-xs text-slate-600">Tidak ada saldo, rekening, atau hak pencairan nyata.</p></div>
      </section>
      <section className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="flex items-center gap-2 font-bold"><BellRing size={20} /> Simulasi pemberitahuan</h2>
        <p className="text-sm">Contoh pemberitahuan donasi Rp1.000 hanya pada halaman ini. Ini bukan notifikasi sistem Android atau pesan FCM.</p>
        <button type="button" onClick={simulate} disabled={waiting} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60">{waiting ? "Menyiapkan contoh…" : "Simulasi notifikasi Rp1.000"}</button>
        <div role="status" aria-live="polite">
          {simulated && <div className="rounded-xl bg-emerald-50 p-3"><strong>DEMO — Donasi simulasi Rp1.000</strong><p className="text-sm">Tidak ada uang yang dibayarkan.</p></div>}
        </div>
        <button type="button" onClick={reset} className="text-sm font-semibold underline">Reset contoh</button>
      </section>
      <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">Riwayat donasi contoh</h2>
        {simulated ? <p className="mt-2 text-sm">Donatur contoh · Rp1.000 · Simulasi, bukan transaksi</p> : <p className="mt-2 text-sm">Belum ada contoh pemberitahuan.</p>}
      </section>
      <Link href="/" className="block text-center font-semibold underline">Kembali ke BMA</Link>
    </main>
  );
}
