import { NextResponse } from 'next/server';
import { clientPublik as client } from '@/lib/sanity';

// ============================================================
// NEXT.JS
// ============================================================

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// ============================================================
// TYPES
// ============================================================

type AnyRecord = Record<string, any>;

type ProgramDonor = {
  _key?: string;
  id?: string;
  orderId?: string;
  name?: string;
  donorName?: string;
  amount?: number;
  date?: string;
  phone?: string;
  donorPhone?: string;
  [key: string]: unknown;
};

type DonationTransaction = {
  _id?: string;
  orderId?: string;
  amount?: number;
  totalAmount?: number;
  donorName?: string;
  donorPhone?: string;
  fundraiserPhone?: string | null;
  fundraiserName?: string | null;
  _createdAt?: string;
  paidAt?: string;
  programId?: string | { _ref?: string };
  programName?: string;
  programSlug?: string;
  slug?: string | { current?: string };
  status?: string;
};

type ProgramFundraiser = {
  id: string;
  name: string;
  phoneMasked: string;
  totalAmount: number;
  donorsCount: number;
};

type SanityProgram = {
  id?: string;
  _id?: string;
  _createdAt?: string;
  _updatedAt?: string;
  slug?: string;
  title?: string;
  category?: string;
  sectionType?: string;
  image?: string;
  collectedAmount?: number;
  collectedRaw?: number;
  collected?: number;
  targetAmount?: number;
  daysLeft?: number | null;
  description?: unknown;
  donors?: ProgramDonor[];
  reports?: unknown[];
};

// ============================================================
// HELPERS
// ============================================================

function toNumber(value: unknown, fallback = 0): number {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
}

function normalizeSlug(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (
    value &&
    typeof value === 'object' &&
    typeof (value as AnyRecord).current === 'string'
  ) {
    return (value as AnyRecord).current.trim();
  }

  return '';
}

function normalizeString(
  value: unknown,
  fallback = ''
): string {
  if (typeof value === 'string') {
    const result = value.trim();

    return result || fallback;
  }

  return fallback;
}

function normalizeReference(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (
    value &&
    typeof value === 'object' &&
    typeof (value as AnyRecord)._ref === 'string'
  ) {
    return (value as AnyRecord)._ref.trim();
  }

  return '';
}

function normalizeOrderId(value: unknown): string {
  return normalizeString(value).toUpperCase();
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    return 'Baru Saja';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Baru Saja';
  }

  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

/**
 * Menyeragamkan nomor telepon Indonesia:
 * "+62 812-3456-7890", "6281234567890" dan "081234567890"
 * semuanya menjadi "081234567890".
 */
function canonicalPhone(value: unknown): string {
  let digits = String(value ?? '').replace(/[^0-9]/g, '');

  if (!digits) return '';

  if (digits.startsWith('62')) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith('8')) {
    digits = `0${digits}`;
  }

  return digits;
}

/**
 * Samarkan nomor sebelum dikirim ke browser.
 * Nomor asli fundraiser tidak boleh keluar dari server.
 */
function maskPhone(canonical: string): string {
  if (canonical.length < 7) return '';

  return `${canonical.slice(0, 4)}****${canonical.slice(-3)}`;
}

// ============================================================
// DONOR NORMALIZATION
// ============================================================

function normalizeManualDonor(
  donor: ProgramDonor,
  index: number
): ProgramDonor {
  return {
    ...donor,

    id:
      normalizeString(
        donor?.id || donor?._key,
        `manual-${index}`
      ),

    orderId:
      normalizeString(donor?.orderId),

    name:
      normalizeString(
        donor?.name || donor?.donorName,
        'Hamba Allah'
      ),

    amount:
      Math.max(
        0,
        toNumber(donor?.amount, 0)
      ),

    date:
      normalizeString(
        donor?.date,
        'Baru Saja'
      ),
  };
}

function normalizeTransactionDonor(
  transaction: DonationTransaction
): ProgramDonor {
  const orderId = normalizeString(
    transaction?.orderId
  );

  return {
    id:
      normalizeString(
        transaction?._id,
        orderId || `transaction-${Date.now()}`
      ),

    orderId,

    name:
      normalizeString(
        transaction?.donorName,
        'Hamba Allah'
      ),

    amount:
      Math.max(
        0,
        toNumber(
          transaction?.amount,
          0
        )
      ),

    date:
      formatDate(
        transaction?.paidAt ||
        transaction?._createdAt
      ),
  };
}

// ============================================================
// FUNDRAISER AGGREGATION
// ============================================================

/**
 * Mengelompokkan transaksi sukses berdasarkan nomor fundraiser.
 * Transaksi diurutkan terbaru dahulu, sehingga nama yang dipakai
 * adalah nama terbaru yang tersimpan pada transaksi.
 */
function buildFundraisers(
  transactions: DonationTransaction[]
): ProgramFundraiser[] {
  const map = new Map<
    string,
    {
      name: string;
      phone: string;
      totalAmount: number;
      orderIds: Set<string>;
      txCount: number;
    }
  >();

  for (const tx of transactions) {
    const phone = canonicalPhone(tx?.fundraiserPhone);

    if (!phone) continue;

    const entry = map.get(phone) || {
      name: '',
      phone,
      totalAmount: 0,
      orderIds: new Set<string>(),
      txCount: 0,
    };

    const orderId = normalizeOrderId(tx?.orderId);

    // Hindari transaksi yang sama terhitung dua kali.
    if (orderId) {
      if (entry.orderIds.has(orderId)) {
        map.set(phone, entry);
        continue;
      }

      entry.orderIds.add(orderId);
    }

    entry.txCount += 1;

    // Gunakan amount, bukan totalAmount (bisa memuat kode unik).
    entry.totalAmount += Math.max(
      0,
      toNumber(tx?.amount, 0)
    );

    if (!entry.name) {
      entry.name = normalizeString(tx?.fundraiserName);
    }

    map.set(phone, entry);
  }

  return Array.from(map.values())
    .map((entry) => ({
      id: `fr-${entry.phone.slice(-6)}-${entry.txCount}`,
      name: entry.name || 'Fundraiser',
      phoneMasked: maskPhone(entry.phone),
      totalAmount: entry.totalAmount,
      donorsCount: entry.txCount,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .map((item, index) => ({
      ...item,
      // Pastikan id unik walaupun dua nomor berakhiran sama.
      id: `${item.id}-${index}`,
    }));
}

// ============================================================
// GET PROGRAMS
// ============================================================

export async function GET() {
  try {
    // ========================================================
    // QUERY SANITY
    // ========================================================

    const query = `
      {
        "programs":
          *[
            _type in ["program", "campaign"]
          ]
          | order(_createdAt desc)
          {
            "id": _id,
            "_id": _id,

            "_createdAt": _createdAt,
            "_updatedAt": _updatedAt,

            "slug": slug.current,

            title,

            category,

            sectionType,

            "image": coalesce(
              image.asset->url,
              mainImage.asset->url,
              thumbnail.asset->url,
              banner.asset->url
            ),

            collectedAmount,

            collectedRaw,

            collected,

            targetAmount,

            daysLeft,

            description,

            donors,

            reports
          },

        "transactions":
          *[
            _type == "donationTransaction" &&
            status == "success"
          ]
          | order(_createdAt desc)
          {
            _id,

            orderId,

            amount,

            totalAmount,

            donorName,

            donorPhone,

            fundraiserPhone,

            fundraiserName,

            _createdAt,

            paidAt,

            programId,

            programName,

            slug,

            programSlug,

            status
          }
      }
    `;

    // ========================================================
    // FETCH SANITY
    // ========================================================

    const result = await client.fetch(
      query,
      {},
      {
        cache: 'no-store',
      }
    );

    const sanityPrograms: SanityProgram[] =
      Array.isArray(result?.programs)
        ? result.programs
        : [];

    const successTransactions: DonationTransaction[] =
      Array.isArray(result?.transactions)
        ? result.transactions
        : [];

    // ========================================================
    // FORMAT PROGRAMS
    // ========================================================

    const formattedData = sanityPrograms.map(
      (program) => {
        const programId = normalizeString(
          program?.id || program?._id
        );

        const programSlug = normalizeSlug(
          program?.slug
        );

        const programTitle = normalizeString(
          program?.title,
          'Program Kebaikan'
        );

        // ====================================================
        // TRANSAKSI YANG SESUAI DENGAN PROGRAM
        // ====================================================

        const matchingTransactions =
          successTransactions.filter((tx) => {
            const txProgramId = normalizeReference(
              tx?.programId
            );

            const txProgramSlug = normalizeSlug(
              tx?.programSlug || tx?.slug
            );

            const txProgramName = normalizeString(
              tx?.programName
            );

            const matchById =
              Boolean(txProgramId) &&
              txProgramId === programId;

            const matchBySlug =
              Boolean(txProgramSlug) &&
              Boolean(programSlug) &&
              txProgramSlug === programSlug;

            const matchByName =
              Boolean(txProgramName) &&
              txProgramName.toLowerCase() ===
                programTitle.toLowerCase();

            return (
              matchById ||
              matchBySlug ||
              matchByName
            );
          });

        // ====================================================
        // FUNDRAISER (dari semua transaksi sukses program ini)
        //
        // Dihitung SEBELUM deduplikasi donatur, supaya transaksi
        // yang sudah tercatat di program.donors tetap terhitung
        // untuk fundraisernya.
        // ====================================================

        const fundraisers = buildFundraisers(
          matchingTransactions
        );

        // ====================================================
        // TRANSAKSI MENJADI DATA DONATUR
        // ====================================================

        const formattedTxDonors =
          matchingTransactions.map(
            normalizeTransactionDonor
          );

        // ====================================================
        // DONATUR MANUAL DARI SANITY
        // ====================================================

        const manualDonors: ProgramDonor[] =
          Array.isArray(program?.donors)
            ? program.donors.map(
                normalizeManualDonor
              )
            : [];

        // ====================================================
        // DEDUPLIKASI BERDASARKAN ORDER ID
        //
        // Webhook menyimpan donatur ke:
        // 1. program.donors
        // 2. donationTransaction
        //
        // Karena itu transaksi dengan orderId yang
        // sudah ada pada donors manual tidak ditambahkan
        // lagi.
        // ====================================================

        const manualOrderIds = new Set(
          manualDonors
            .map((donor) =>
              normalizeOrderId(donor?.orderId)
            )
            .filter(Boolean)
        );

        const uniqueTransactionDonors =
          formattedTxDonors.filter((donor) => {
            const orderId = normalizeOrderId(
              donor?.orderId
            );

            // Jika transaksi tidak memiliki orderId,
            // gunakan ID transaksi untuk identifikasi.
            if (!orderId) {
              return true;
            }

            return !manualOrderIds.has(orderId);
          });

        // ====================================================
        // GABUNG DONATUR
        // ====================================================

        const combinedDonors = [
          ...manualDonors,
          ...uniqueTransactionDonors,
        ];

        // ====================================================
        // DEDUPLIKASI TAMBAHAN
        //
        // Menghindari transaksi yang sama muncul dua kali
        // akibat data lama atau pencatatan ganda.
        // ====================================================

        const seenDonorIds = new Set<string>();

        const uniqueDonors = combinedDonors.filter(
          (donor, index) => {
            const orderId = normalizeOrderId(
              donor?.orderId
            );

            const donorId = normalizeString(
              donor?.id || donor?._key
            );

            const uniqueKey = orderId
              ? `order:${orderId}`
              : donorId
                ? `id:${donorId}`
                : `index:${index}`;

            if (seenDonorIds.has(uniqueKey)) {
              return false;
            }

            seenDonorIds.add(uniqueKey);

            return true;
          }
        );

        // ====================================================
        // NOMINAL TERKUMPUL
        //
        // Jangan menggunakan totalAmount transaksi.
        // totalAmount bisa mengandung kode unik transfer.
        //
        // Akumulasi program menggunakan amount.
        // ====================================================

        const rawAmount = Math.max(
          0,
          toNumber(
            program?.collectedAmount ??
              program?.collectedRaw ??
              program?.collected ??
              0,
            0
          )
        );

        // ====================================================
        // TARGET PROGRAM
        // ====================================================

        const targetAmount = Math.max(
          1,
          toNumber(
            program?.targetAmount,
            50000000
          )
        );

        // ====================================================
        // JUMLAH DONATUR
        // ====================================================

        let totalDonorsCount = uniqueDonors.length;

        // Perkiraan lama tetap dipertahankan sebagai
        // fallback jika program punya akumulasi dana
        // tetapi belum mempunyai data donatur.
        if (
          totalDonorsCount === 0 &&
          rawAmount > 0
        ) {
          totalDonorsCount = Math.max(
            1,
            Math.floor(rawAmount / 50000)
          );
        }

        // ====================================================
        // UPDATED AT
        // ====================================================

        const updatedAt = normalizeString(
          program?._updatedAt,
          program?._createdAt ||
            new Date(0).toISOString()
        );

        // ====================================================
        // SHARE VERSION
        // ====================================================

        const shareVersion = updatedAt
          .replace(/[^0-9A-Za-z]/g, '')
          .slice(0, 30) || '1';

        // ====================================================
        // FINAL PROGRAM
        // ====================================================

        return {
          id: programId,

          _id: programId,

          slug: programSlug,

          title: programTitle,

          category:
            normalizeString(
              program?.category,
              'Kemanusiaan'
            ),

          sectionType:
            normalizeString(
              program?.sectionType,
              'pilihan'
            ),

          image:
            normalizeString(
              program?.image,
              '/images/banner.png'
            ),

          // ================================================
          // VERSIONING SHARE
          // ================================================

          updatedAt,

          shareVersion,

          // ================================================
          // NOMINAL
          // ================================================

          collected:
            `Rp ${rawAmount.toLocaleString('id-ID')}`,

          collectedRaw: rawAmount,

          collectedAmount: rawAmount,

          target:
            `Rp ${targetAmount.toLocaleString('id-ID')}`,

          targetAmount,

          // ================================================
          // INFORMASI LAIN
          // ================================================

          daysLeft:
            program?.daysLeft ?? null,

          description:
            program?.description ?? null,

          donors: uniqueDonors,

          donorsCount: totalDonorsCount,

          fundraisers,

          fundraisersCount: fundraisers.length,

          reports:
            Array.isArray(program?.reports)
              ? program.reports
              : [],
        };
      }
    );

    // ========================================================
    // RESPONSE
    // ========================================================

    return NextResponse.json(
      {
        success: true,

        source: 'Baitul Maal Al Muttaqin',

        count: formattedData.length,

        data: formattedData,
      },
      {
        status: 200,

        headers: {
          'Content-Type': 'application/json',

          'Cache-Control':
            'no-store, no-cache, must-revalidate, max-age=0',

          Pragma: 'no-cache',

          Expires: '0',
        },
      }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Gagal mengambil data program.';

    console.error(
      '🔥 BMA Sanity Programs Fetch Error:',
      error
    );

    return NextResponse.json(
      {
        success: false,

        error: message,
      },
      {
        status: 500,

        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}