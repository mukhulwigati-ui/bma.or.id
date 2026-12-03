
import { createClient } from "@sanity/client";
import { notFound } from "next/navigation";
import * as QRCode from "qrcode";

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
  donorName?: string;
  amount?: number;
  totalAmount?: number;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  qrString?: string;
  status?: string;
  expiredAt?: string;
  accountId?: string;
  paymentAccountId?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  paymentUrl?: string;
};

function formatRupiah(value?: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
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
      accountName:
        transaction.accountName || "Baitul Maal Al Muttaqin",
    };
  }

  return null;
}

function getStatus(status?: string) {
  switch ((status || "").toLowerCase()) {
    case "paid":
      return {
        label: "Pembayaran Berhasil",
        description: "Terima kasih. Donasi Anda sudah kami terima.",
        color: "bg-green-100 text-green-800",
      };

    case "expired":
      return {
        label: "Pembayaran Kedaluwarsa",
        description: "Masa berlaku transaksi ini telah berakhir.",
        color: "bg-red-100 text-red-700",
      };

    case "cancel":
      return {
        label: "Transaksi Dibatalkan",
        description: "Transaksi ini telah dibatalkan.",
        color: "bg-gray-100 text-gray-700",
      };

    default:
      return {
        label: "Menunggu Pembayaran",
        description: "Silakan selesaikan pembayaran Anda.",
        color: "bg-amber-100 text-amber-800",
      };
  }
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
      donorName,
      amount,
      totalAmount,
      paymentMethod,
      gatewayPaymentMethod,
      qrString,
      status,
      expiredAt,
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
      <main className="min-h-screen bg-gray-50 px-4 py-12">
        <div className="mx-auto max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm">
          <div className="mb-4 text-4xl">🔎</div>

          <h1 className="text-xl font-bold text-gray-900">
            Transaksi Tidak Ditemukan
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            Kami tidak menemukan transaksi dengan nomor pesanan tersebut.
            Silakan periksa kembali tautan pembayaran Anda.
          </p>

          <a
            href="/"
            className="mt-6 inline-block rounded-xl bg-green-700 px-6 py-3 text-sm font-semibold text-white"
          >
            Kembali ke Beranda
          </a>
        </div>
      </main>
    );
  }

  const transactionStatus = (transaction.status || "").toLowerCase();

  const status = getStatus(transactionStatus);

  const method = (
    transaction.gatewayPaymentMethod ||
    transaction.paymentMethod ||
    "qris"
  ).toLowerCase();

  const isQris = method === "qris";

  const bank = !isQris ? getBank(transaction) : null;

  const total = transaction.totalAmount || transaction.amount || 0;

  // =====================================================
  // GENERATE QRIS IMAGE DIRECTLY FROM CASAKU QR STRING
  // Tidak menggunakan server QR generator eksternal.
  // =====================================================

  let qrImageDataUrl: string | null = null;
  let qrGenerationError = false;

  if (
    isQris &&
    transaction.qrString &&
    transactionStatus !== "paid" &&
    transactionStatus !== "expired" &&
    transactionStatus !== "cancel"
  ) {
    try {
      qrImageDataUrl = await QRCode.toDataURL(
        transaction.qrString.trim(),
        {
          width: 400,
          margin: 2,
          errorCorrectionLevel: "M",
          type: "image/png",
        }
      );
    } catch (error) {
      console.error(
        "[BMA] Gagal membuat gambar QRIS:",
        error
      );

      qrGenerationError = true;
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-xl">

        <div className="mb-6 text-center">
          <a
            href="/"
            className="text-2xl font-extrabold tracking-tight text-green-800"
          >
            BMA
          </a>

          <p className="mt-1 text-sm text-gray-500">
            Baitul Maal Al Muttaqin
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">

          <div className="border-b border-gray-100 px-6 py-5 text-center">
            <h1 className="text-xl font-bold text-gray-900">
              Pembayaran Donasi
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Selesaikan pembayaran untuk melanjutkan donasi Anda.
            </p>
          </div>

          <div className="p-6">

            <div className="mb-5 rounded-xl bg-gray-50 p-4">

              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-gray-500">
                  Nomor transaksi
                </span>

                <span className="break-all text-right text-sm font-semibold text-gray-800">
                  {transaction.orderId}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-sm text-gray-500">
                  Nama donatur
                </span>

                <span className="text-right text-sm font-semibold text-gray-800">
                  {transaction.donorName || "Hamba Allah"}
                </span>
              </div>

            </div>

            <div className="rounded-xl border border-green-100 bg-green-50 p-5 text-center">

              <p className="text-sm text-green-800">
                Total pembayaran
              </p>

              <p className="mt-2 text-3xl font-extrabold text-green-900">
                {formatRupiah(total)}
              </p>

            </div>

            <div className="mt-5 text-center">

              <span
                className={`inline-flex rounded-full px-4 py-2 text-sm font-semibold ${status.color}`}
              >
                {status.label}
              </span>

              <p className="mt-2 text-sm text-gray-500">
                {status.description}
              </p>

            </div>

            {transactionStatus !== "paid" &&
              transactionStatus !== "expired" &&
              transactionStatus !== "cancel" && (

                <div className="mt-7">

                  {isQris ? (

                    <div className="text-center">

                      <h2 className="text-lg font-bold text-gray-900">
                        Scan QRIS untuk Membayar
                      </h2>

                      <p className="mt-1 text-sm text-gray-500">
                        Gunakan aplikasi pembayaran atau mobile banking
                        yang mendukung QRIS.
                      </p>

                      {qrImageDataUrl ? (

                        <div className="mx-auto mt-5 max-w-xs rounded-xl border border-gray-200 bg-white p-3">

                          <img
                            src={qrImageDataUrl}
                            alt="QRIS pembayaran donasi BMA"
                            width={400}
                            height={400}
                            className="mx-auto h-auto w-full"
                          />

                          <p className="mt-2 text-xs text-gray-500">
                            QRIS resmi dari transaksi Casaku
                          </p>

                        </div>

                      ) : (

                        <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm leading-6 text-red-700">

                          {qrGenerationError
                            ? "Gambar QRIS gagal dibuat. Silakan hubungi pengelola BMA."
                            : "Data QRIS belum tersedia pada transaksi ini. Silakan hubungi pengelola BMA."}

                        </div>

                      )}

                    </div>

                  ) : bank ? (

                    <div>

                      <h2 className="text-lg font-bold text-gray-900">
                        Instruksi Transfer Bank
                      </h2>

                      <p className="mt-1 text-sm text-gray-500">
                        Silakan transfer sesuai nominal berikut.
                      </p>

                      <div className="mt-5 rounded-xl border border-gray-200 p-5">

                        <p className="text-sm text-gray-500">
                          Bank tujuan
                        </p>

                        <p className="mt-1 text-lg font-bold text-gray-900">
                          {bank.name}
                        </p>

                        <div className="mt-5 border-t border-gray-100 pt-4">

                          <p className="text-sm text-gray-500">
                            Nomor rekening
                          </p>

                          <p className="mt-1 break-all text-2xl font-bold tracking-wide text-gray-900">
                            {bank.accountNumber}
                          </p>

                        </div>

                        <div className="mt-4">

                          <p className="text-sm text-gray-500">
                            Atas nama
                          </p>

                          <p className="mt-1 font-semibold text-gray-900">
                            {bank.accountName}
                          </p>

                        </div>

                        <div className="mt-4 border-t border-gray-100 pt-4">

                          <p className="text-sm text-gray-500">
                            Jumlah transfer
                          </p>

                          <p className="mt-1 text-2xl font-bold text-green-800">
                            {formatRupiah(total)}
                          </p>

                        </div>

                      </div>

                    </div>

                  ) : (

                    <div className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-800">
                      Informasi rekening tujuan belum tersimpan pada
                      transaksi ini. Silakan hubungi pengelola BMA.
                    </div>

                  )}

                </div>

              )}

            {transaction.expiredAt &&
              transactionStatus !== "paid" && (

                <div className="mt-5 rounded-xl bg-gray-50 p-4 text-center">

                  <p className="text-xs text-gray-500">
                    Batas waktu pembayaran
                  </p>

                  <p className="mt-1 text-sm font-semibold text-gray-800">
                    {new Date(transaction.expiredAt).toLocaleString(
                      "id-ID",
                      {
                        dateStyle: "long",
                        timeStyle: "short",
                        timeZone: "Asia/Jakarta",
                      }
                    )}{" "}
                    WIB
                  </p>

                </div>

              )}

            <div className="mt-7 rounded-xl bg-gray-50 p-4">

              <p className="text-sm font-semibold text-gray-800">
                Informasi
              </p>

              <p className="mt-2 text-xs leading-6 text-gray-500">
                Jika pembayaran sudah dilakukan tetapi status belum
                berubah, mohon tunggu beberapa saat. Apabila mengalami
                kendala, silakan hubungi pengelola BMA dengan menyertakan
                nomor transaksi Anda.
              </p>

            </div>

          </div>
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          © {new Date().getFullYear()} Baitul Maal Al Muttaqin
        </p>

      </div>
    </main>
  );
}
