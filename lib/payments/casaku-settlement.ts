
import { randomUUID } from "node:crypto";
import { createClient } from "@sanity/client";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// ============================================================================
// CONSTANTS
// ============================================================================

const CASAKU_STATUS_URL =
  "https://api.casaku.id/api/generate/check-status";

const CASAKU_TIMEOUT_MS = 15_000;

const SANITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim() ||
  "im4qx3kd";

const SANITY_DATASET =
  process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() ||
  "production";

const SANITY_API_VERSION =
  process.env.SANITY_API_VERSION?.trim() ||
  "2026-09-24";

const SANITY_WRITE_TOKEN =
  process.env.SANITY_API_WRITE_TOKEN?.trim() ||
  process.env.SANITY_API_TOKEN?.trim() ||
  "";

// ============================================================================
// SANITY CLIENT
// ============================================================================

if (!SANITY_WRITE_TOKEN) {
  throw new Error(
    "SANITY_API_WRITE_TOKEN atau SANITY_API_TOKEN belum dikonfigurasi."
  );
}

export const paymentSanityClient = createClient({
  projectId: SANITY_PROJECT_ID,
  dataset: SANITY_DATASET,
  apiVersion: SANITY_API_VERSION,
  useCdn: false,
  token: SANITY_WRITE_TOKEN,
});

// ============================================================================
// TYPES
// ============================================================================

export type CasakuStatus =
  | "pending"
  | "paid"
  | "expired"
  | "cancel";

export interface DonationTransaction {
  _id: string;
  _rev?: string;

  orderId?: string;

  casakuTransactionId?: string;
  transactionId?: string;

  donorName?: string;
  donorPhone?: string;
  donorEmail?: string;

  amount?: number;
  paymentAmount?: number;
  totalAmount?: number;
  paidAmount?: number;

  status?: string;

  paymentProvider?: string;
  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  paymentVerified?: boolean;

  paidAt?: string | null;
  expiresAt?: string | null;
  expiredAt?: string | null;

  fundraiserPhone?: string;

  campaignSlug?: string;
  programSlug?: string;
  slug?: string;

  programId?: string;
  programTitle?: string;

  programCreditedAt?: string;
  fundraiserCreditedAt?: string;
}

interface ProgramDocument {
  _id: string;
  _rev?: string;
  title?: string;
  slug?: string;
}

interface FundraiserDocument {
  _id: string;
  _rev?: string;

  phone?: string;
  status?: string;

  feePercentage?: number;
  supportedProgramIds?: string[];

  totalDanaDihimpun?: number;
  totalTransaksiSukses?: number;
  totalFee?: number;
  sisaSaldoFee?: number;
  feePaid?: number;
}

export interface CasakuCheckResult {
  status: CasakuStatus;
  transactionId: string;
  amount: number;
  paidAt: string | null;
  expiredAt: string | null;
  packageName: string;
  appName: string;
}

export interface CreditResult {
  credited: boolean;
  reason: string;
  feeAmount?: number;
}

// ============================================================================
// HELPERS
// ============================================================================

function cleanText(
  value: unknown,
  maxLength = 500
): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

function safeNumber(value: unknown): number {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return number;
}

function firstPositiveNumber(
  ...values: unknown[]
): number {
  for (const value of values) {
    const number = safeNumber(value);

    if (number > 0) {
      return number;
    }
  }

  return 0;
}

function normalizePhone(value: unknown): string {
  let phone = cleanText(value, 30).replace(/\D/g, "");

  if (phone.startsWith("62")) {
    phone = `0${phone.slice(2)}`;
  } else if (phone.startsWith("8")) {
    phone = `0${phone}`;
  }

  return phone;
}

function normalizeCasakuStatus(
  value: unknown
): CasakuStatus {
  const status = cleanText(value, 50).toLowerCase();

  if (
    [
      "paid",
      "success",
      "successful",
      "settlement",
      "settled",
      "completed",
    ].includes(status)
  ) {
    return "paid";
  }

  if (["expired", "expire"].includes(status)) {
    return "expired";
  }

  if (
    ["cancel", "cancelled", "canceled"].includes(status)
  ) {
    return "cancel";
  }

  return "pending";
}

function formatDonationDate(value: string): string {
  try {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(date);
  } catch {
    return value;
  }
}

function getCasakuTransactionId(
  transaction: DonationTransaction
): string {
  return cleanText(
    transaction.casakuTransactionId ||
      transaction.transactionId,
    250
  );
}

function getDonationAmount(
  transaction: DonationTransaction
): number {
  return safeNumber(transaction.amount);
}

function getExpectedPaymentAmount(
  transaction: DonationTransaction
): number {
  return firstPositiveNumber(
    transaction.totalAmount,
    transaction.paymentAmount,
    transaction.amount
  );
}

function requireRevision(
  transaction: DonationTransaction
): string {
  if (!transaction._rev) {
    throw new Error(
      "Revision transaksi Sanity tidak ditemukan."
    );
  }

  return transaction._rev;
}

function getProgramSlug(
  transaction: DonationTransaction
): string {
  return cleanText(
    transaction.programSlug ||
      transaction.campaignSlug ||
      transaction.slug,
    200
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

// ============================================================================
// DONATION PROJECTION
// ============================================================================

const DONATION_PROJECTION = `
  _id,
  _rev,

  orderId,
  transactionId,
  casakuTransactionId,

  donorName,
  donorPhone,
  donorEmail,

  amount,
  paymentAmount,
  totalAmount,
  paidAmount,

  status,

  paymentProvider,
  paymentMethod,
  gatewayPaymentMethod,
  paymentVerified,

  paidAt,
  expiresAt,
  expiredAt,

  fundraiserPhone,

  campaignSlug,
  programSlug,
  slug,

  programCreditedAt,
  fundraiserCreditedAt,

  "programId": programName->_id,
  "programTitle": programName->title
`;

// ============================================================================
// GET DONATION BY ORDER ID
// ============================================================================

export async function getDonationByOrderId(
  orderId: string
): Promise<DonationTransaction | null> {
  const normalizedOrderId = cleanText(orderId, 250);

  if (!normalizedOrderId) {
    return null;
  }

  return paymentSanityClient.fetch<DonationTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      orderId == $orderId
    ][0]{
      ${DONATION_PROJECTION}
    }`,
    {
      orderId: normalizedOrderId,
    }
  );
}

// ============================================================================
// GET DONATION BY CASAKU TRANSACTION ID
// ============================================================================

export async function getDonationByTransactionId(
  transactionId: string
): Promise<DonationTransaction | null> {
  const normalizedId = cleanText(transactionId, 250);

  if (!normalizedId) {
    return null;
  }

  return paymentSanityClient.fetch<DonationTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      (
        casakuTransactionId == $transactionId ||
        transactionId == $transactionId
      )
    ][0]{
      ${DONATION_PROJECTION}
    }`,
    {
      transactionId: normalizedId,
    }
  );
}

// ============================================================================
// GET DONATION BY SANITY ID
// ============================================================================

export async function getDonationById(
  id: string
): Promise<DonationTransaction | null> {
  const normalizedId = cleanText(id, 250);

  if (!normalizedId) {
    return null;
  }

  return paymentSanityClient.fetch<DonationTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      ${DONATION_PROJECTION}
    }`,
    {
      id: normalizedId,
    }
  );
}

// ============================================================================
// GET PROGRAM BY SLUG
// ============================================================================

async function getProgramBySlug(
  slug: string
): Promise<ProgramDocument | null> {
  const normalizedSlug = cleanText(slug, 200);

  if (!normalizedSlug) {
    return null;
  }

  return paymentSanityClient.fetch<ProgramDocument | null>(
    `*[
      _type == "program" &&
      slug.current == $slug
    ][0]{
      _id,
      _rev,
      title,
      "slug": slug.current
    }`,
    {
      slug: normalizedSlug,
    }
  );
}

// ============================================================================
// REPAIR PROGRAM REFERENCE
// ============================================================================

async function ensureProgramReference(
  transaction: DonationTransaction
): Promise<DonationTransaction> {
  if (transaction.programId) {
    return transaction;
  }

  const slug = getProgramSlug(transaction);

  if (!slug) {
    return transaction;
  }

  const program = await getProgramBySlug(slug);

  if (!program) {
    console.warn(
      "[CASAKU] Program tidak ditemukan berdasarkan slug:",
      slug
    );

    return transaction;
  }

  try {
    await paymentSanityClient
      .patch(transaction._id)
      .ifRevisionId(requireRevision(transaction))
      .set({
        programName: {
          _type: "reference",
          _ref: program._id,
        },
        programSlug: slug,
      })
      .commit();
  } catch (error) {
    // Kemungkinan proses lain sudah memperbaiki referensinya.
    const refreshed = await getDonationById(
      transaction._id
    );

    if (!refreshed?.programId) {
      throw error;
    }

    return refreshed;
  }

  const refreshed = await getDonationById(
    transaction._id
  );

  if (!refreshed) {
    throw new Error(
      "Transaksi tidak ditemukan setelah perbaikan referensi program."
    );
  }

  return refreshed;
}

// ============================================================================
// CHECK CASAKU TRANSACTION
// ============================================================================

export async function checkCasakuTransaction(
  transactionId: string
): Promise<CasakuCheckResult> {
  const licenseKey =
    process.env.CASAKU_LICENSE_KEY?.trim();

  if (!licenseKey) {
    throw new Error(
      "CASAKU_LICENSE_KEY belum dikonfigurasi."
    );
  }

  const normalizedId = cleanText(transactionId, 250);

  if (!normalizedId) {
    throw new Error(
      "ID transaksi Casaku kosong."
    );
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, CASAKU_TIMEOUT_MS);

  try {
    const response = await fetch(CASAKU_STATUS_URL, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-license-key": licenseKey,
      },

      body: JSON.stringify({
        transactionId: normalizedId,
      }),

      cache: "no-store",
      signal: controller.signal,
    });

    const raw = await response.text();

    let json: any;

    try {
      json = raw ? JSON.parse(raw) : null;
    } catch {
      throw new Error(
        `Respons Casaku bukan JSON valid. HTTP ${response.status}.`
      );
    }

    if (!response.ok) {
      const providerMessage = cleanText(
        json?.message ||
          json?.error ||
          json?.errors?.[0]?.message,
        500
      );

      throw new Error(
        `Casaku HTTP ${response.status}: ${
          providerMessage || "Gagal memeriksa transaksi."
        }`
      );
    }

    if (!json || typeof json !== "object") {
      throw new Error(
        "Respons pemeriksaan status Casaku kosong."
      );
    }

    if (
      json.success === false ||
      json.status === false
    ) {
      throw new Error(
        cleanText(
          json.message ||
            json.error ||
            "Casaku menolak pemeriksaan transaksi.",
          500
        )
      );
    }

    const data =
      json.data && typeof json.data === "object"
        ? json.data
        : json.result &&
            typeof json.result === "object"
          ? json.result
          : json;

    const returnedTransactionId = cleanText(
      data.transactionId ||
        data.transaction_id,
      250
    );

    if (
      returnedTransactionId &&
      returnedTransactionId !== normalizedId
    ) {
      throw new Error(
        "ID transaksi yang dikembalikan Casaku tidak cocok."
      );
    }

    const returnedAmount = firstPositiveNumber(
      data.totalAmount,
      data.total_amount,
      data.paidAmount,
      data.paid_amount,
      data.amount
    );

    const statusValue =
      data.status ||
      data.paymentStatus ||
      data.payment_status ||
      data.transactionStatus ||
      data.transaction_status;

    const paidAtValue =
      data.paidAt ||
      data.paid_at ||
      data.settledAt ||
      data.settled_at;

    const expiredAtValue =
      data.expiredAt ||
      data.expired_at;

    return {
      status: normalizeCasakuStatus(statusValue),

      transactionId: normalizedId,

      amount: returnedAmount,

      paidAt:
        cleanText(paidAtValue, 100) || null,

      expiredAt:
        cleanText(expiredAtValue, 100) || null,

      packageName: cleanText(
        data.packageName || data.package_name,
        150
      ),

      appName: cleanText(
        data.appName || data.app_name,
        150
      ),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      throw new Error(
        "Permintaan pemeriksaan status Casaku timeout."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// SUPABASE MIRROR
// ============================================================================

async function syncSupabaseStatus(
  orderId: string | undefined,
  status: "pending" | "success" | "failed"
): Promise<void> {
  const normalizedOrderId = cleanText(orderId, 250);

  if (!normalizedOrderId) {
    return;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      "[CASAKU] Supabase tidak disinkronkan: konfigurasi belum lengkap."
    );

    return;
  }

  try {
    const supabase = createSupabaseClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { error } = await supabase
      .from("donations")
      .update({
        status,
      })
      .eq("invoice_id", normalizedOrderId);

    if (error) {
      console.error(
        "[CASAKU] Supabase sync gagal:",
        error.message
      );
    }
  } catch (error) {
    console.error(
      "[CASAKU] Supabase sync error:",
      getErrorMessage(error)
    );
  }
}

// ============================================================================
// MARK PAYMENT SUCCESS
// ============================================================================

async function markTransactionSuccess(
  transaction: DonationTransaction,
  result: CasakuCheckResult
): Promise<void> {
  const donationAmount =
    getDonationAmount(transaction);

  const expectedAmount =
    getExpectedPaymentAmount(transaction);

  if (donationAmount <= 0) {
    throw new Error(
      "Nominal donasi tidak valid."
    );
  }

  if (expectedAmount <= 0) {
    throw new Error(
      "Nominal pembayaran transaksi tidak valid."
    );
  }

  if (result.amount <= 0) {
    throw new Error(
      "Casaku tidak mengembalikan nominal pembayaran. Transaksi tidak dapat diverifikasi."
    );
  }

  if (result.amount !== expectedAmount) {
    throw new Error(
      `Nominal pembayaran tidak cocok. Tersimpan: ${expectedAmount}, Casaku: ${result.amount}.`
    );
  }

  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan sebelum settlement."
    );
  }

  if (latest.status === "success") {
    await syncSupabaseStatus(
      latest.orderId,
      "success"
    );

    return;
  }

  const paidAt =
    result.paidAt ||
    latest.paidAt ||
    new Date().toISOString();

  const patch: Record<string, unknown> = {
    status: "success",
    paymentProvider: "casaku",
    paymentVerified: true,
    paidAt,
    paidAmount: result.amount,
    updatedAt: new Date().toISOString(),
  };

  if (
    !latest.casakuTransactionId &&
    latest.transactionId
  ) {
    patch.casakuTransactionId =
      latest.transactionId;
  }

  try {
    await paymentSanityClient
      .patch(latest._id)
      .ifRevisionId(requireRevision(latest))
      .set(patch)
      .commit();
  } catch (error) {
    const after = await getDonationById(latest._id);

    if (after?.status !== "success") {
      throw error;
    }
  }

  await syncSupabaseStatus(
    latest.orderId,
    "success"
  );
}

// ============================================================================
// MARK PAYMENT FAILED
// ============================================================================

async function markTransactionFailed(
  transaction: DonationTransaction,
  result: CasakuCheckResult
): Promise<void> {
  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan saat memperbarui status gagal."
    );
  }

  // Jangan pernah menurunkan status success menjadi failed.
  if (latest.status === "success") {
    await syncSupabaseStatus(
      latest.orderId,
      "success"
    );

    return;
  }

  const patch: Record<string, unknown> = {
    status: "failed",
    paymentProvider: "casaku",
    updatedAt: new Date().toISOString(),
  };

  if (result.expiredAt) {
    patch.expiresAt = result.expiredAt;
    patch.expiredAt = result.expiredAt;
  }

  try {
    await paymentSanityClient
      .patch(latest._id)
      .ifRevisionId(requireRevision(latest))
      .set(patch)
      .commit();
  } catch (error) {
    const after = await getDonationById(latest._id);

    if (after?.status === "success") {
      await syncSupabaseStatus(
        after.orderId,
        "success"
      );

      return;
    }

    throw error;
  }

  await syncSupabaseStatus(
    latest.orderId,
    "failed"
  );
}

// ============================================================================
// CHECK EXISTING DONOR
// ============================================================================

async function programDonorAlreadyExists(
  programId: string,
  transaction: DonationTransaction
): Promise<boolean> {
  const transactionId =
    getCasakuTransactionId(transaction);

  const orderId = cleanText(
    transaction.orderId,
    250
  );

  if (!transactionId && !orderId) {
    return false;
  }

  const result = await paymentSanityClient.fetch<{
    alreadyExists: boolean;
  }>(
    `*[
      _type == "program" &&
      _id == $programId
    ][0]{
      "alreadyExists": count(
        donors[
          (
            $transactionId != "" &&
            transactionId == $transactionId
          )
          ||
          (
            $orderId != "" &&
            orderId == $orderId
          )
        ]
      ) > 0
    }`,
    {
      programId,
      transactionId,
      orderId,
    }
  );

  return result?.alreadyExists === true;
}

// ============================================================================
// CREDIT PROGRAM
// ============================================================================

async function creditProgram(
  transaction: DonationTransaction
): Promise<CreditResult> {
  let current = await getDonationById(
    transaction._id
  );

  if (!current) {
    throw new Error(
      "Transaksi tidak ditemukan saat credit program."
    );
  }

  if (current.programCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  if (current.status !== "success") {
    return {
      credited: false,
      reason: "payment_not_success",
    };
  }

  // Perbaiki referensi untuk transaksi lama yang belum memiliki programName.
  current = await ensureProgramReference(current);

  if (!current.programId) {
    return {
      credited: false,
      reason: "no_program_reference",
    };
  }

  const amount = getDonationAmount(current);

  if (amount <= 0) {
    return {
      credited: false,
      reason: "invalid_amount",
    };
  }

  const transactionId =
    getCasakuTransactionId(current);

  // Pemulihan transaksi lama: jika donor sudah tercatat,
  // cukup pasang marker tanpa menambahkan saldo kembali.
  const donorExists = await programDonorAlreadyExists(
    current.programId,
    current
  );

  if (donorExists) {
    try {
      await paymentSanityClient
        .patch(current._id)
        .ifRevisionId(requireRevision(current))
        .set({
          programCreditedAt: new Date().toISOString(),
        })
        .commit();
    } catch (error) {
      const refreshed = await getDonationById(
        current._id
      );

      if (!refreshed?.programCreditedAt) {
        throw error;
      }
    }

    return {
      credited: false,
      reason: "donor_already_exists",
    };
  }

  const donor = {
    _key: randomUUID(),
    _type: "verifiedDonor",

    name:
      cleanText(current.donorName, 150) ||
      "Hamba Allah",

    amount,

    date: formatDonationDate(
      current.paidAt ||
        new Date().toISOString()
    ),

    orderId: current.orderId || "",

    transactionId,
  };

  const creditedAt = new Date().toISOString();

  // Penambahan saldo dan marker dilakukan dalam satu transaksi Sanity.
  // Revision transaksi mencegah dua proses merekonsiliasi transaksi
  // yang sama dan sama-sama menambahkan saldo.
  try {
    await paymentSanityClient
      .transaction()
      .patch(current.programId, (patch) =>
        patch
          .setIfMissing({
            collectedAmount: 0,
            collectedRaw: 0,
            donors: [],
          })
          .inc({
            collectedAmount: amount,
            collectedRaw: amount,
          })
          .append("donors", [donor])
      )
      .patch(current._id, (patch) =>
        patch
          .ifRevisionId(requireRevision(current))
          .set({
            programCreditedAt: creditedAt,
          })
      )
      .commit();

    return {
      credited: true,
      reason: "credited",
    };
  } catch (error) {
    const after = await getDonationById(
      current._id
    );

    if (after?.programCreditedAt) {
      return {
        credited: false,
        reason: "already_credited",
      };
    }

    throw error;
  }
}

// ============================================================================
// CREDIT FUNDRAISER
// ============================================================================

async function creditFundraiser(
  transaction: DonationTransaction
): Promise<CreditResult> {
  const current = await getDonationById(
    transaction._id
  );

  if (!current) {
    throw new Error(
      "Transaksi tidak ditemukan saat credit fundraiser."
    );
  }

  if (current.fundraiserCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  if (current.status !== "success") {
    return {
      credited: false,
      reason: "payment_not_success",
    };
  }

  const fundraiserPhone = normalizePhone(
    current.fundraiserPhone
  );

  if (!fundraiserPhone) {
    return {
      credited: false,
      reason: "no_fundraiser",
    };
  }

  const phone62 = fundraiserPhone.startsWith("0")
    ? `62${fundraiserPhone.slice(1)}`
    : fundraiserPhone;

  const phonePlus62 = `+${phone62}`;

  const fundraiser =
    await paymentSanityClient.fetch<FundraiserDocument | null>(
      `*[
        _type == "fundraiser" &&
        (
          phone == $phone0 ||
          phone == $phone62 ||
          phone == $phonePlus62
        )
      ][0]{
        _id,
        _rev,

        phone,
        status,

        feePercentage,

        "supportedProgramIds":
          supportedPrograms[]._ref,

        totalDanaDihimpun,
        totalTransaksiSukses,

        totalFee,
        sisaSaldoFee,
        feePaid
      }`,
      {
        phone0: fundraiserPhone,
        phone62,
        phonePlus62,
      }
    );

  if (!fundraiser) {
    return {
      credited: false,
      reason: "fundraiser_not_found",
    };
  }

  if (
    fundraiser.status &&
    fundraiser.status !== "active"
  ) {
    return {
      credited: false,
      reason: "fundraiser_inactive",
    };
  }

  if (
    Array.isArray(fundraiser.supportedProgramIds) &&
    fundraiser.supportedProgramIds.length > 0 &&
    current.programId &&
    !fundraiser.supportedProgramIds.includes(
      current.programId
    )
  ) {
    return {
      credited: false,
      reason: "program_not_supported",
    };
  }

  const donationAmount =
    getDonationAmount(current);

  if (donationAmount <= 0) {
    return {
      credited: false,
      reason: "invalid_amount",
    };
  }

  const feePercentage = Math.max(
    0,
    Math.min(
      100,
      safeNumber(fundraiser.feePercentage)
    )
  );

  const feeAmount = Math.round(
    donationAmount * (feePercentage / 100)
  );

  const creditedAt = new Date().toISOString();

  try {
    await paymentSanityClient
      .transaction()
      .patch(fundraiser._id, (patch) =>
        patch
          .setIfMissing({
            totalDanaDihimpun: 0,
            totalTransaksiSukses: 0,
            totalFee: 0,
            sisaSaldoFee: 0,
            feePaid: 0,
          })
          .inc({
            totalDanaDihimpun: donationAmount,
            totalTransaksiSukses: 1,
            totalFee: feeAmount,
            sisaSaldoFee: feeAmount,
          })
          .set({
            updatedAt: creditedAt,
          })
      )
      .patch(current._id, (patch) =>
        patch
          .ifRevisionId(requireRevision(current))
          .set({
            fundraiserCreditedAt: creditedAt,
          })
      )
      .commit();

    return {
      credited: true,
      reason: "credited",
      feeAmount,
    };
  } catch (error) {
    const after = await getDonationById(
      current._id
    );

    if (after?.fundraiserCreditedAt) {
      return {
        credited: false,
        reason: "already_credited",
        feeAmount,
      };
    }

    throw error;
  }
}

// ============================================================================
// ENSURE DONATION CREDITS
// ============================================================================

export async function ensureDonationCredits(
  transaction: DonationTransaction
) {
  let current = await getDonationById(
    transaction._id
  );

  if (!current) {
    throw new Error(
      "Transaksi donasi tidak ditemukan."
    );
  }

  if (current.status !== "success") {
    return {
      program: {
        credited: false,
        reason: "payment_not_success",
      } as CreditResult,

      fundraiser: {
        credited: false,
        reason: "payment_not_success",
      } as CreditResult,
    };
  }

  // Pastikan transaksi mempunyai referensi program.
  current = await ensureProgramReference(current);

  const program = await creditProgram(current);

  // Ambil data terbaru sebelum memproses fundraiser.
  const refreshed = await getDonationById(
    current._id
  );

  if (!refreshed) {
    throw new Error(
      "Transaksi tidak ditemukan setelah credit program."
    );
  }

  const fundraiser =
    await creditFundraiser(refreshed);

  return {
    program,
    fundraiser,
  };
}

// ============================================================================
// RECONCILE ONE TRANSACTION
// ============================================================================

export async function reconcileDonation(
  transaction: DonationTransaction
) {
  let current = await getDonationById(
    transaction._id
  );

  if (!current) {
    throw new Error(
      "Transaksi donasi tidak ditemukan di Sanity."
    );
  }

  // --------------------------------------------------------------------------
  // SUDAH SUCCESS
  // --------------------------------------------------------------------------

  if (current.status === "success") {
    const credits =
      await ensureDonationCredits(current);

    return {
      status: "success" as const,
      casakuStatus: "paid" as CasakuStatus,
      credits,
      transaction: await getDonationById(current._id),
    };
  }

  // --------------------------------------------------------------------------
  // VALIDASI ID CASAKU
  // --------------------------------------------------------------------------

  const transactionId =
    getCasakuTransactionId(current);

  if (!transactionId) {
    throw new Error(
      "ID transaksi Casaku tidak ditemukan. Periksa casakuTransactionId atau transactionId di Sanity."
    );
  }

  // --------------------------------------------------------------------------
  // CHECK STATUS KE CASAKU
  // --------------------------------------------------------------------------

  const casaku = await checkCasakuTransaction(
    transactionId
  );

  // --------------------------------------------------------------------------
  // PAID
  // --------------------------------------------------------------------------

  if (casaku.status === "paid") {
    await markTransactionSuccess(
      current,
      casaku
    );

    current = await getDonationById(current._id);

    if (!current) {
      throw new Error(
        "Transaksi tidak ditemukan setelah settlement pembayaran."
      );
    }

    if (current.status !== "success") {
      throw new Error(
        "Status pembayaran belum berhasil diperbarui di Sanity."
      );
    }

    const credits =
      await ensureDonationCredits(current);

    return {
      status: "success" as const,
      casakuStatus: "paid" as CasakuStatus,
      credits,
      transaction: await getDonationById(current._id),
    };
  }

  // --------------------------------------------------------------------------
  // EXPIRED / CANCEL
  // --------------------------------------------------------------------------

  if (
    casaku.status === "expired" ||
    casaku.status === "cancel"
  ) {
    await markTransactionFailed(
      current,
      casaku
    );

    const latest = await getDonationById(
      current._id
    );

    // Jika pembayaran sukses melalui webhook pada saat bersamaan,
    // status sukses tetap dipertahankan.
    if (latest?.status === "success") {
      const credits =
        await ensureDonationCredits(latest);

      return {
        status: "success" as const,
        casakuStatus: "paid" as CasakuStatus,
        credits,
        transaction: await getDonationById(current._id),
      };
    }

    return {
      status: "failed" as const,
      casakuStatus: casaku.status,
      credits: null,
      transaction: latest,
    };
  }

  // --------------------------------------------------------------------------
  // PENDING
  // --------------------------------------------------------------------------

  return {
    status: "pending" as const,
    casakuStatus: "pending" as CasakuStatus,
    credits: null,
    transaction: await getDonationById(current._id),
  };
}


// ============================================================================
// GET PENDING CASAKU DONATIONS
// ============================================================================

export async function getPendingCasakuDonations(
  limit = 50
): Promise<DonationTransaction[]> {
  const safeLimit = Math.max(
    1,
    Math.min(100, Math.floor(limit))
  );

  return paymentSanityClient.fetch<DonationTransaction[]>(
    `*[
      _type == "donationTransaction" &&
      status == "pending" &&
      (
        paymentProvider == "casaku" ||
        paymentProvider == "Casaku" ||
        paymentProvider == "CASAKU"
      ) &&
      (
        defined(casakuTransactionId) ||
        defined(transactionId)
      )
    ]
    | order(_createdAt asc)
    [0...$limit] {
      ${DONATION_PROJECTION}
    }`,
    { limit: safeLimit }
  );
}

// ============================================================================
// RECONCILE ALL PENDING CASAKU DONATIONS
// ============================================================================

export interface CasakuBatchResult {
  checked: number;
  paid: number;
  pending: number;
  failed: number;
  errors: number;
  results: Array<{
    orderId: string;
    transactionId: string;
    status: string;
    message?: string;
  }>;
}

export async function reconcilePendingCasakuDonations(
  limit = 50
): Promise<CasakuBatchResult> {
  const transactions =
    await getPendingCasakuDonations(limit);

  const summary: CasakuBatchResult = {
    checked: 0,
    paid: 0,
    pending: 0,
    failed: 0,
    errors: 0,
    results: [],
  };

  for (const transaction of transactions) {
    const orderId = cleanText(
      transaction.orderId,
      250
    );

    const transactionId =
      getCasakuTransactionId(transaction);

    try {
      const result = await reconcileDonation(transaction);

      summary.checked++;

      if (result.status === "success") {
        summary.paid++;
      } else if (result.status === "pending") {
        summary.pending++;
      } else {
        summary.failed++;
      }

      summary.results.push({
        orderId,
        transactionId,
        status: result.status,
      });
    } catch (error) {
      summary.checked++;
      summary.errors++;

      summary.results.push({
        orderId,
        transactionId,
        status: "error",
        message: getErrorMessage(error),
      });

      console.error(
        "[CASAKU CRON] Gagal merekonsiliasi transaksi:",
        {
          orderId,
          transactionId,
          error: getErrorMessage(error),
        }
      );
    }
  }

  return summary;
}
