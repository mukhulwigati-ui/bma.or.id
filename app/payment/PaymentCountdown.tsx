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

  if (remainingMs <= 0) {
    return (
      <span className="text-sm font-medium text-[#B42318]">Waktu habis</span>
    );
  }

  const isUrgent = remainingMs <= 2 * 60 * 1000;

  return (
    <span
      className={`text-sm font-semibold tabular-nums ${
        isUrgent ? 'text-[#B42318]' : 'text-[#0E3B2B]'
      }`}
      aria-label="Sisa waktu pembayaran"
    >
      {formatRemaining(remainingMs)}
    </span>
  );
}
