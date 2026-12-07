import { createClient } from "@sanity/client";
import { notFound } from "next/navigation";
import * as QRCode from "qrcode";
import PaymentStatusPoller from "./PaymentStatusPoller";
import PaymentCountdown from "./PaymentCountdown";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const sanity = createClient({
  projectId: "im4qx3kd",
  dataset: "production",
  apiVersion: "2026-09-24",
  useCdn: false,
});

const BANKS = {
  bri: {
    name: "Bank BRI",
    accountNumber: "002201028443533",
    accountName: "Baitul Maal Al Muttaqin",
  },
  bsi: {
    name: "Bank BSI",
    accountNumber: "7120202043",
    accountName: "Baitul Maal Al Muttaqin",
  },
};

type PaymentTransaction = {
  orderId?: string;
  casakuTransactionId?: string;
  donorName?: string;
  donorPhone?: string;
  amount?: number;
  totalAmount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  qrString?: string;
  status?: string;
  expiredAt?: string;
  expiresAt?: string;
  accountId?: string;
  paymentAccountId?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
};

function formatRupiah(value?: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function normalizeStatus(status?: string) {
  return (status || "").trim().toLowerCase();
}

function isPaidStatus(status?: string) {
  return ["success", "paid", "completed"].includes(normalizeStatus(status));
}

function isExpiredStatus(status?: string) {
  return ["expired", "expire"].includes(normalizeStatus(status));
}

function isCancelledStatus(status?: string) {
  return ["cancel", "cancelled", "canceled", "failed", "failure"].includes(normalizeStatus(status));
}

// String tanpa zona waktu dianggap WIB (+07:00), konsisten dengan PaymentCountdown.
function parseExpiry(value?: string | null): number {
  if (!value) return NaN;
  const v = value.trim();
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(v);
  const iso = hasZone ? v : `${v.replace(" ", "T")}+07:00`;
  return new Date(iso).getTime();
}

function getStatus(status?: string) {
  if (isPaidStatus(status)) {
    return {
      label: "Pembayaran Berhasil",
      description: "Alhamdulillah, pembayaran donasi Anda telah kami terima. Terima kasih atas kebaikan Anda.",
      color: "bg-green-100 text-green-800",
    };
  }
  if (isExpiredStatus(status)) {
    return {
      label: "Pembayaran Kedaluwarsa",
      description: "Masa berlaku transaksi ini telah berakhir.",
      color: "bg-red-100 text-red-700",
    };
  }
  if (isCancelledStatus(status)) {
    return {
      label: "Transaksi Dibatalkan",
      description: "Transaksi ini telah dibatalkan.",
      color: "bg-gray-100 text-gray-700",
    };
  }
  return {
    label: "Menunggu Pembayaran",
    description: "Silakan selesaikan pembayaran Anda.",
    color: "bg-amber-100 text-amber-800",
  };
}

function getBank(transaction: PaymentTransaction) {
  const accountId = (transaction.accountId || transaction.paymentAccountId || "").toLowerCase();
  const bankName = (transaction.bankName || "").toLowerCase();

  if (accountId === "f973cc9c-43c3-45be-8f5e-467aabaa5ba2" || bankName.includes("bri")) {
    return BANKS.bri;
  }
  if (accountId === "fd26cd98-72fc-4cc7-bcda-b02a76777868" || bankName.includes("bsi")) {
    return BANKS.bsi;
  }
  if (transaction.accountNumber) {
    return {
      name: transaction.bankName || "Transfer Bank",
      accountNumber: transaction.accountNumber,
      accountName: transaction.accountName || "Baitul Maal Al Muttaqin",
    };
  }
  return null;
}

export default async function PaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ order_id?: string }>;
}) {
  const params = await searchParams;
  const orderId = params.order_id;

  if (!orderId) {
    notFound();
  }

  const transaction = (await sanity.fetch(
    `*[_type == "donationTransaction" && orderId == $orderId][0] {
      orderId,
      casakuTransactionId,
      donorName,
      donorPhone,
      amount,
      totalAmount,
      paymentMethod,
      gatewayPaymentMethod,
      qrString,
      status,
      expiredAt,
      expiresAt,
      accountId,
      paymentAccountId,
      bankName,
      accountName,
      accountNumber
    }`,
    { orderId }
  )) as PaymentTransaction | null;

  if (!transaction) {
    return (
      <main className="min-h-screen w-full bg-gray-50 px-4 py-6">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-sm">
            <div className="mb-4 text-4xl">🔎</div>
            <h1 className="text-xl font-bold text-gray-900">Transaksi Tidak Ditemukan</h1>
            <p className="mt-3 text-sm leading-6 text-gray-600">
              Kami tidak menemukan transaksi dengan nomor pesanan tersebut.
            </p>
            <a
              href="/"
              className="mt-6 inline-block rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              Kembali ke Beranda
            </a>
          </div>
        </div>
      </main>
    );
  }

  const transactionStatus = normalizeStatus(transaction.status);
  const isPaid = isPaidStatus(transactionStatus);
  const isExpired = isExpiredStatus(transactionStatus);
  const isCancelled = isCancelledStatus(transactionStatus);
  const isPending = !isPaid && !isExpired && !isCancelled;
  const status = getStatus(transactionStatus);

  const method = (transaction.gatewayPaymentMethod || transaction.paymentMethod || "qris").toLowerCase();
  const isQris = method === "qris";
  const bank = !isQris ? getBank(transaction) : null;
  const total = transaction.totalAmount || transaction.amount || 0;

  // Satu sumber waktu kedaluwarsa untuk timer dan tampilan batas waktu.
  const expiryValue = transaction.expiresAt || transaction.expiredAt || null;
  const expiryMs = parseExpiry(expiryValue);
  const expiryDisplay = Number.isFinite(expiryMs)
    ? new Date(expiryMs).toLocaleString("id-ID", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      })
    : null;

  // Waktu server saat render, untuk koreksi jam perangkat donatur.
  const serverNow = Date.now();

  let qrImageDataUrl: string | null = null;
  let qrGenerationError = false;

  if (isQris && isPending && transaction.qrString) {
    try {
      qrImageDataUrl = await QRCode.toDataURL(transaction.qrString.trim(), {
        width: 400,
        margin: 2,
        errorCorrectionLevel: "M",
        type: "image/png",
      });
    } catch (error) {
      console.error("[BMA] Gagal membuat gambar QRIS:", error);
      qrGenerationError = true;
    }
  }

  // Tentukan apakah menggunakan QRIS Statis (jika string dinamis Casaku kosong atau error)
  const useStaticQris = isQris && isPending && (!transaction.qrString || qrGenerationError);

  // Link WhatsApp untuk konfirmasi manual jika menggunakan QRIS statis
  const adminWhatsAppNumber = "6288808691230"; // Ganti dengan nomor WhatsApp Admin BMA Anda
  const waMessage = encodeURIComponent(
    `Halo Admin BMA, saya ingin konfirmasi pembayaran donasi.\n\nNomor Invoice: ${transaction.orderId}\nNama Donatur: ${transaction.donorName || "Hamba Allah"}\nNominal: ${formatRupiah(total)}\n\n(Bukti transfer dilampirkan)`
  );
  const waConfirmationLink = `https://wa.me/${adminWhatsAppNumber}?text=${waMessage}`;

  // QRIS ditampilkan paling atas saat menunggu pembayaran, supaya donatur
  // langsung melihat kodenya tanpa perlu menggulir halaman.
  const showQrisFirst = isPending && isQris;

  const countdownNode = (
    <PaymentCountdown expiresAt={expiryValue} serverNow={serverNow} />
  );

  const pollerNode =
    isPending && transaction.casakuTransactionId && !useStaticQris ? (
      <PaymentStatusPoller
        casakuTransactionId={transaction.casakuTransactionId}
        initialStatus={transaction.status}
      />
    ) : null;

  const qrisSection = (
    <div className="text-center">
      <h2 className="text-base font-bold text-gray-900">
        {useStaticQris ? "Scan QRIS Statis (Manual)" : "Scan QRIS untuk Membayar"}
      </h2>
      <p className="mt-1 text-xs leading-5 text-gray-500">
        {useStaticQris
          ? "Gateway otomatis sedang offline. Silakan scan QRIS di bawah ini, lalu lakukan konfirmasi."
          : "Gunakan aplikasi pembayaran atau mobile banking yang mendukung QRIS."}
      </p>

      {/* QRIS DINAMIS ATAU QRIS STATIS FALLBACK */}
      {qrImageDataUrl && !useStaticQris ? (
        <div className="mx-auto mt-4 w-full max-w-[280px] rounded-xl border border-gray-200 bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrImageDataUrl}
            alt="QRIS pembayaran donasi BMA"
            width={400}
            height={400}
            className="mx-auto block h-auto w-full"
          />
          <p className="mt-2 text-[11px] text-gray-500">QRIS resmi dari transaksi Casaku</p>
        </div>
      ) : useStaticQris ? (
        <div className="mx-auto mt-4 w-full max-w-[280px] rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
          <div className="mb-2 rounded-lg border border-gray-200 bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/qris-statis.jpeg"
              alt="QRIS Statis BMA"
              width={400}
              height={400}
              className="mx-auto block h-auto w-full rounded"
            />
          </div>
          <p className="text-[11px] font-medium text-amber-900">
            QRIS Statis Baitul Maal Al Muttaqin
          </p>
          <p className="mt-1 text-[10px] text-amber-700">
            Pastikan nominal transfer sesuai: <span className="font-bold">{formatRupiah(total)}</span>
          </p>

          <a
            href={waConfirmationLink}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 block w-full rounded-xl bg-green-700 px-4 py-2.5 text-center text-xs font-semibold text-white shadow-sm transition hover:bg-green-800"
          >
            Konfirmasi Pembayaran via WhatsApp
          </a>
        </div>
      ) : (
        <div className="mt-4 rounded-xl bg-red-50 p-4 text-xs leading-6 text-red-700">
          {qrGenerationError
            ? "Gambar QRIS gagal dibuat. Silakan hubungi pengelola BMA."
            : "Data QRIS belum tersedia pada transaksi ini. Silakan hubungi pengelola BMA."}
        </div>
      )}

      {/* TOTAL (tepat di bawah QR agar nominal yang harus dibayar jelas) */}
      <div className="mx-auto mt-4 w-full max-w-[280px] rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-center">
        <p className="text-xs font-medium text-green-800">Total pembayaran</p>
        <p className="mt-1 break-words text-2xl font-extrabold text-green-900">
          {formatRupiah(total)}
        </p>
      </div>
    </div>
  );

  return (
    <main className="min-h-screen w-full bg-gray-50 px-4 py-6 sm:py-8">
      <div className="mx-auto w-full max-w-md">
        {/* HEADER */}
        <div className="mb-5 text-center">
          <a href="/" className="text-2xl font-extrabold tracking-tight text-green-800">
            BMA
          </a>
          <p className="mt-1 text-xs text-gray-500">Baitul Maal Al Muttaqin</p>
        </div>

        {/* PAYMENT CARD */}
        <div className="w-full overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-5 text-center">
            <h1 className="text-lg font-bold text-gray-900">Pembayaran Donasi</h1>
            <p className="mt-1 text-xs leading-5 text-gray-500">
              Selesaikan pembayaran untuk melanjutkan donasi Anda.
            </p>
          </div>

          <div className="p-4 sm:p-5">
            {/* QRIS PALING ATAS (hanya saat menunggu pembayaran QRIS) */}
            {showQrisFirst && (
              <div className="mb-5">
                {qrisSection}
                {countdownNode}
                {pollerNode}
              </div>
            )}

            {/* TRANSACTION INFO */}
            <div className="mb-4 rounded-xl bg-gray-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <span className="shrink-0 text-xs text-gray-500">Nomor transaksi</span>
                <span className="break-all text-right text-xs font-semibold text-gray-800">
                  {transaction.orderId}
                </span>
              </div>
              <div className="mt-3 flex items-start justify-between gap-3">
                <span className="shrink-0 text-xs text-gray-500">Nama donatur</span>
                <span className="text-right text-xs font-semibold text-gray-800">
                  {transaction.donorName || "Hamba Allah"}
                </span>
              </div>
            </div>

            {/* TOTAL (untuk QRIS yang menunggu, total sudah tampil di bawah QR) */}
            {!showQrisFirst && (
              <div className="rounded-xl border border-green-100 bg-green-50 p-4 text-center">
                <p className="text-xs font-medium text-green-800">Total pembayaran</p>
                <p className="mt-2 break-words text-2xl font-extrabold text-green-900 sm:text-3xl">
                  {formatRupiah(total)}
                </p>
              </div>
            )}

            {/* STATUS */}
            <div className="mt-5 text-center">
              {isPaid && (
                <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                  <span className="text-4xl font-bold text-green-700">✓</span>
                </div>
              )}
              <span className={`inline-flex rounded-full px-4 py-2 text-xs font-semibold ${status.color}`}>
                {status.label}
              </span>
              <p className="mt-2 text-xs leading-5 text-gray-500">{status.description}</p>
            </div>

            {/* TIMER & POLLING untuk metode non-QRIS (QRIS sudah di bagian atas) */}
            {isPending && !showQrisFirst && countdownNode}
            {!showQrisFirst && pollerNode}

            {/* SUCCESS MESSAGE */}
            {isPaid && (
              <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-center">
                <p className="text-sm font-bold text-green-800">Alhamdulillah, pembayaran berhasil!</p>
                <p className="mt-2 text-xs leading-6 text-green-700">
                  Donasi Anda telah tercatat dalam sistem Baitul Maal Al Muttaqin. Terima kasih atas kepercayaan dan kepedulian Anda.
                </p>
                <p className="mt-3 text-xs font-medium text-green-800">
                  Semoga menjadi amal jariyah yang penuh keberkahan. Aamiin.
                </p>
              </div>
            )}

            {/* INSTRUKSI TRANSFER BANK (QRIS sudah di bagian atas) */}
            {isPending && !isQris && (
              <div className="mt-6">
                {bank ? (
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Instruksi Transfer Bank</h2>
                    <p className="mt-1 text-xs leading-5 text-gray-500">
                      Silakan transfer sesuai nominal berikut.
                    </p>
                    <div className="mt-4 rounded-xl border border-gray-200 p-4">
                      <p className="text-xs text-gray-500">Bank tujuan</p>
                      <p className="mt-1 text-base font-bold text-gray-900">{bank.name}</p>
                      <div className="mt-4 border-t border-gray-100 pt-4">
                        <p className="text-xs text-gray-500">Nomor rekening</p>
                        <p className="mt-1 break-all text-xl font-bold tracking-wide text-gray-900">
                          {bank.accountNumber}
                        </p>
                      </div>
                      <div className="mt-4">
                        <p className="text-xs text-gray-500">Atas nama</p>
                        <p className="mt-1 text-sm font-semibold text-gray-900">{bank.accountName}</p>
                      </div>
                      <div className="mt-4 border-t border-gray-100 pt-4">
                        <p className="text-xs text-gray-500">Jumlah transfer</p>
                        <p className="mt-1 text-xl font-bold text-green-800">{formatRupiah(total)}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50 p-4 text-xs leading-6 text-amber-800">
                    Informasi rekening tujuan belum tersimpan pada transaksi ini. Silakan hubungi pengelola BMA.
                  </div>
                )}
              </div>
            )}

            {/* EXPIRED */}
            {isExpired && (
              <div className="mt-6 rounded-xl border border-red-100 bg-red-50 p-4 text-center">
                <p className="text-sm font-semibold text-red-800">Transaksi telah kedaluwarsa</p>
                <p className="mt-2 text-xs leading-6 text-red-700">
                  Silakan kembali ke halaman program donasi untuk membuat transaksi pembayaran yang baru.
                </p>
              </div>
            )}

            {/* CANCELLED */}
            {isCancelled && (
              <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4 text-center">
                <p className="text-sm font-semibold text-gray-800">Transaksi dibatalkan</p>
                <p className="mt-2 text-xs leading-6 text-gray-600">
                  Transaksi ini tidak dapat digunakan kembali. Silakan membuat transaksi donasi baru jika masih ingin melanjutkan.
                </p>
              </div>
            )}

            {/* EXPIRATION TIME */}
            {expiryDisplay && isPending && (
              <div className="mt-5 rounded-xl bg-gray-50 p-4 text-center">
                <p className="text-xs text-gray-500">Batas waktu pembayaran</p>
                <p className="mt-1 text-xs font-semibold leading-5 text-gray-800">
                  {expiryDisplay} WIB
                </p>
              </div>
            )}

            {/* INFO */}
            <div className="mt-5 rounded-xl bg-gray-50 p-4">
              <p className="text-xs font-semibold text-gray-800">Informasi</p>
              <p className="mt-2 text-xs leading-6 text-gray-500">
                {isPaid
                  ? "Terima kasih telah berdonasi melalui Baitul Maal Al Muttaqin. Semoga Allah SWT membalas kebaikan Anda."
                  : "Jika pembayaran sudah dilakukan tetapi status belum berubah, mohon tunggu beberapa saat. Status akan diperbarui otomatis."}
              </p>
            </div>

            {/* BACK TO HOME */}
            {isPaid && (
              <a
                href="/"
                className="mt-5 block w-full rounded-xl bg-green-700 px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-green-800"
              >
                Kembali ke Beranda
              </a>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <p className="mt-5 text-center text-[11px] text-gray-400">
          © {new Date().getFullYear()} Baitul Maal Al Muttaqin
        </p>
      </div>
    </main>
  );
}
