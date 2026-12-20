import CopyPayment from './CopyPayment';
import AdminConfirmation from "./AdminConfirmation";
import { readRealtime as sanity } from '@/lib/sanity-read';
import { notFound } from "next/navigation";
import * as QRCode from "qrcode";
import PaymentStatusPoller from "./PaymentStatusPoller";
import PaymentCountdown from "./PaymentCountdown";

export const dynamic = "force-dynamic";
export const revalidate = 0;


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

// Nomor WhatsApp admin BMA untuk bantuan dan konfirmasi manual.
const ADMIN_WHATSAPP = "6288808691230";

type PaymentTransaction = {
  orderId?: string;
  casakuTransactionId?: string;
  donorName?: string;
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

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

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
  return ["cancel", "cancelled", "canceled", "failed", "failure"].includes(
    normalizeStatus(status)
  );
}

// String tanpa zona waktu dianggap WIB (+07:00), konsisten dengan PaymentCountdown.
function parseExpiry(value?: string | null): number {
  if (!value) return NaN;
  const v = value.trim();
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(v);
  const iso = hasZone ? v : `${v.replace(" ", "T")}+07:00`;
  return new Date(iso).getTime();
}

function getBank(transaction: PaymentTransaction) {
  const accountId = (
    transaction.accountId ||
    transaction.paymentAccountId ||
    ""
  ).toLowerCase();
  const bankName = (transaction.bankName || "").toLowerCase();

  if (
    accountId === "f973cc9c-43c3-45be-8f5e-467aabaa5ba2" ||
    bankName.includes("bri")
  ) {
    return BANKS.bri;
  }
  if (
    accountId === "fd26cd98-72fc-4cc7-bcda-b02a76777868" ||
    bankName.includes("bsi")
  ) {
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

// ---------------------------------------------------------------------------
// Potongan tampilan kecil
// ---------------------------------------------------------------------------

const buttonClass =
  "block w-full rounded-2xl bg-[#0E3B2B] px-5 py-3.5 text-center text-sm font-semibold text-white transition hover:bg-[#0A2E21] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B]";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen w-full bg-[#F4F6F2] px-4 py-8">
      <div className="mx-auto w-full bma-shell-width">
        <a
          href="/"
          className="mb-5 block text-center text-sm font-semibold tracking-tight text-[#0E3B2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B]"
        >
          Baitul Maal Al Muttaqin
        </a>
        {children}
      </div>
    </main>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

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

  // ------------------------------------------------------------------
  // Tidak ditemukan
  // ------------------------------------------------------------------
  if (!transaction) {
    return (
      <Shell>
        <Card>
          <div className="text-center">
            <h1 className="text-lg font-semibold text-[#101828]">
              Transaksi tidak ditemukan
            </h1>
            <p className="mt-2 text-sm text-[#667085]">
              Periksa kembali nomor pesanan Anda.
            </p>
            <a href="/" className={`${buttonClass} mt-6`}>
              Kembali ke beranda
            </a>
          </div>
        </Card>
      </Shell>
    );
  }

  const transactionStatus = normalizeStatus(transaction.status);
  const isPaid = isPaidStatus(transactionStatus);
  const isExpired = isExpiredStatus(transactionStatus);
  const isCancelled = isCancelledStatus(transactionStatus);
  const isPending = !isPaid && !isExpired && !isCancelled;

  const method = (
    transaction.gatewayPaymentMethod ||
    transaction.paymentMethod ||
    "qris"
  ).toLowerCase();
  const isQris = method === "qris";
  const bank = !isQris ? getBank(transaction) : null;
  const total = transaction.totalAmount || transaction.amount || 0;
  const donorName = transaction.donorName || "Hamba Allah";

  const expiryValue = transaction.expiresAt || transaction.expiredAt || null;
  const expiryMs = parseExpiry(expiryValue);
  const hasExpiry = Number.isFinite(expiryMs);

  // Waktu server saat render, untuk koreksi jam perangkat donatur.
  const serverNow = Date.now();

  // ------------------------------------------------------------------
  // Gambar QR
  // ------------------------------------------------------------------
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

  // QRIS statis dipakai bila QR dinamis Casaku kosong atau gagal dibuat.
  const useStaticQris =
    isQris && isPending && (!transaction.qrString || qrGenerationError);

  const waMessage = encodeURIComponent(
    `Halo Admin BMA, saya ingin konfirmasi pembayaran donasi.\n\nNomor transaksi: ${transaction.orderId}\nNama: ${donorName}\nNominal: ${formatRupiah(total)}\n\n(Bukti transfer dilampirkan)`
  );
  const waLink = `https://wa.me/${ADMIN_WHATSAPP}?text=${waMessage}`;

  const poller =
    isPending && transaction.casakuTransactionId && !useStaticQris ? (
      <PaymentStatusPoller
        casakuTransactionId={transaction.casakuTransactionId}
        initialStatus={transaction.status}
      />
    ) : (
      <span className="text-sm font-medium text-[#344054]">
        Menunggu pembayaran
      </span>
    );

  // ------------------------------------------------------------------
  // Berhasil
  // ------------------------------------------------------------------
  if (isPaid) {
    return (
      <Shell>
        <Card>
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F4EC] text-2xl text-[#1F7A4D]">
              ✓
            </div>
            <h1 className="mt-5 text-xl font-semibold text-[#101828]">
              Donasi diterima
            </h1>
            <p className="mt-1 text-sm text-[#667085]">
              Terima kasih, {donorName}.
            </p>
            <p className="mt-5 text-3xl font-bold tabular-nums text-[#0E3B2B]">
              {formatRupiah(total)}
            </p>
            <p className="mt-5 text-sm text-[#667085]">
              Semoga menjadi amal jariyah. Aamiin.
            </p>
            <a href="/" className={`${buttonClass} mt-6`}>
              Kembali ke beranda
            </a>
          </div>
        </Card>
        <p className="mt-4 text-center text-xs text-[#98A2B3]">
          {transaction.orderId}
        </p>
      </Shell>
    );
  }

  // ------------------------------------------------------------------
  // Kedaluwarsa / dibatalkan
  // ------------------------------------------------------------------
  if (isExpired || isCancelled) {
    return (
      <Shell>
        <Card>
          <div className="text-center">
            <h1 className="text-lg font-semibold text-[#101828]">
              {isExpired ? "Transaksi kedaluwarsa" : "Transaksi dibatalkan"}
            </h1>
            <p className="mt-2 text-sm text-[#667085]">
              {isExpired
                ? "Sudah membayar? Statusnya akan diperbarui otomatis. Jika belum, buat donasi baru."
                : "Buat donasi baru jika Anda ingin melanjutkan."}
            </p>
            <a href="/" className={`${buttonClass} mt-6`}>
              Donasi lagi
            </a>
          </div>
        </Card>
        <p className="mt-4 text-center text-xs text-[#98A2B3]">
          {transaction.orderId}
        </p>
      </Shell>
    );
  }

  // ------------------------------------------------------------------
  // Menunggu pembayaran
  // ------------------------------------------------------------------
  return (
    <Shell>
      <Card>
        {/* Nominal: yang paling penting, di paling atas */}
        <div className="text-center">
          <p className="text-sm text-[#667085]">Total pembayaran</p>
          <p className="mt-1 break-words text-[clamp(22px,6vw,32px)] font-bold tabular-nums tracking-tight text-[#0E3B2B]">
            {formatRupiah(total)}
          </p>
          {total > 0 && <CopyPayment label="Salin nominal" value={String(total)} />}
          {isQris && !useStaticQris && (
            <p className="mt-2 text-xs text-[#667085]">
              Bayar tepat sesuai nominal ini.
            </p>
          )}
        </div>

        {/* QRIS dinamis */}
        {isQris && qrImageDataUrl && !useStaticQris && (
          <div className="mx-auto mt-6 w-full max-w-[260px] rounded-2xl bg-white p-2 ring-1 ring-[#E4E7EC]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrImageDataUrl}
              alt="QRIS pembayaran donasi BMA"
              width={400}
              height={400}
              className="mx-auto block h-auto w-full"
            />
          </div>
        )}

        {/* QRIS statis (cadangan) */}
        {useStaticQris && (
          <div className="mt-6">
            <div className="mx-auto w-full max-w-[260px] rounded-2xl bg-white p-2 ring-1 ring-[#E4E7EC]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/qris-statis.jpeg"
                alt="QRIS BMA"
                width={400}
                height={400}
                className="mx-auto block h-auto w-full rounded-xl"
              />
            </div>
            <p className="mt-3 text-center text-xs text-[#667085]">
              Setelah membayar, kirim bukti ke admin.
            </p>
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`${buttonClass} mt-4`}
            >
              Konfirmasi lewat WhatsApp
            </a>
          </div>
        )}

        {/* Tidak ada QR sama sekali */}
        {isQris && !qrImageDataUrl && !useStaticQris && (
          <p className="mt-6 rounded-2xl bg-[#FEF3F2] p-4 text-center text-sm text-[#B42318]">
            QRIS belum tersedia. Hubungi admin BMA.
          </p>
        )}

        {/* Transfer bank */}
        {!isQris && (
          <div className="mt-6">
            {bank ? (
              <dl className="space-y-4 rounded-2xl bg-[#F4F6F2] p-4">
                <div>
                  <dt className="text-xs text-[#667085]">Bank</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-[#101828]">
                    {bank.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#667085]">Nomor rekening</dt>
                  <dd className="mt-0.5 break-all text-xl font-bold tabular-nums tracking-wide text-[#101828]">
                    {bank.accountNumber}
                    <div><CopyPayment label="Salin nomor rekening" value={String(bank.accountNumber)} /></div>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#667085]">Atas nama</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-[#101828]">
                    {bank.accountName}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="rounded-2xl bg-[#FFFAEB] p-4 text-center text-sm text-[#93370D]">
                Rekening tujuan belum tersedia. Hubungi admin BMA.
              </p>
            )}
          </div>
        )}

        {/* Status dan sisa waktu dalam satu baris */}
        {!useStaticQris && (
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#EAECF0] pt-4">
            {poller}
            {hasExpiry && (
              <PaymentCountdown
                expiresAt={expiryValue}
                serverNow={serverNow}
              />
            )}
          </div>
        )}
        <AdminConfirmation orderId={orderId} waLink={waLink} />
      </Card>

      {/* Cara bayar: tersembunyi sampai dibutuhkan */}
      <details className="group mt-4 rounded-2xl bg-white px-5 py-4 text-sm shadow-sm ring-1 ring-black/5">
        <summary className="cursor-pointer list-none font-medium text-[#344054] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B]">
          Cara membayar
        </summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[#667085]">
          {isQris ? (
            <>
              <li>Buka e-wallet atau mobile banking.</li>
              <li>Pilih Scan atau QRIS, lalu arahkan ke kode di atas.</li>
              <li>Pastikan nominalnya sama, lalu bayar.</li>
            </>
          ) : (
            <>
              <li>Buka aplikasi bank Anda.</li>
              <li>Transfer ke rekening di atas.</li>
              <li>Pastikan nominalnya sama persis, lalu bayar.</li>
            </>
          )}
        </ol>
      </details>

      <p className="mt-5 text-center text-xs text-[#98A2B3]">
        {transaction.orderId}
      </p>
      {!useStaticQris && (
        <p className="mt-2 text-center text-xs text-[#667085]">
          Sudah bayar tapi status belum berubah?{" "}
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0E3B2B] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B]"
          >
            Hubungi admin
          </a>
        </p>
      )}
    </Shell>
  );
}
