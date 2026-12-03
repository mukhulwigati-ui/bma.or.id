'use client';

import { useEffect, useState } from 'react';

interface PaymentStatusPollerProps {
  casakuTransactionId: string;
  initialStatus?: string;
}

export default function PaymentStatusPoller({
  casakuTransactionId,
  initialStatus = 'pending',
}: PaymentStatusPollerProps) {
  const [status, setStatus] = useState(initialStatus);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!casakuTransactionId) return;
    if (status === 'success' || status === 'paid') return;

    let intervalId: NodeJS.Timeout;
    let stopped = false;

    const checkStatus = async () => {
      if (stopped) return;

      setChecking(true);

      try {
        const response = await fetch('/api/payments/casaku/status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            transactionId: casakuTransactionId,
          }),
          cache: 'no-store',
        });

        const json = await response.json();

        if (!response.ok || !json?.success) {
          setMessage('Gagal memeriksa status...');
          return;
        }

        const newStatus = String(json.status || '').toLowerCase();

        if (newStatus === 'paid' || newStatus === 'success') {
          setStatus('success');
          setMessage('Pembayaran berhasil terdeteksi!');
          stopped = true;

          // Refresh halaman setelah 1.5 detik agar status terbaru tampil
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        } else if (newStatus === 'expired') {
          setStatus('expired');
          setMessage('Transaksi telah kedaluwarsa.');
          stopped = true;
        } else if (newStatus === 'cancel' || newStatus === 'cancelled') {
          setStatus('cancel');
          setMessage('Transaksi dibatalkan.');
          stopped = true;
        } else {
          setMessage('Menunggu pembayaran...');
        }
      } catch (error) {
        console.error('Polling error:', error);
        setMessage('Koneksi terganggu, mencoba lagi...');
      } finally {
        setChecking(false);
      }
    };

    // Cek pertama kali segera
    checkStatus();

    // Lalu polling setiap 4 detik
    intervalId = setInterval(checkStatus, 4000);

    return () => {
      stopped = true;
      clearInterval(intervalId);
    };
  }, [casakuTransactionId, status]);

  if (status === 'success' || status === 'paid') {
    return (
      <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-center">
        <p className="text-sm font-bold text-green-800">
          Pembayaran berhasil terdeteksi!
        </p>
        <p className="mt-1 text-xs text-green-700">
          Memperbarui halaman...
        </p>
      </div>
    );
  }

  if (status === 'expired') {
    return (
      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-center">
        <p className="text-sm font-semibold text-red-800">
          Transaksi kedaluwarsa
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
      <div className="flex items-center justify-center gap-2">
        {checking && (
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" />
        )}
        <p className="text-sm font-medium text-amber-800">
          {message || 'Memeriksa status pembayaran...'}
        </p>
      </div>
      <p className="mt-1 text-xs text-amber-700">
        Status akan diperbarui otomatis
      </p>
    </div>
  );
}