import 'server-only';
import { NextResponse } from 'next/server';
// clientServer = useCdn: false, sehingga donasi baru langsung terbaca.
// (clientPublik memakai CDN dan bisa menunda data beberapa menit.)
import { storageReader } from '@/lib/private-storage-stage2';
import { canonicalFilter, canonicalCreatedAt } from '@/lib/sanity-storage-compat';

// ============================================================
// NEXT.JS
// ============================================================




// ============================================================
// TYPES
// ============================================================

type AnyRecord = Record<string, any>;

type ProgramDonor = {
  _key?: string;
  id?: string;
  orderId?: string;
  transactionId?: string;
  casakuTransactionId?: string;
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
  transactionId?: string;
  casakuTransactionId?: string;
  orderId?: string;
  amount?: number;
  totalAmount?: number;
  donorName?: string;
  donorPhone?: string;
  fundraiserPhone?: string | null;
  _createdAt?: string;
  paidAt?: string;
  programId?: string | { _ref?: string };
  programRef?: string | null;
  programName?: unknown;
  programSlug?: string;
  slug?: string | { current?: string };
  status?: string;
};

type FundraiserDoc = {
  name?: string;
  phone?: string;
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

// Casaku IDs are case-sensitive; order IDs retain legacy normalization.
function paymentKeys(row: ProgramDonor | DonationTransaction): string[] {
  const casaku = normalizeString(row.casakuTransactionId) || normalizeString(row.transactionId);
  const order = normalizeOrderId(row.orderId);
  return [...(casaku ? ['casaku:' + casaku] : []), ...(order ? ['order:' + order] : [])];
}

// Resolve connected aliases before selecting a representative, independent of row order.
function uniquePayments<T extends ProgramDonor | DonationTransaction>(rows: T[]): T[] {
  const parent = rows.map((_, i) => i);
  const aliases = new Map<string, number>();
  function root(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  rows.forEach((row, i) => {
    const keys = paymentKeys(row);
    for (const key of keys) {
      const previous = aliases.get(key);
      if (previous === undefined) aliases.set(key, i);
      else {
        const a = root(i), b = root(previous);
        if (a !== b) parent[Math.max(a,b)] = Math.min(a,b);
      }
    }
  });
  return rows.filter((_, i) => root(i) === i);
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    return 'Tanggal tidak tersedia';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Tanggal tidak tersedia';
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
 * Berbagai format nomor dinormalisasi ke format internasional.
 * Hasil memakai format internasional yang sama.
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
    id:
      normalizeString(
        donor?.id || donor?._key,
        `manual-${index}`
      ),

    orderId:
      normalizeString(donor?.orderId),
    transactionId: normalizeString(donor.transactionId),
    casakuTransactionId: normalizeString(donor.casakuTransactionId),

    name:
      normalizeString(
        normalizeString(donor?.name) || normalizeString(donor?.donorName),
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
        'Tanggal tidak tersedia'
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
    transactionId: normalizeString(transaction.transactionId),
    casakuTransactionId: normalizeString(transaction.casakuTransactionId),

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

// Akun dengan status ini tidak ditampilkan di daftar publik.
const BLOCKED_FUNDRAISER_STATUSES = [
  'rejected',
  'blocked',
  'inactive',
  'suspended',
];

/**
 * Mengelompokkan transaksi sukses berdasarkan nomor fundraiser.
 * Nama diambil dari dokumen "fundraiser" (berlaku juga untuk
 * transaksi lama). Nomor asli tidak pernah dikirim ke browser.
 */
function buildFundraisers(
  transactions: DonationTransaction[],
  directory: Map<string, { name: string; status: string }>
): ProgramFundraiser[] {
  const map = new Map<
    string,
    {
      totalAmount: number;
      orderIds: Set<string>;
      txCount: number;
    }
  >();

  for (const tx of transactions) {
    const phone = canonicalPhone(tx?.fundraiserPhone);

    if (!phone) continue;

    const entry = map.get(phone) || {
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

    map.set(phone, entry);
  }

  return Array.from(map.entries())
    .filter(
      ([phone]) =>
        !BLOCKED_FUNDRAISER_STATUSES.includes(
          directory.get(phone)?.status || ''
        )
    )
    .map(([phone, entry], index) => ({
      id: `fr-${index}`,
      name: directory.get(phone)?.name || 'Fundraiser',
      phoneMasked: '',
      totalAmount: entry.totalAmount,
      donorsCount: entry.txCount,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

// ============================================================
// GET PROGRAMS
// ============================================================

export async function loadProgramsResponse() {
  try {
    // ========================================================
    // QUERY SANITY
    // ========================================================

    const query = `
      {
        "programs":
          *[
            _type in ["program", "campaign"] && _id in path("*") && coalesce(active,true) != false && defined(slug.current)
          ]
          | order(_createdAt desc)
          {
            "id": _id,
            "_id": _id,

            "_createdAt": _createdAt,
            "_updatedAt": _updatedAt,

            "slug": slug.current,

            title,

            "category": coalesce(category->title,category,"Program"),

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

            "targetAmount": coalesce(targetAmount,targetRaw,0),

            daysLeft,

            description,

            "donors": donors[]{_key,id,orderId,transactionId,casakuTransactionId,amount,date},

            reports[]{_id,_key,title,date,content}
          },

        "transactions":
          *[
            _type == "donationTransaction" &&
            status == "success" && (${canonicalFilter})
          ]
          | order(${canonicalCreatedAt} desc)
          {
            "_id": coalesce(bmaLegacyId,_id),

            orderId,
            transactionId,
            casakuTransactionId,

            amount,

            fundraiserPhone,

            "_createdAt": ${canonicalCreatedAt},

            paidAt,

            programId,

            "programRef": programName._ref,

            programSlug,

            slug,

            status
          },

        "privateLedgers": *[_type=="bmaPrivateProgramDonorLedger" && _id in path("bmaPrivate.programLedger.**")]{
          "programId":coalesce(programId,bmaLegacyId),
          donors[]{_key,id,orderId,transactionId,casakuTransactionId,amount,date}
        },

        "fundraiserDocs":
          *[
            _type == "fundraiser" &&
            (${canonicalFilter})
          ]
          {
            phone,
            status
          }
      }
    `;

    // ========================================================
    // FETCH SANITY
    // ========================================================

    const result = await storageReader().fetch(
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
    // DIREKTORI FUNDRAISER (nomor -> nama & status)
    // ========================================================

    const fundraiserDirectory = new Map<
      string,
      { name: string; status: string }
    >();

    const fundraiserDocs: FundraiserDoc[] = Array.isArray(
      result?.fundraiserDocs
    )
      ? result.fundraiserDocs
      : [];

    for (const doc of fundraiserDocs) {
      const key = canonicalPhone(doc?.phone);

      if (!key) continue;

      fundraiserDirectory.set(key, {
        name: normalizeString(doc?.name),
        status: normalizeString(doc?.status).toLowerCase(),
      });
    }

    const privateLedgers=new Map<string,ProgramDonor[]>();
    for(const ledger of (Array.isArray(result?.privateLedgers)?result.privateLedgers:[])){
      if(typeof ledger?.programId!=='string'||!Array.isArray(ledger?.donors)||privateLedgers.has(ledger.programId)) throw new Error('Invalid canonical program ledger');
      privateLedgers.set(ledger.programId,ledger.donors);
    }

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
        //
        // Transaksi baru menyimpan program sebagai reference
        // (programName._ref) dan programSlug.
        // ====================================================

        const matchingTransactions =
          uniquePayments(successTransactions.filter((tx) => {
            const txProgramId =
              normalizeString(tx?.programRef) ||
              normalizeReference(tx?.programId);

            const txProgramSlug = normalizeSlug(
              tx?.programSlug || tx?.slug
            );

            const matchById =
              Boolean(txProgramId) &&
              txProgramId === programId;

            const matchBySlug =
              Boolean(txProgramSlug) &&
              Boolean(programSlug) &&
              txProgramSlug === programSlug;

            return txProgramId ? matchById : matchBySlug;
          }));

        // ====================================================
        // FUNDRAISER (dari semua transaksi sukses program ini)
        //
        // Dihitung SEBELUM deduplikasi donatur, supaya transaksi
        // yang sudah tercatat di program.donors tetap terhitung
        // untuk fundraisernya.
        // ====================================================

        const fundraisers = buildFundraisers(
          matchingTransactions,
          fundraiserDirectory
        );

        // ====================================================
        // TRANSAKSI MENJADI DATA DONATUR
        // ====================================================


        // ====================================================
        // DONATUR MANUAL DARI SANITY
        // ====================================================

        const manualDonors: ProgramDonor[] = [
          ...(Array.isArray(program?.donors)?program.donors:[]),
          ...(privateLedgers.get(programId)||[]),
        ].map(normalizeManualDonor);

        // ====================================================
        // DEDUPLIKASI BERDASARKAN ORDER ID
        //
        // Settlement menyimpan donatur ke:
        // 1. program.donors
        // 2. donationTransaction
        //
        // Karena itu transaksi dengan orderId yang
        // sudah ada pada donors manual tidak ditambahkan
        // lagi.
        // ====================================================

        const combinedDonors = uniquePayments([
          ...manualDonors,
          ...successTransactions.filter(tx => {
            const id = normalizeString(tx.programRef) || normalizeReference(tx.programId);
            return id ? id === programId : Boolean(programSlug) && normalizeSlug(tx.programSlug || tx.slug) === programSlug;
          }).map(normalizeTransactionDonor),
        ]);

        // ====================================================
        // DEDUPLIKASI TAMBAHAN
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

        const targetAmount = Math.max(0, toNumber(program?.targetAmount, 0));

        // ====================================================
        // JUMLAH DONATUR
        // ====================================================

        const totalDonorsCount = uniqueDonors.length;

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
              'Program'
            ),

          sectionType:
            normalizeString(
              program?.sectionType,
              ''
            ),

          image:
            normalizeString(
              program?.image,
              '/images/banner.png'
            ),

          updatedAt,

          shareVersion,

          collected:
            `Rp ${rawAmount.toLocaleString('id-ID')}`,

          collectedRaw: rawAmount,

          collectedAmount: rawAmount,

          target:
            targetAmount > 0 ? `Rp ${targetAmount.toLocaleString('id-ID')}` : 'Target belum ditetapkan',

          targetAmount,

          daysLeft:
            program?.daysLeft ?? null,

          description:
            program?.description ?? null,

          donors: uniqueDonors.map((donor, index) => ({
            id: `donor-${index}`,
            name: normalizeString(donor.name, 'Hamba Allah'),
            amount: donor.amount,
            date: donor.date,
          })),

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
    console.error(
      '🔥 BMA Sanity Programs Fetch Error:',
      error
    );

    return NextResponse.json(
      {
        success: false,

        error: 'Gagal mengambil data program.',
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
