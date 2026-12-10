'use client';

import { useEffect, useState } from 'react';

interface PaymentStatusPollerProps {
  casakuTransactionId: string;
  initialStatus?: string;
}

type PollStatus =
  | 'pending'
  | 'success'
  | 'expired'
  | 'cancel';

function normalizeStatus(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function getTerminalStatus(value: unknown): PollStatus | null {
  const status = normalizeStatus(value);

  if (
    ['success', 'paid', 'completed', 'settlement', 'settled'].includes(status)
  ) {
    return 'success';
  }

  if (['expired', 'expire'].includes(status)) {
    return 'expired';
  }

  if (
    ['cancel', 'cancelled', 'canceled', 'failed', 'failure'].includes(status)
  ) {
    return 'cancel';
  }

  return null;
}

export default function PaymentStatusPoller({
  casakuTransactionId,
  initialStatus = 'pending',
}: PaymentStatusPollerProps) {
  const [status, setStatus] = useState<PollStatus>(
    getTerminalStatus(initialStatus) || 'pending'
  );

  const [checking, setChecking] = useState(false);
  const [errorDetail, setErrorDetail] = useState('');
  const [message, setMessage] = useState(
    'Memeriksa status pembayaran...'
  );

  useEffect(() => {
    const transactionId = casakuTransactionId.trim();

    if (!transactionId) {
      setMessage('ID transaksi Casaku tidak tersedia.');
      return;
    }

    let stopped = false;
    let consecutiveErrors = 0;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;

    const initialTerminalStatus =
      getTerminalStatus(initialStatus);

    if (initialTerminalStatus) {
      setStatus(initialTerminalStatus);
      return;
    }

    const scheduleNextCheck = () => {
      if (stopped) return;

      timeoutId = setTimeout(() => {
        void checkStatus();
      }, document.hidden ? 30000 : Math.min(30000, 5000 * 2 ** Math.min(consecutiveErrors, 3)));
    };

    // Muat ulang halaman agar server menampilkan status final
    // (berhasil / kedaluwarsa / dibatalkan) beserta instruksinya.
    const reloadSoon = () => {
      timeoutId = setTimeout(() => {
        window.location.reload();
      }, 1500);
    };

    const checkStatus = async () => {
      if (stopped) return;

      controller = new AbortController();

      const requestController = controller;

      const requestTimeout = setTimeout(() => {
        requestController.abort();
      }, 12000);

      setChecking(true);

      try {
        const response = await fetch(
          '/api/payments/casaku/status',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              transactionId,
            }),
            cache: 'no-store',
            signal: requestController.signal,
          }
        );

        const rawResponse = await response.text();

        let json: any;

        try {
          json = rawResponse
            ? JSON.parse(rawResponse)
            : null;
        } catch {
          throw new Error(
            `Respons server bukan JSON valid. HTTP ${response.status}.`
          );
        }

        if (!response.ok) {
          throw new Error(
            json?.message ||
              json?.error ||
              `Server mengembalikan HTTP ${response.status}.`
          );
        }

        if (!json || json.success !== true) {
          throw new Error(
            json?.message ||
              json?.error ||
              'Server belum berhasil memeriksa transaksi.'
          );
        }

        if (stopped) return;

        consecutiveErrors = 0;
        setErrorDetail('');

        // Status final BMA (hasil sinkronisasi) didahulukan.
        const returnedStatus =
          json.status ??
          json.paymentStatus ??
          json.casakuStatus ??
          json.data?.status;

        const terminalStatus =
          getTerminalStatus(returnedStatus);

        if (terminalStatus === 'success') {
          stopped = true;
          setStatus('success');
          setMessage('Pembayaran berhasil terdeteksi!');
          reloadSoon();
          return;
        }

        if (terminalStatus === 'expired') {
          stopped = true;
          setStatus('expired');
          setMessage('Transaksi telah kedaluwarsa.');
          reloadSoon();
          return;
        }

        if (terminalStatus === 'cancel') {
          stopped = true;
          setStatus('cancel');
          setMessage('Transaksi telah dibatalkan.');
          reloadSoon();
          return;
        }

        // Pending atau status yang belum dikenali tidak boleh
        // dianggap lunas.
        setStatus('pending');

        setMessage(
          normalizeStatus(returnedStatus) === 'pending'
            ? 'Menunggu pembayaran...'
            : 'Pembayaran belum terkonfirmasi. Memeriksa kembali...'
        );
      } catch (error) {
        if (stopped) return;
        consecutiveErrors += 1;

        console.error(
          '[BMA PAYMENT POLLER] Pemeriksaan status gagal:',
          error
        );

        const isAbort =
          error instanceof Error && error.name === 'AbortError';

        // Pesan dari server (mis. nominal tidak cocok) ditampilkan apa adanya,
        // jangan disamarkan sebagai "koneksi terganggu".
        const isServerError =
          error instanceof Error &&
          !isAbort &&
          !(error instanceof TypeError);

        setMessage(
          isAbort
            ? 'Pemeriksaan timeout. Mencoba kembali...'
            : isServerError
              ? 'Pembayaran belum bisa diverifikasi. Mencoba kembali...'
              : 'Koneksi terganggu. Mencoba kembali...'
        );

        setErrorDetail(
          isServerError && error instanceof Error ? error.message : ''
        );
      } finally {
        clearTimeout(requestTimeout);

        if (!stopped) {
          setChecking(false);
          scheduleNextCheck();
        }
      }
    };

    // Pemeriksaan pertama langsung dijalankan.
    void checkStatus();

    return () => {
      stopped = true;

      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      if (controller) {
        controller.abort();
      }
    };
  }, [casakuTransactionId, initialStatus]);

  // Pesan teknis dari server (mis. bentrok revisi Sanity) sengaja
  // tidak ditampilkan ke donatur. Cukup tercatat di console.
  void errorDetail;

  const retrying = message.includes('Mencoba kembali');

  const label =
    status === 'success'
      ? 'Pembayaran diterima'
      : status === 'expired'
        ? 'Transaksi kedaluwarsa'
        : status === 'cancel'
          ? 'Transaksi dibatalkan'
          : retrying
            ? 'Memeriksa ulang'
            : 'Menunggu pembayaran';

  const dotClass =
    status === 'success'
      ? 'bg-[#1F7A4D]'
      : status === 'pending'
        ? 'bg-[#C9A227] motion-safe:animate-pulse'
        : 'bg-[#98A2B3]';

  return (
    <span
      role="status"
      className="inline-flex items-center gap-2 text-sm font-medium text-[#344054]"
    >
      <span
        className={`h-2 w-2 rounded-full ${dotClass}`}
        aria-hidden="true"
      />
      {label}
      {status === 'pending' && checking && (
        <span className="sr-only">Sedang memeriksa</span>
      )}
    </span>
  );
}
