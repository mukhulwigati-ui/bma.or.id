import { randomUUID } from "node:crypto";
import { canonicalFilter, logicalRecordId } from "../sanity-storage-compat";
import { privateStorageEnabled } from "../private-storage-stage2";
import { appendPrivateProgramCredit, hasProgramCredit, loadProgramCreditState } from "../private-program-ledger";
import { buildPushJob } from "../fundraiser/push-queue";
import { resolveCommissionRate, normalizePhone as normalizeFundraiserPhone } from "../fundraiser/core";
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
  | "success"
  | "expired"
  | "cancel"
  | "failed";

export interface DonationTransaction {
  _id: string;
  bmaLegacyId?: string;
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
  gateway?: string;

  paymentMethod?: string;
  gatewayPaymentMethod?: string;
  paymentVerified?: boolean;

  paymentPackageName?: string;
  paymentAppName?: string;

  paidAt?: string | null;
  expiresAt?: string | null;
  expiredAt?: string | null;

  fundraiserPhone?: string;

  campaignSlug?: string;
  programSlug?: string;
  slug?: string;

  programId?: string;
  programTitle?: string;

  webhookReceivedAt?: string;
  programCreditedAt?: string;
  fundraiserCreditedAt?: string;

  lastCasakuCheckAt?: string;
}

interface ProgramDocument {
  _id: string;
  _rev?: string;
  title?: string;
  slug?: string;
}

interface FundraiserDocument {
  _id: string;
  bmaLegacyId?: string;
  _rev?: string;

  phone?: string;
  status?: string;
  supabaseUserId?: string;
  waVersion?: string;
  waRevoked?: boolean;

  fundraiserType?: string;
  commissionRate?: number;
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
// KOMISI FUNDRAISER
// ============================================================================

// Tim BMA mendapat 20%, fundraiser non-BMA (freelancer) 10%.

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
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const number = Number(value);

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
): CasakuStatus | null {
  const status = cleanText(value, 50).toLowerCase();

  if (
    [
      "paid",
      "success",
      "successful",
      "settlement",
      "settled",
      "completed",
      "berhasil",
      "sukses",
      "lunas",
      "done",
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

  if (["failed", "failure"].includes(status)) {
    return "failed";
  }

  if (
    [
      "pending",
      "unpaid",
      "waiting",
      "created",
      "active",
      "process",
      "processing",
      "menunggu",
    ].includes(status)
  ) {
    return "pending";
  }

  return null;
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

// Casaku bisa mengembalikan nominal dasar (amount) ATAU nominal + kode unik
// (totalAmount). Keduanya adalah nominal sah untuk transaksi yang sama,
// jadi keduanya diterima. Verifikasi tetap terikat ke transactionId Casaku.
function getAcceptablePaymentAmounts(
  transaction: DonationTransaction
): number[] {
  return Array.from(
    new Set(
      [
        transaction.totalAmount,
        transaction.paymentAmount,
        transaction.amount,
      ]
        .map(safeNumber)
        .filter((value) => value > 0)
    )
  );
}

function assertPaymentAmountMatches(
  transaction: DonationTransaction,
  receivedAmount: number
): void {
  const acceptable =
    getAcceptablePaymentAmounts(transaction);

  if (acceptable.length === 0) {
    throw new Error(
      "Nominal pembayaran transaksi tidak valid."
    );
  }

  if (!acceptable.includes(receivedAmount)) {
    throw new Error(
      `Nominal pembayaran tidak cocok. Tersimpan: ${acceptable.join(
        " / "
      )}, Casaku: ${receivedAmount}.`
    );
  }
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

function isPaymentSuccess(
  transaction: DonationTransaction
): boolean {
  return (
    cleanText(transaction.status, 30).toLowerCase() ===
    "success"
  );
}

function isCasakuProvider(
  transaction: DonationTransaction
): boolean {
  return (
    cleanText(
      transaction.paymentProvider,
      50
    ).toLowerCase() === "casaku" ||
    cleanText(
      transaction.gateway,
      50
    ).toLowerCase() === "casaku"
  );
}

function assertCasakuProvider(
  transaction: DonationTransaction
): void {
  if (!isCasakuProvider(transaction)) {
    throw new Error(
      "Transaksi ditemukan, tetapi bukan transaksi provider Casaku."
    );
  }
}

// ============================================================================
// DONATION PROJECTION
// ============================================================================

const DONATION_PROJECTION = `
  _id,
  bmaLegacyId,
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
  gateway,
  paymentMethod,
  gatewayPaymentMethod,
  paymentVerified,

  paymentPackageName,
  paymentAppName,

  paidAt,
  expiresAt,
  expiredAt,

  fundraiserPhone,

  campaignSlug,
  programSlug,
  slug,

  webhookReceivedAt,
  programCreditedAt,
  fundraiserCreditedAt,

  lastCasakuCheckAt,

  "programId": programName->_id,
  "programTitle": programName->title
`;

// ============================================================================
// GETTERS
// ============================================================================

async function getUniqueDonation(condition: string, params: Record<string, string>): Promise<DonationTransaction|null> {
  // Whitelisted conditions are internal constants only, and all user input is parameterized.
  const rows=await paymentSanityClient.fetch<DonationTransaction[]>(
    `*[_type=="donationTransaction" && (${canonicalFilter}) && (${condition})][0...2]{${DONATION_PROJECTION}}`,
    params,{cache:"no-store"}
  );
  if(rows.length>1) throw new Error("Canonical donation lookup conflict");
  return rows[0]||null;
}

export async function getDonationByOrderId(orderId:string):Promise<DonationTransaction|null> {
  const id=cleanText(orderId,250);
  return id?getUniqueDonation("orderId == $id",{id}):null;
}
export async function getDonationByTransactionId(transactionId:string):Promise<DonationTransaction|null> {
  const id=cleanText(transactionId,250);
  return id?getUniqueDonation("casakuTransactionId == $id || transactionId == $id",{id}):null;
}
export async function getDonationById(id:string):Promise<DonationTransaction|null> {
  const value=cleanText(id,250);
  return value?getUniqueDonation("_id == $id || bmaLegacyId == $id",{id:value}):null;
}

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
    throw new Error("ID transaksi Casaku kosong.");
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
      data.status ??
      data.paymentStatus ??
      data.payment_status ??
      data.transactionStatus ??
      data.transaction_status;

    const normalizedStatus =
      normalizeCasakuStatus(statusValue);

    if (!normalizedStatus) {
      throw new Error(
        `Status Casaku tidak dikenali: ${
          cleanText(statusValue, 100) || "kosong"
        }. Transaksi tidak akan diubah.`
      );
    }

    const paidAtValue =
      data.paidAt ||
      data.paid_at ||
      data.settledAt ||
      data.settled_at;

    const expiredAtValue =
      data.expiredAt ||
      data.expired_at;

    return {
      status: normalizedStatus,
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

    let { data, error } = await supabase
      .from("donations")
      .update({ status })
      .eq("invoice_id", normalizedOrderId)
      .select();

    // Kolom invoice_id tidak ada, atau tidak ada baris yang cocok:
    // coba kolom order_id (checkout mencoba keduanya saat insert).
    if (
      (error && error.message.includes("invoice_id")) ||
      (!error && (!data || data.length === 0))
    ) {
      const retry = await supabase
        .from("donations")
        .update({ status })
        .eq("order_id", normalizedOrderId)
        .select();

      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error(
        "[CASAKU] Supabase sync gagal:",
        error.message
      );
    } else if (!data || data.length === 0) {
      console.warn(
        "[CASAKU] Supabase: tidak ada baris donasi yang cocok untuk order:",
        normalizedOrderId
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
  assertCasakuProvider(transaction);

  const donationAmount =
    getDonationAmount(transaction);

  if (donationAmount <= 0) {
    throw new Error("Nominal donasi tidak valid.");
  }

  if (result.amount <= 0) {
    throw new Error(
      "Casaku tidak mengembalikan nominal pembayaran. Transaksi tidak dapat diverifikasi."
    );
  }

  assertPaymentAmountMatches(
    transaction,
    result.amount
  );

  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan sebelum settlement."
    );
  }

  assertCasakuProvider(latest);

  if (isPaymentSuccess(latest)) {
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

  // paymentMethod TIDAK ditimpa di sini: nilai asli (qris / ewallet)
  // sudah disimpan saat checkout dan tidak boleh berubah menjadi "qris".
  const patch: Record<string, unknown> = {
    status: "success",
    paymentProvider: "casaku",
    gateway: "casaku",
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

  if (result.packageName) {
    patch.paymentPackageName =
      result.packageName;
  }

  if (result.appName) {
    patch.paymentAppName =
      result.appName;
  }

  try {
    await paymentSanityClient
      .patch(latest._id)
      .ifRevisionId(requireRevision(latest))
      .set(patch)
      .commit();
  } catch (error) {
    const after = await getDonationById(latest._id);

    if (!after || !isPaymentSuccess(after)) {
      throw error;
    }

    assertCasakuProvider(after);
  }

  await syncSupabaseStatus(
    latest.orderId,
    "success"
  );
}

// ============================================================================
// SETTLE PAYMENT FROM VERIFIED CASAKU WEBHOOK
// ============================================================================

export async function settleCasakuWebhook({
  transactionId,
  amount,
  paidAt,
  packageName,
  appName,
}: {
  transactionId: string;
  amount: number;
  paidAt?: string | null;
  packageName?: string;
  appName?: string;
}) {
  const normalizedTransactionId = cleanText(
    transactionId,
    250
  );

  const receivedAmount = safeNumber(amount);

  if (!normalizedTransactionId) {
    throw new Error(
      "ID transaksi Casaku dari webhook kosong."
    );
  }

  if (receivedAmount <= 0) {
    throw new Error(
      "Nominal pembayaran dari webhook tidak valid."
    );
  }

  const transaction = await getDonationByTransactionId(
    normalizedTransactionId
  );

  if (!transaction) {
    throw new Error(
      "Transaksi Casaku tidak ditemukan di Sanity."
    );
  }

  assertCasakuProvider(transaction);

  assertPaymentAmountMatches(
    transaction,
    receivedAmount
  );

  await markTransactionSuccess(transaction, {
    status: "paid",
    transactionId: normalizedTransactionId,
    amount: receivedAmount,
    paidAt: cleanText(paidAt, 100) || null,
    expiredAt: null,
    packageName: cleanText(packageName, 150),
    appName: cleanText(appName, 150),
  });

  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan setelah settlement webhook."
    );
  }

  assertCasakuProvider(latest);

  if (!isPaymentSuccess(latest)) {
    throw new Error(
      "Status pembayaran belum berhasil diperbarui di Sanity."
    );
  }

  const credits = await ensureDonationCredits(latest);

  const finalTransaction = await getDonationById(
    latest._id
  );

  return {
    success: true as const,
    transaction: finalTransaction,
    credits,
  };
}

// ============================================================================
// MARK PAYMENT FAILED / EXPIRED / CANCELLED
// ============================================================================

async function markTransactionFailed(
  transaction: DonationTransaction,
  result: CasakuCheckResult
): Promise<void> {
  assertCasakuProvider(transaction);

  const latest = await getDonationById(
    transaction._id
  );

  if (!latest) {
    throw new Error(
      "Transaksi tidak ditemukan saat memperbarui status gagal."
    );
  }

  assertCasakuProvider(latest);

  if (isPaymentSuccess(latest)) {
    await syncSupabaseStatus(
      latest.orderId,
      "success"
    );

    return;
  }

  // Simpan status aslinya agar halaman pembayaran bisa membedakan
  // "kedaluwarsa" dari "dibatalkan" / "gagal".
  const finalStatus =
    result.status === "expired"
      ? "expired"
      : result.status === "cancel"
        ? "cancel"
        : "failed";

  const patch: Record<string, unknown> = {
    status: finalStatus,
    paymentProvider: "casaku",
    gateway: "casaku",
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

    if (after && isPaymentSuccess(after)) {
      assertCasakuProvider(after);

      await syncSupabaseStatus(
        after.orderId,
        "success"
      );

      return;
    }

    throw error;
  }

  // Tabel Supabase hanya mengenal pending / success / failed.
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

  if (!isPaymentSuccess(current)) {
    return {
      credited: false,
      reason: "payment_not_success",
    };
  }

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

  const privateState=privateStorageEnabled()
    ? await loadProgramCreditState(paymentSanityClient,current.programId) : null;
  const donorExists = privateState
    ? hasProgramCredit(privateState,current.orderId,transactionId)
    : await programDonorAlreadyExists(current.programId,current);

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

  try {
    const creditTx=paymentSanityClient.transaction();
    if(privateState) appendPrivateProgramCredit(creditTx,privateState,donor,{collectedAmount:amount,collectedRaw:amount});
    else creditTx.patch(current.programId, (patch) =>
      patch.setIfMissing({collectedAmount:0,collectedRaw:0,donors:[]})
        .inc({collectedAmount:amount,collectedRaw:amount}).append("donors",[donor]));
    await creditTx.patch(current._id, (patch) =>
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

  if (current.paymentVerified !== true) return {credited:false, reason:"payment_not_verified"};
  if (current.fundraiserCreditedAt) {
    return {
      credited: false,
      reason: "already_credited",
    };
  }

  if (!isPaymentSuccess(current)) {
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
        _type == "fundraiser" && (${canonicalFilter}) &&
        (
          phone == $phone0 ||
          phone == $phone62 ||
          phone == $phonePlus62
        )
      ][0]{
        _id,
        bmaLegacyId,
        _rev,

        phone,
        status,
        supabaseUserId,
        waVersion,
        waRevoked,

        fundraiserType,
        commissionRate,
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

  // Aturan yang sama dengan dashboard fundraiser (lib/fundraiser/core.ts):
  //   fundraiserType = "bma" -> 20%
  //   lainnya                -> commissionRate di dokumen (persen, default 10%)
  const fundraiserType = cleanText(
    fundraiser.fundraiserType,
    30
  ).toLowerCase();

  const feePercentage = Number((resolveCommissionRate(fundraiser) * 100).toFixed(8));
  const feeAmount = Math.round(
    donationAmount * (feePercentage / 100)
  );

  const creditedAt = new Date().toISOString();
  if(!fundraiser._rev) throw new Error("Fundraiser revision missing");
  const phone = normalizeFundraiserPhone(current.fundraiserPhone);
  const creditTransaction = paymentSanityClient.transaction();
  // Record the job atomically with the credit. A failed notification cannot
  // roll back a payment, nor can a restart lose a successfully committed job.
  if (current.paymentVerified === true && phone.valid &&
      fundraiser.supabaseUserId && fundraiser.status === "active" &&
      !fundraiser.waRevoked && !fundraiser._id.startsWith("drafts.")) {
    creditTransaction.createIfNotExists(buildPushJob({
      donationId: logicalRecordId(current), fundraiserId: logicalRecordId(fundraiser),
      userId: fundraiser.supabaseUserId, phone: phone.international,
      waVersion: fundraiser.waVersion || "", amount: donationAmount, creditedAt,
    }));
  }

  try {
    await creditTransaction
      .patch(fundraiser._id, (patch) =>
        patch
          .ifRevisionId(fundraiser._rev!)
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
            fundraiserId: logicalRecordId(fundraiser),
            fundraiserType: fundraiserType || "freelance",
            fundraiserFeePercentage: feePercentage,
            fundraiserFeeAmount: feeAmount,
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

// The legacy /api/callback writes this marker in the same atomic commit as
// its original program and fundraiser increments. Do not re-credit or re-send
// via the modern path: historical legacy side effects have no modern locks.
// No historical marker is inferred or backfilled. The flag-off flow is unchanged.
export function legacySettlementOwnsEffects(transaction: DonationTransaction): boolean {
  return privateStorageEnabled() && isPaymentSuccess(transaction) &&
    typeof transaction.webhookReceivedAt === "string" && transaction.webhookReceivedAt.trim().length > 0;
}

export async function ensureDonationCredits(
  transaction: DonationTransaction
): Promise<{
  program: CreditResult;
  fundraiser: CreditResult;
}> {
  assertCasakuProvider(transaction);

  let current = await getDonationById(
    transaction._id
  );

  if (!current) {
    throw new Error(
      "Transaksi tidak ditemukan untuk memastikan kredit."
    );
  }

  assertCasakuProvider(current);

  if (!isPaymentSuccess(current)) {
    throw new Error(
      "Transaksi belum berstatus sukses. Kredit tidak dapat diproses."
    );
  }

  if (legacySettlementOwnsEffects(current)) {
    return {
      program: { credited: false, reason: "legacy_settlement_already_committed" },
      fundraiser: { credited: false, reason: "legacy_settlement_already_committed" },
    };
  }

  const programResult = await creditProgram(current);

  current = await getDonationById(transaction._id);

  if (!current) {
    throw new Error(
      "Transaksi tidak ditemukan setelah kredit program."
    );
  }

  assertCasakuProvider(current);

  const fundraiserResult = await creditFundraiser(current);
  if (fundraiserResult.credited && current.paymentVerified && current.fundraiserPhone) {
    try {
      const { notifyFundraiser } = await import("../fundraiser/push");
      await notifyFundraiser(logicalRecordId(current));
    } catch {
      console.warn("[FCM] Immediate notification failed; queue will retry");
    }
  }


  return {
    program: programResult,
    fundraiser: fundraiserResult,
  };
}

// ============================================================================
// VERIFY AND SYNC CASAKU TRANSACTION STATUS
// ============================================================================

export async function verifyAndSyncCasakuTransaction(
  transaction: DonationTransaction
): Promise<{
  status: CasakuStatus;
  casakuStatus: CasakuStatus;
  updated: boolean;
  credits?: {
    program: CreditResult;
    fundraiser: CreditResult;
  };
}> {
  assertCasakuProvider(transaction);

  const casakuTransactionId = getCasakuTransactionId(
    transaction
  );

  if (!casakuTransactionId) {
    throw new Error(
      "ID transaksi Casaku tidak ditemukan pada data transaksi."
    );
  }

  const currentStatus = cleanText(
    transaction.status,
    30
  ).toLowerCase();

  if (currentStatus === "success") {
    return {
      status: "success",
      casakuStatus: "success",
      updated: false,
    };
  }

  // Rotate even if the gateway fails or times out. Never touch historical success rows.
  try {
    await paymentSanityClient
      .patch(transaction._id)
      .ifRevisionId(requireRevision(transaction))
      .set({
        lastCasakuCheckAt: new Date().toISOString(),
      })
      .commit();
  } catch {
    // Abaikan error patch timestamp
  }

  const checkResult = await checkCasakuTransaction(
    casakuTransactionId
  );

  console.log("[CASAKU VERIFY] Respons Casaku:", {
    orderId: transaction.orderId,
    casakuTransactionId,
    casakuStatus: checkResult.status,
    casakuAmount: checkResult.amount,
    storedAmounts: getAcceptablePaymentAmounts(transaction),
    bmaStatus: currentStatus,
  });

  if (checkResult.status === "paid" || checkResult.status === "success") {
    await markTransactionSuccess(transaction, checkResult);

    const updatedTransaction = await getDonationById(
      transaction._id
    );

    if (!updatedTransaction) {
      throw new Error(
        "Transaksi tidak ditemukan setelah penyesuaian sukses."
      );
    }

    assertCasakuProvider(updatedTransaction);

    const credits = await ensureDonationCredits(
      updatedTransaction
    );

    if (legacySettlementOwnsEffects(updatedTransaction)) {
      return { status: "success", casakuStatus: checkResult.status, updated: true, credits };
    }

    // Notifikasi WhatsApp otomatis. Best-effort dan idempoten
    // (tidak terkirim dua kali meskipun webhook juga mengirim).
    try {
      const { notifyDonationSuccess } = await import(
        "./casaku-whatsapp"
      );

      const whatsapp = await notifyDonationSuccess(
        updatedTransaction._id
      );

      console.log("[CASAKU VERIFY] Hasil WhatsApp:", {
        orderId: updatedTransaction.orderId,
        sent: whatsapp.sent,
        reason: whatsapp.reason,
      });
    } catch (error) {
      console.error(
        "[CASAKU VERIFY] WhatsApp gagal:",
        getErrorMessage(error)
      );
    }

    // Pencatatan Google Sheets. Best-effort dan idempoten: baris hanya
    // ditulis sekali walaupun poller, cron, dan webhook sama-sama sampai
    // di sini.
    try {
      const { syncDonationToSheets } = await import(
        "./casaku-sheets"
      );

      const sheet = await syncDonationToSheets(
        updatedTransaction._id
      );

      console.log("[CASAKU VERIFY] Hasil Google Sheets:", {
        orderId: updatedTransaction.orderId,
        synced: sheet.synced,
        reason: sheet.reason,
      });
    } catch (error) {
      console.error(
        "[CASAKU VERIFY] Google Sheets gagal:",
        getErrorMessage(error)
      );
    }

    return {
      status: "success",
      casakuStatus: checkResult.status,
      updated: true,
      credits,
    };
  }

  if (
    checkResult.status === "expired" ||
    checkResult.status === "cancel" ||
    checkResult.status === "failed"
  ) {
    await markTransactionFailed(transaction, checkResult);

    // Kembalikan status aslinya (expired / cancel / failed).
    return {
      status: checkResult.status,
      casakuStatus: checkResult.status,
      updated: true,
    };
  }

  return {
    status: (currentStatus as CasakuStatus) || "pending",
    casakuStatus: checkResult.status,
    updated: false,
  };
}

// ============================================================================
// RECONCILE PENDING CASAKU DONATIONS (UNTUK CRON JOB)
// ============================================================================

export async function reconcilePendingCasakuDonations(
  limit = 25
): Promise<{
  checked: number;
  paid: number;
  pending: number;
  failed: number;
  errors: number;
  results: Array<{
    orderId?: string;
    transactionId: string;
    status: string;
    error?: string;
  }>;
}> {
  const pendingTransactions =
    await paymentSanityClient.fetch<DonationTransaction[]>(
      `*[
        _type == "donationTransaction" &&
        (
          lower(paymentProvider) == "casaku" ||
          lower(gateway) == "casaku"
        ) &&
        status == "pending" &&
        (length(casakuTransactionId)>0 || length(transactionId)>0) &&
        (${canonicalFilter})
      ] | order(coalesce(lastCasakuCheckAt, _createdAt) asc, _id asc)[0...$limit]{
        ${DONATION_PROJECTION}
      }`,
      { limit }
    );

  const results: Array<{
    orderId?: string;
    transactionId: string;
    status: string;
    error?: string;
  }> = [];

  let checked = 0;
  let paid = 0;
  let pending = 0;
  let failed = 0;
  let errors = 0;

  const deadline = Date.now() + 43_000;
  for (const tx of pendingTransactions) {
    if (Date.now() >= deadline) break;
    checked++;
    const txnId = getCasakuTransactionId(tx);

    try {
      const syncResult = await verifyAndSyncCasakuTransaction(tx);

      if (syncResult.status === "success") {
        paid++;
        results.push({
          orderId: tx.orderId,
          transactionId: txnId,
          status: "success",
        });
      } else if (
        ["failed", "expired", "cancel"].includes(
          syncResult.status
        )
      ) {
        failed++;
        results.push({
          orderId: tx.orderId,
          transactionId: txnId,
          status: syncResult.status,
        });
      } else {
        pending++;
        results.push({
          orderId: tx.orderId,
          transactionId: txnId,
          status: "pending",
        });
      }
    } catch (err) {
      errors++;
      const errorMessage = getErrorMessage(err);
      console.error(
        `[CASAKU RECONCILE] Gagal memeriksa transaksi ${txnId}:`,
        errorMessage
      );

      results.push({
        orderId: tx.orderId,
        transactionId: txnId,
        status: "error",
        error: errorMessage,
      });
    }
  }

  return {
    checked,
    paid,
    pending,
    failed,
    errors,
    results,
  };
}

