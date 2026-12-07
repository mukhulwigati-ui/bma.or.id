'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface PaymentCountdownProps {
  /** Waktu kedaluwarsa transaksi (ISO string). */
  expiresAt?: string | null;
  /** Waktu server saat halaman dirender (ms epoch), untuk koreksi jam perangkat. */
  serverNow?: number;
}

// String tanpa zona waktu dianggap WIB (+07:00), bukan waktu lokal perangkat.
function parseExpiry(value?: string | null): number {
  if (!value) return NaN;
  const v = value.trim();
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(v);
  const iso = hasZone ? v : `${v.replace(' ', 'T')}+07:00`;
  return new Date(iso).getTime();
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function PaymentCountdown({ expiresAt, serverNow }: PaymentCountdownProps) {
  const router = useRouter();
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    const target = parseExpiry(expiresAt);
    if (!Number.isFinite(target)) {
      setRemainingMs(null);
      return;
    }

    // Selisih jam server vs jam perangkat.
    const offset = serverNow ? serverNow - Date.now() : 0;
    let refreshed = false;

    const tick = () => {
      const left = target - (Date.now() + offset);
      setRemainingMs(left);
      if (left <= 0 && !refreshed) {
        refreshed = true;
        router.refresh(); // ambil status terbaru dari server
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [expiresAt, serverNow, router]);

  if (remainingMs === null) return null;

  const isOver = remainingMs <= 0;
  const isUrgent = !isOver && remainingMs <= 2 * 60 * 1000;

  if (isOver) {
    return (
      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-center">
        <p className="text-sm font-semibold text-red-800">Waktu pembayaran telah habis</p>
        <p className="mt-1 text-xs text-red-700">
          Jika Anda sudah membayar, status akan diperbarui otomatis.
          Jika belum, silakan buat donasi baru.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`mt-4 rounded-xl border p-4 text-center ${
        isUrgent ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'
      }`}
    >
      <p className={`text-xs font-medium ${isUrgent ? 'text-red-700' : 'text-amber-800'}`}>
        Selesaikan pembayaran dalam
      </p>
      <p
        className={`mt-1 font-mono text-3xl font-extrabold tabular-nums ${
          isUrgent ? 'text-red-700' : 'text-amber-900'
        }`}
        aria-live="off"
      >
        {formatRemaining(remainingMs)}
      </p>
    </div>
  );
}