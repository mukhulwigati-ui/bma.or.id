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
      }, 5000);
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

  if (status === 'success') {
    return (
      <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-center">
        <p className="text-sm font-bold text-green-800">
          Pembayaran berhasil terdeteksi!
        </p>
        <p className="mt-1 text-xs text-green-700">
          Memperbarui halaman pembayaran...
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
        <p className="mt-1 text-xs text-red-700">
          Memperbarui halaman. Silakan buat transaksi pembayaran baru.
        </p>
      </div>
    );
  }

  if (status === 'cancel') {
    return (
      <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4 text-center">
        <p className="text-sm font-semibold text-gray-800">
          Transaksi dibatalkan
        </p>
        <p className="mt-1 text-xs text-gray-600">
          Memperbarui halaman pembayaran...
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
          {message}
        </p>
      </div>

      {errorDetail && (
        <p className="mt-2 break-words text-xs font-medium text-red-700">
          {errorDetail}
        </p>
      )}

      <p className="mt-1 text-xs text-amber-700">
        Status akan diperbarui otomatis.
      </p>
    </div>
  );
}
