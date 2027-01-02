// components/TotalAccumulationWidget.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { calculateProgramTotals, type ProgramTotals } from '@/lib/home-program-totals';

export default function TotalAccumulationWidget({initialStats}: {initialStats?: ProgramTotals}) {
  const [stats, setStats] = useState<ProgramTotals>(initialStats ?? {
    totalCollected: 0, totalDonors: 0, totalPrograms: 0,
  });
  const [loading, setLoading] = useState(initialStats === undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (initialStats !== undefined) {
      setStats(initialStats);
      setFailed(false);
      setLoading(false);
      return;
    }
    // Preserve the original retry path if the initial server snapshot failed.
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch('/api/programs?v=' + Date.now(), {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => { if (!res.ok) throw new Error('Statistics unavailable'); return res.json(); })
      .then((json) => {
        if (controller.signal.aborted) return;
        if (json.success && Array.isArray(json.data)) {
          setStats(calculateProgramTotals(json.data));
        } else { setFailed(true); }
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('Fetch accumulation statistics error:', err);
        setFailed(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [initialStats]);

  if (loading) {
    return (
      <div className="w-full py-3">
        <div className="text-center text-xs text-gray-400 font-bold tracking-wider uppercase animate-pulse">
          MENGAKUMULASIKAN DATA AMANAH...
        </div>
      </div>
    );
  }

  if (failed) return <p role="status" className="text-center text-sm text-gray-600">Statistik program belum dapat dimuat.</p>;

  return (
    <div className="w-full">
      <div className="grid grid-cols-3 bg-white border border-gray-200/95 rounded-none shadow-sm divide-x divide-gray-100 overflow-hidden">
        
        {/* KOTAK 1: TOTAL DANA DISALURKAN */}
        <div className="p-3 sm:p-4 flex flex-col items-center justify-center text-center space-y-1.5 transition-colors hover:bg-gray-50/60">
          <span className="text-[10px] sm:text-xs font-extrabold text-gray-500 uppercase tracking-tight flex items-center gap-1">
            <span>💰</span> DANA
          </span>
          {stats.totalCollected > 0 ? (
            <span className="text-xs sm:text-sm font-extrabold text-emerald-600 tracking-tight leading-snug">
              Rp {stats.totalCollected.toLocaleString('id-ID')}
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-extrabold text-emerald-600 uppercase tracking-tight block">
              🌱 SIAP
            </span>
          )}
          <span className="text-[10px] text-gray-400 font-medium leading-none">
            Terkumpul
          </span>
        </div>

        {/* KOTAK 2: JUMLAH CATATAN DONASI */}
        <div className="p-3 sm:p-4 flex flex-col items-center justify-center text-center space-y-1.5 transition-colors hover:bg-gray-50/60">
          <span className="text-[10px] sm:text-xs font-extrabold text-gray-500 uppercase tracking-tight flex items-center gap-1">
            <span>🤝</span> DONATUR
          </span>
          {stats.totalDonors > 0 ? (
            <span className="text-xs sm:text-sm font-extrabold text-gray-800 tracking-tight leading-snug">
              {stats.totalDonors.toLocaleString('id-ID')}{' '}
              <span className="text-[10px] font-bold text-gray-400 uppercase">Donasi</span>
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-extrabold text-emerald-600 uppercase tracking-tight block">
              🤝 MULAI
            </span>
          )}
          <span className="text-[10px] text-gray-400 font-medium leading-none">
            {stats.totalDonors > 0 ? 'Tercatat' : 'Kebaikan'}
          </span>
        </div>

        {/* KOTAK 3: PROGRAM KEBAIKAN AKTIF */}
        <div className="p-3 sm:p-4 flex flex-col items-center justify-center text-center space-y-1.5 transition-colors hover:bg-gray-50/60">
          <span className="text-[10px] sm:text-xs font-extrabold text-gray-500 uppercase tracking-tight flex items-center gap-1">
            <span>📦</span> PROGRAM
          </span>
          <span className="text-xs sm:text-sm font-extrabold text-gray-800 tracking-tight leading-snug">
            {stats.totalPrograms}{' '}
            <span className="text-[10px] font-bold text-gray-400 uppercase">Terdaftar</span>
          </span>
          <span className="text-[10px] text-gray-400 font-medium leading-none">
            Campaign
          </span>
        </div>

      </div>
    </div>
  );
}