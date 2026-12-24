// lib/fundraiser/core.ts
// Logika murni (tanpa Next/Supabase/Sanity) yang dipakai SEMUA route fundraiser.

export const MIN_PHONE_DIGITS = 9;
export const DEFAULT_COMMISSION_PERCENT = 10;
export const BMA_COMMISSION_PERCENT = 20;

export const PHONE_KEYS = ["phone", "whatsapp", "whatsapp_number", "phone_number"];
export const NAME_KEYS = ["full_name", "name", "display_name", "username"];
export const BANK_KEYS = ["bank_name", "bankName", "bank"];
export const ACCOUNT_NAME_KEYS = ["account_name", "accountName", "bank_account_name", "nama_rekening"];
export const ACCOUNT_NUMBER_KEYS = ["account_number", "accountNumber", "bank_account_number", "rekening", "nomor_rekening"];

export const SUCCESS_STATUSES = ["success", "paid", "settlement", "capture"];
export const DONATION_TYPES = ["donationStatus", "donationTransaction"];
const BLOCKED_STATUSES = ["rejected", "blocked", "inactive", "suspended"];

export type Row = Record<string, unknown> | null | undefined;
export type WithdrawalRow = { amount?: number | string; status?: string };

export function pickString(object: Row, keys: string[]): string {
  for (const key of keys) {
    const value = object?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function pickNumber(object: Row, keys: string[]): number | undefined {
  for (const key of keys) {
    const raw = object?.[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  }
  return undefined;
}

/** 0812.., 812.., 62812.., +62 812.. -> 62812.. beserta semua variasinya. */
export function normalizePhone(input: unknown) {
  const raw = String(input ?? "").trim();
  const digits = raw.replace(/\D/g, "");

  let international = digits;
  if (digits.startsWith("620")) international = `62${digits.slice(3)}`;
  else if (digits.startsWith("0")) international = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) international = `62${digits}`;

  const local = international.startsWith("62") ? `0${international.slice(2)}` : international;
  const valid = digits.length >= MIN_PHONE_DIGITS && international.length <= 15;
  const variants = valid
    ? Array.from(new Set([raw, digits, international, local, `+${international}`].filter(Boolean)))
    : [];

  return { raw, digits, international, local, variants, valid };
}

/** Menerima persen (10) maupun desimal lama (0.1). Hasil selalu desimal 0..1. */
export function normalizeCommissionRate(input?: unknown): number {
  const fallback = DEFAULT_COMMISSION_PERCENT / 100;
  if (input === null || input === undefined || input === "") return fallback;
  const rate = Number(input);
  if (!Number.isFinite(rate) || rate < 0) return fallback;
  return Math.min(rate >= 1 ? rate / 100 : rate, 1);
}

/**
 * Tarif komisi fundraiser:
 *   fundraiserType = "bma" -> 20% (tim BMA)
 *   lainnya                -> commissionRate di dokumen (default 10%)
 */
export function resolveCommissionRate(
  fundraiser?: { fundraiserType?: string; commissionRate?: unknown; feePercentage?: unknown } | null
): number {
  const rate = fundraiser?.commissionRate ?? fundraiser?.feePercentage;
  if (rate === 0 || (typeof rate === "string" && /^0+(\.0+)?$/.test(rate.trim()))) return 0;
  if (String(fundraiser?.fundraiserType ?? "").trim().toLowerCase() === "bma") {
    return BMA_COMMISSION_PERCENT / 100;
  }
  return normalizeCommissionRate(rate);
}

export function parseAmount(input: unknown): number | null {
  let amount: number;
  if (typeof input === "number") {
    amount = input;
  } else {
    const raw = String(input ?? "").trim().replace(/^rp\s*/i, "").replace(/\s/g, "");
    // Hanya angka polos atau pemisah ribuan yang benar (50.000).
    if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(raw)) return null;
    amount = Number(raw.replace(/\./g, ""));
  }
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function maskAccountNumber(value?: string): string {
  const clean = String(value ?? "").replace(/\s+/g, "");
  if (clean.length <= 4) return clean;
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export function maskName(value?: string): string {
  const name = String(value ?? "").trim();
  return name ? `${name[0]}***` : "";
}

export function isBlockedStatus(status?: string): boolean {
  return BLOCKED_STATUSES.includes(String(status ?? "").toLowerCase());
}

/** Status yang tidak dikenal dianggap masih diproses (saldo tetap terkunci). */
export function withdrawalState(status?: string): "paid" | "released" | "pending" {
  const value = String(status ?? "").toLowerCase();
  if (value === "paid" || value === "completed") return "paid";
  if (value === "rejected" || value === "cancelled") return "released";
  return "pending";
}

/** Transaksi yang sama bisa tercatat di dua tipe dokumen: hitung sekali saja. */
export function uniqueDonations<T extends { key?: string; _id?: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = row.key || row._id;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * feePaid = pembayaran LAMA yang tidak punya dokumen penarikan.
 * Karena itu dijumlahkan dengan penarikan berstatus paid/completed.
 */
export type CommissionRow = {
  _id?: string; key?: string; amount?: number | string; status?: string;
  fundraiserId?: string; paymentVerified?: boolean; fundraiserCreditedAt?: string;
  fundraiserFeeAmount?: number; fundraiserFeePercentage?: number;
};

// Only the saved fee or the percentage recorded at credit time may fund a payout.
export function recordedFee(row: CommissionRow, owner?: string): number | null {
  const amount = Number(row.amount);
  if (!owner || row.fundraiserId !== owner || !SUCCESS_STATUSES.includes(row.status ?? "") ||
      row.paymentVerified !== true || !row.fundraiserCreditedAt ||
      !Number.isFinite(Date.parse(row.fundraiserCreditedAt)) ||
      !Number.isSafeInteger(amount) || amount <= 0) return null;
  const rate = row.fundraiserFeePercentage;
  const fee = row.fundraiserFeeAmount ?? (typeof rate === "number" && rate >= 0 && rate <= 100
    ? Math.round(amount * (rate / 100)) : NaN);
  return Number.isSafeInteger(fee) && fee >= 0 && fee <= amount ? fee : null;
}

export function creditedDonations<T extends CommissionRow>(rows: T[], owner?: string) {
  return uniqueDonations(rows.filter(row => recordedFee(row, owner) !== null));
}

export function computeBalances(input: {
  fundraiserId?: string;
  donations: CommissionRow[];
  withdrawals: WithdrawalRow[];
  commissionRate: number;
  feePaid?: number;
}) {
  const positive = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const credits = creditedDonations(input.donations, input.fundraiserId);
  const totalEarnings = credits.reduce((s, d) => s + positive(d.amount), 0);
  const totalCommission = credits.reduce((sum, row) => sum + recordedFee(row, input.fundraiserId)!, 0);

  let paid = 0;
  let pendingWithdrawal = 0;
  let hasActiveWithdrawal = false;

  for (const item of input.withdrawals) {
    const state = withdrawalState(item.status);
    if (state === "paid") paid += positive(item.amount);
    if (state === "pending") {
      pendingWithdrawal += positive(item.amount);
      hasActiveWithdrawal = true;
    }
  }

  const totalWithdrawn = positive(input.feePaid) + paid;
  const availableCommission = Math.max(0, totalCommission - totalWithdrawn - pendingWithdrawal);

  return {
    totalEarnings,
    donationCount: credits.length,
    commissionRate: input.commissionRate,
    totalCommission,
    totalWithdrawn,
    pendingWithdrawal,
    hasActiveWithdrawal,
    availableCommission,
  };
}

export function getWithdrawalConfig(env: Record<string, string | undefined> = process.env) {
  const num = (fallback: number, ...names: string[]) => {
    for (const name of names) {
      const raw = env[name]?.trim();
      if (!raw) continue;
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) return value;
    }
    return fallback;
  };

  return {
    // Nama env lama dari kedua route tetap didukung.
    enabled:
      env.FUNDRAISER_WITHDRAWAL_ENABLED !== "false" &&
      env.FUNDRAISER_WITHDRAW_ENABLED !== "false",
    minimum: num(50000, "FUNDRAISER_MIN_WITHDRAWAL", "FUNDRAISER_WITHDRAW_MIN"),
    maximum: num(0, "FUNDRAISER_MAX_WITHDRAWAL", "FUNDRAISER_WITHDRAW_MAX"),
  };
}
