// app/thank-you/page.tsx
import Link from 'next/link';
import { createClient } from '@sanity/client';
import {
  CheckCircle2,
  Clock3,
  XCircle,
  ShieldCheck,
  ReceiptText,
  CreditCard,
  ArrowRight,
  Sparkles,
  SearchX,
} from 'lucide-react';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';
const SITE_LOCATION = 'Jepara';

const sanity = createClient({
  projectId: 'im4qx3kd',
  dataset: 'production',
  apiVersion: '2026-09-24',
  useCdn: false,
});

// ============================================================
// TYPES & HELPERS
// ============================================================

type ThankYouTransaction = {
  orderId?: string;
  status?: string;
  amount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  bankName?: string;
  bankProvider?: string;
  paymentProvider?: string;
  gateway?: string;
  paidAt?: string;
  programTitle?: string;
};

type ViewKey = 'paid' | 'pending' | 'expired' | 'cancelled';

function normalizeStatus(value?: string) {
  return (value || '').trim().toLowerCase();
}

function getViewKey(status?: string): ViewKey {
  const s = normalizeStatus(status);

  if (['success', 'paid', 'completed'].includes(s)) return 'paid';
  if (['expired', 'expire'].includes(s)) return 'expired';
  if (['cancel', 'cancelled', 'canceled', 'failed', 'failure'].includes(s)) {
    return 'cancelled';
  }

  return 'pending';
}

function formatRupiah(value?: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatDateTime(value?: string) {
  if (!value) return '-';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '-';

  return `${date.toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  })} WIB`;
}

function getMethodLabel(tx: ThankYouTransaction) {
  const method = (tx.gatewayPaymentMethod || tx.paymentMethod || 'qris').toLowerCase();

  if (method === 'qris') return 'QRIS';

  const bank = (tx.bankName || tx.bankProvider || '').toUpperCase();

  return bank ? `Transfer Bank ${bank}` : 'Transfer Bank';
}

function getGatewayLabel(tx: ThankYouTransaction) {
  const provider = (tx.paymentProvider || tx.gateway || '').toLowerCase();

  if (provider === 'casaku') return 'Casaku';
  if (provider === 'manual_fallback') return 'Konfirmasi Manual';

  return 'BMA';
}

// Kelas Tailwind ditulis lengkap agar tidak terhapus saat build.
const VIEWS = {
  paid: {
    heading: 'Alhamdulillah!',
    subheading: 'Donasi Berhasil Diproses',
    description:
      'Infak, sedekah, atau donasi Anda telah berhasil diproses melalui layanan digital resmi Baitul Maal Al Muttaqin.',
    header: 'bg-[#073f2e]',
    subColor: 'text-emerald-300',
    badge: 'border-emerald-100 bg-emerald-50 text-emerald-600',
    badgeLabel: 'Paid / Success',
    Icon: CheckCircle2,
  },
  pending: {
    heading: 'Menunggu Pembayaran',
    subheading: 'Donasi Belum Dibayar',
    description:
      'Kami belum menerima pembayaran untuk transaksi ini. Silakan selesaikan pembayaran melalui halaman pembayaran.',
    header: 'bg-[#6b4e12]',
    subColor: 'text-amber-300',
    badge: 'border-amber-100 bg-amber-50 text-amber-700',
    badgeLabel: 'Menunggu',
    Icon: Clock3,
  },
  expired: {
    heading: 'Transaksi Kedaluwarsa',
    subheading: 'Masa Berlaku Berakhir',
    description:
      'Masa berlaku pembayaran ini telah berakhir. Silakan buat donasi baru dari halaman program.',
    header: 'bg-[#7a1f1f]',
    subColor: 'text-red-300',
    badge: 'border-red-100 bg-red-50 text-red-700',
    badgeLabel: 'Kedaluwarsa',
    Icon: XCircle,
  },
  cancelled: {
    heading: 'Transaksi Dibatalkan',
    subheading: 'Pembayaran Tidak Diselesaikan',
    description:
      'Transaksi ini dibatalkan atau gagal. Silakan buat donasi baru jika Anda masih ingin melanjutkan.',
    header: 'bg-[#334155]',
    subColor: 'text-slate-300',
    badge: 'border-slate-200 bg-slate-50 text-slate-600',
    badgeLabel: 'Dibatalkan',
    Icon: XCircle,
  },
} as const;

// ============================================================
// PAGE
// ============================================================

export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{
    order_id?: string;
    invoice?: string;
    id?: string;
  }>;
}) {
  const params = await searchParams;

  const orderId = (params.order_id || params.invoice || params.id || '').trim();

  const transaction = orderId
    ? ((await sanity.fetch(
        `*[_type == "donationTransaction" && orderId == $orderId][0]{
          orderId,
          status,
          amount,
          paymentMethod,
          gatewayPaymentMethod,
          bankName,
          bankProvider,
          paymentProvider,
          gateway,
          paidAt,
          "programTitle": programName->title
        }`,
        { orderId }
      )) as ThankYouTransaction | null)
    : null;

  // ----------------------------------------------------------
  // TRANSAKSI TIDAK DITEMUKAN
  // ----------------------------------------------------------

  if (!transaction) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#f8f8f6] px-0 py-4">
        <div className="w-full max-w-[420px] space-y-3">
          <section className="border-y border-slate-200/70 bg-white p-6 text-center shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-slate-200 bg-slate-50">
              <SearchX className="h-6 w-6 text-slate-400" />
            </div>

            <h1 className="mt-4 text-[14px] font-bold text-slate-800">
              Transaksi Tidak Ditemukan
            </h1>

            <p className="mt-2 text-[10px] leading-[1.7] text-slate-500">
              Kami tidak menemukan transaksi dengan nomor pesanan tersebut.
              Periksa kembali tautan Anda.
            </p>

            <Link
              href="/"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 bg-[#073f2e] py-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#052e21]"
            >
              Kembali ke Beranda
            </Link>
          </section>
        </div>
      </main>
    );
  }

  // ----------------------------------------------------------
  // TAMPILAN SESUAI STATUS ASLI
  // ----------------------------------------------------------

  const viewKey = getViewKey(transaction.status);
  const view = VIEWS[viewKey];
  const StatusIcon = view.Icon;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f8f8f6] px-0 py-4">
      <div className="w-full max-w-[420px] space-y-3">
        {/* HEADER STATUS */}
        <section
          className={`relative overflow-hidden border-y border-black/10 text-center shadow-[0_4px_20px_rgba(0,0,0,0.12)] ${view.header}`}
        >
          <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full border border-white/10" />
          <div className="absolute bottom-[-90px] right-5 h-48 w-48 rounded-full border border-[#d7b66a]/15" />

          <div className="relative z-10 p-5 sm:p-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center border border-white/15 bg-white/10 shadow-sm">
              <StatusIcon className="h-7 w-7 text-[#d7b66a]" />
            </div>

            <p className="mt-4 text-[8px] font-bold uppercase tracking-[0.2em] text-[#d7b66a]">
              {SITE_SHORT_NAME} Payment Confirmation
            </p>

            <h1 className="mt-1.5 text-[22px] font-bold tracking-tight text-white">
              {view.heading}
            </h1>

            <p
              className={`mt-1 text-[9px] font-bold uppercase tracking-[0.17em] ${view.subColor}`}
            >
              {view.subheading}
            </p>

            <p className="mt-3 text-[10px] leading-[1.7] text-slate-200">
              {view.description}
            </p>

            <div className="mt-3.5 flex items-center justify-center gap-1.5 border-t border-white/10 pt-3">
              <ShieldCheck className="h-3 w-3 text-[#d7b66a]" />

              <span className="text-[8px] font-semibold uppercase tracking-[0.15em] text-[#e6d19d]">
                {SITE_DOMAIN} • {SITE_LOCATION}
              </span>
            </div>
          </div>

          <div className="h-[3px] bg-gradient-to-r from-[#b08a3d] via-[#dfc27e] to-[#b08a3d]" />
        </section>

        {/* APPRECIATION (hanya jika sudah dibayar) */}
        {viewKey === 'paid' && (
          <section className="relative overflow-hidden border-y border-slate-200/70 bg-white p-4 text-center shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
            <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#f7f2e7]" />

            <div className="relative z-10">
              <div className="mx-auto flex h-10 w-10 items-center justify-center border border-[#eadfca] bg-[#f7f2e7]">
                <Sparkles className="h-4 w-4 text-[#a37c32]" />
              </div>

              <h2 className="mt-3 text-[13px] font-bold text-slate-800">
                Terima Kasih atas Amanah Anda
              </h2>

              <p className="mt-2 text-[9px] leading-[1.7] text-slate-500">
                Terima kasih telah mempercayakan kebaikan Anda melalui {SITE_NAME}.
                Semoga setiap harta yang ditunaikan menjadi amal yang diterima,
                membawa keberkahan, serta menghadirkan manfaat bagi para penerima
                manfaat.
              </p>
            </div>
          </section>
        )}

        {/* DETAIL TRANSAKSI */}
        <section className="overflow-hidden border-y border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="border-b border-slate-100 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center border border-[#eadfca] bg-[#f7f2e7]">
                <ReceiptText className="h-4 w-4 text-[#a37c32]" />
              </div>

              <div>
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  Transaksi
                </p>

                <h2 className="mt-0.5 text-[12px] font-bold text-slate-800">
                  Detail Pembayaran
                </h2>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            <div className="flex items-start justify-between gap-4 px-4 py-3">
              <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                No. Invoice
              </p>

              <span className="max-w-[210px] break-all text-right font-mono text-[9px] font-bold text-slate-700">
                {transaction.orderId}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                Status Dana
              </p>

              <span
                className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[7px] font-bold uppercase tracking-wider ${view.badge}`}
              >
                <StatusIcon className="h-3 w-3" />
                {view.badgeLabel}
              </span>
            </div>

            <div className="flex items-start justify-between gap-4 px-4 py-3">
              <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                Nominal Donasi
              </p>

              <span className="text-right text-[10px] font-bold text-slate-800">
                {formatRupiah(transaction.amount)}
              </span>
            </div>

            {transaction.programTitle && (
              <div className="flex items-start justify-between gap-4 px-4 py-3">
                <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                  Program
                </p>

                <span className="max-w-[220px] text-right text-[9px] font-bold text-slate-700">
                  {transaction.programTitle}
                </span>
              </div>
            )}

            {viewKey === 'paid' && transaction.paidAt && (
              <div className="flex items-start justify-between gap-4 px-4 py-3">
                <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                  Dibayar Pada
                </p>

                <span className="text-right text-[9px] font-bold text-slate-700">
                  {formatDateTime(transaction.paidAt)}
                </span>
              </div>
            )}

            <div className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-3.5 w-3.5 text-slate-400" />

                <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-slate-400">
                  Pembayaran
                </p>
              </div>

              <span className="text-right text-[9px] font-bold text-slate-700">
                {getMethodLabel(transaction)} • {getGatewayLabel(transaction)}
              </span>
            </div>
          </div>
        </section>

        {/* CATATAN */}
        <section className="border border-[#eadfca] bg-[#f7f2e7]/60 p-3.5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#a37c32]" />

            <div>
              <p className="text-[9px] font-bold text-slate-800">
                Transaksi Tercatat
              </p>

              <p className="mt-1 text-[8px] leading-relaxed text-slate-500">
                Status pembayaran mengikuti konfirmasi dari sistem pembayaran.
                Riwayat transaksi dapat tersimpan pada akun Anda apabila donasi
                dilakukan dalam keadaan login.
              </p>
            </div>
          </div>
        </section>

        {/* AKSI */}
        <section className="border-y border-slate-200/70 bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="space-y-2">
            {viewKey === 'pending' && (
              <Link
                href={`/payment?order_id=${encodeURIComponent(
                  transaction.orderId || orderId
                )}`}
                className="inline-flex w-full items-center justify-center gap-2 bg-[#073f2e] py-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white shadow-md transition hover:bg-[#052e21]"
              >
                Lanjutkan Pembayaran
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}

            {viewKey === 'paid' && (
              <Link
                href="/akun"
                className="inline-flex w-full items-center justify-center gap-2 bg-[#073f2e] py-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white shadow-md transition hover:bg-[#052e21]"
              >
                Lihat Akun Saya
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}

            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 border border-slate-200 bg-white py-3 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-600 transition hover:bg-slate-50"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </section>

        {/* FOOTER */}
        <div className="pb-2 pt-1 text-center">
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
