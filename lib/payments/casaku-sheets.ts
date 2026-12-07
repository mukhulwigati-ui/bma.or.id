import { createSign } from "node:crypto";
import { paymentSanityClient } from "./casaku-settlement";

// ============================================================================
// PENCATATAN DONASI KE GOOGLE SHEETS
//
// Dipanggil dari SEMUA jalur pembayaran sukses: webhook, poller halaman
// bayar, dan cron. Idempoten dengan 3 lapis perlindungan:
//   1. sheetsSyncedAt di dokumen Sanity (sudah pernah dicatat -> lewati)
//   2. lock "syncing" berbasis revision Sanity (cegah dua proses bersamaan)
//   3. pemeriksaan Order ID di kolom B sheet sebelum append (cegah baris
//      ganda jika proses mati setelah append tetapi sebelum flag disimpan)
//
// Tidak memakai library "googleapis": autentikasi service account dilakukan
// langsung (JWT RS256 lewat node:crypto), jadi tidak perlu paket tambahan.
//
// ENV yang dibutuhkan:
//   GOOGLE_SHEETS_SPREADSHEET_ID    (wajib) ID spreadsheet dari URL
//   GOOGLE_SERVICE_ACCOUNT_EMAIL    (wajib*) email service account
//   GOOGLE_PRIVATE_KEY              (wajib*) private key (\n boleh literal)
//   GOOGLE_SERVICE_ACCOUNT_JSON     (alternatif) isi file JSON service account
//   GOOGLE_SHEETS_TAB               (opsional) nama tab, default "Donasi"
//
// Spreadsheet harus di-share (Editor) ke email service account.
// Jika konfigurasi belum ada, fungsi mengembalikan synced:false tanpa error,
// sehingga pembayaran tidak terganggu.
// ============================================================================

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

const SHEETS_TIMEOUT_MS = 15_000;
const SHEETS_LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_TAB = "Donasi";

// Urutan kolom A..L. Order ID WAJIB tetap di kolom B (dipakai untuk
// pemeriksaan duplikat).
const HEADERS = [
  "Tanggal",
  "Order ID",
  "ID Transaksi Casaku",
  "Nama Donatur",
  "Telepon",
  "Email",
  "Program",
  "Nominal",
  "Metode",
  "Fundraiser",
  "Fee Fundraiser",
  "Status",
];

export interface SheetsSyncResult {
  synced: boolean;
  reason: string;
  row?: number;
}

interface SheetsTransaction {
  _id: string;
  _rev?: string;

  orderId?: string;
  casakuTransactionId?: string;
  transactionId?: string;

  donorName?: string;
  donorPhone?: string;
  donorEmail?: string;

  amount?: number;
  paidAmount?: number;
  status?: string;
  paymentMethod?: string;
  paidAt?: string;

  programTitle?: string;

  fundraiserPhone?: string;
  fundraiserFeeAmount?: number;

  sheetsSyncStatus?: string;
  sheetsSyncedAt?: string;
  sheetsSyncingAt?: string;
}

// ============================================================================
// HELPERS
// ============================================================================

function cleanText(value: unknown, maxLength = 500): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLength);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function base64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

// ============================================================================
// KONFIGURASI (dibaca saat dipanggil, bukan saat modul dimuat,
// supaya build tidak gagal bila env belum ada)
// ============================================================================

interface SheetsConfig {
  spreadsheetId: string;
  tab: string;
  email: string;
  privateKey: string;
}

function getConfig(): SheetsConfig | null {
  // Menerima nama env lama (GOOGLE_SHEET_ID) maupun yang baru.
  const spreadsheetId =
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() ||
    process.env.GOOGLE_SHEET_ID?.trim() ||
    "";

  const tab =
    process.env.GOOGLE_SHEETS_TAB?.trim() ||
    process.env.GOOGLE_SHEET_TAB?.trim() ||
    DEFAULT_TAB;

  let email =
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "";

  let privateKey = process.env.GOOGLE_PRIVATE_KEY || "";

  const rawJson =
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || "";

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);

      email = email || cleanText(parsed.client_email, 300);
      privateKey = privateKey || String(parsed.private_key || "");
    } catch {
      console.error(
        "[CASAKU SHEETS] GOOGLE_SERVICE_ACCOUNT_JSON bukan JSON valid."
      );
    }
  }

  // Env sering menyimpan newline sebagai "\n" literal, kadang dibungkus kutip.
  privateKey = privateKey
    .trim()
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n");

  if (!spreadsheetId || !email || !privateKey) {
    return null;
  }

  return { spreadsheetId, tab, email, privateKey };
}

// ============================================================================
// AUTENTIKASI SERVICE ACCOUNT (JWT RS256)
// ============================================================================

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(config: SheetsConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) {
    return cachedToken.value;
  }

  const now = Math.floor(Date.now() / 1000);

  const header = base64Url(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  );

  const claim = base64Url(
    JSON.stringify({
      iss: config.email,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })
  );

  const unsigned = `${header}.${claim}`;

  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(config.privateKey)
    .toString("base64url");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(SHEETS_TIMEOUT_MS),
  });

  const text = await response.text();

  let json: any = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // ditangani di bawah
  }

  if (!response.ok || !json?.access_token) {
    throw new Error(
      `Token Google gagal (HTTP ${response.status}): ${cleanText(
        json?.error_description || json?.error || text,
        300
      )}`
    );
  }

  cachedToken = {
    value: String(json.access_token),
    expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
  };

  return cachedToken.value;
}

async function sheetsRequest(
  token: string,
  url: string,
  init: { method?: string; body?: unknown } = {}
): Promise<any> {
  const response = await fetch(url, {
    method: init.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body:
      init.body === undefined
        ? undefined
        : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(SHEETS_TIMEOUT_MS),
  });

  const text = await response.text();

  let json: any = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // respons non-JSON ditangani di bawah
  }

  if (!response.ok) {
    throw new Error(
      `Google Sheets HTTP ${response.status}: ${cleanText(
        json?.error?.message || text,
        300
      )}`
    );
  }

  return json;
}

// ============================================================================
// SANITY
// ============================================================================

async function getSheetsTransaction(
  id: string
): Promise<SheetsTransaction | null> {
  return paymentSanityClient.fetch<SheetsTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      _id,
      _rev,

      orderId,
      casakuTransactionId,
      transactionId,

      donorName,
      donorPhone,
      donorEmail,

      amount,
      paidAmount,
      status,
      paymentMethod,
      paidAt,

      "programTitle": programName->title,

      fundraiserPhone,
      fundraiserFeeAmount,

      sheetsSyncStatus,
      sheetsSyncedAt,
      sheetsSyncingAt
    }`,
    { id }
  );
}

async function saveSheetsFailure(
  id: string,
  message: string
): Promise<void> {
  try {
    await paymentSanityClient
      .patch(id)
      .set({
        sheetsSyncStatus: "failed",
        sheetsSyncingAt: "",
        sheetsSyncError: cleanText(message, 500),
      })
      .commit();
  } catch (error) {
    console.error(
      "[CASAKU SHEETS] Gagal menyimpan status kegagalan:",
      getErrorMessage(error)
    );
  }
}

// ============================================================================
// BARIS SHEET
// ============================================================================

function buildRow(tx: SheetsTransaction): (string | number)[] {
  return [
    formatDateTime(tx.paidAt || new Date().toISOString()),
    cleanText(tx.orderId, 250),
    cleanText(tx.casakuTransactionId || tx.transactionId, 250),
    cleanText(tx.donorName, 150) || "Hamba Allah",
    cleanText(tx.donorPhone, 30),
    cleanText(tx.donorEmail, 200),
    cleanText(tx.programTitle, 200),
    Number(tx.amount || 0),
    cleanText(tx.paymentMethod, 50),
    cleanText(tx.fundraiserPhone, 30),
    Number(tx.fundraiserFeeAmount || 0),
    "success",
  ];
}

function quoteTab(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'`;
}

function parseAppendedRow(response: any): number | undefined {
  const range = String(response?.updates?.updatedRange || "");
  const match = range.match(/!([A-Z]+)(\d+)/);

  return match ? Number(match[2]) : undefined;
}

// ============================================================================
// SYNC UTAMA
// ============================================================================

export async function syncDonationToSheets(
  transactionDocId: string
): Promise<SheetsSyncResult> {
  try {
    const config = getConfig();

    if (!config) {
      return { synced: false, reason: "sheets_not_configured" };
    }

    let tx = await getSheetsTransaction(transactionDocId);

    if (!tx) {
      return { synced: false, reason: "transaction_not_found" };
    }

    // Hanya donasi yang benar-benar sukses yang dicatat.
    if (cleanText(tx.status, 30).toLowerCase() !== "success") {
      return { synced: false, reason: "payment_not_success" };
    }

    if (!cleanText(tx.orderId, 250)) {
      return { synced: false, reason: "order_id_missing" };
    }

    if (tx.sheetsSyncedAt) {
      return { synced: false, reason: "already_synced" };
    }

    const syncingAt = tx.sheetsSyncingAt
      ? new Date(tx.sheetsSyncingAt).getTime()
      : 0;

    const lockActive =
      tx.sheetsSyncStatus === "syncing" &&
      syncingAt > 0 &&
      Date.now() - syncingAt < SHEETS_LOCK_TIMEOUT_MS;

    if (lockActive) {
      return { synced: false, reason: "sync_in_progress" };
    }

    if (!tx._rev) {
      return { synced: false, reason: "revision_missing" };
    }

    // ----------------------------------------------------------------------
    // CLAIM LOCK (berbasis revision: hanya satu proses yang menang)
    // ----------------------------------------------------------------------

    try {
      await paymentSanityClient
        .patch(tx._id)
        .ifRevisionId(tx._rev)
        .set({
          sheetsSyncStatus: "syncing",
          sheetsSyncingAt: new Date().toISOString(),
          sheetsSyncError: "",
        })
        .commit();
    } catch {
      const refreshed = await getSheetsTransaction(tx._id);

      if (refreshed?.sheetsSyncedAt) {
        return { synced: false, reason: "already_synced" };
      }

      return { synced: false, reason: "sheets_lock_conflict" };
    }

    // ----------------------------------------------------------------------
    // TULIS KE SHEET
    // ----------------------------------------------------------------------

    try {
      const token = await getAccessToken(config);
      const tab = quoteTab(config.tab);
      const base = `${SHEETS_API}/${encodeURIComponent(
        config.spreadsheetId
      )}`;

      // Baca kolom B (Order ID) untuk cek duplikat.
      const existing = await sheetsRequest(
        token,
        `${base}/values/${encodeURIComponent(`${tab}!B:B`)}`
      );

      const orderIds: string[] = Array.isArray(existing?.values)
        ? existing.values.map((row: unknown[]) =>
            cleanText(row?.[0], 250)
          )
        : [];

      const appendUrl = `${base}/values/${encodeURIComponent(
        `${tab}!A:L`
      )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

      // Sheet kosong: tulis header lebih dulu.
      if (orderIds.length === 0) {
        await sheetsRequest(token, appendUrl, {
          method: "POST",
          body: { values: [HEADERS] },
        });
      }

      const orderId = cleanText(tx.orderId, 250);

      let row: number | undefined;

      const duplicateIndex = orderIds.indexOf(orderId);

      if (duplicateIndex >= 0) {
        // Baris sudah ada (proses sebelumnya mati sebelum flag tersimpan).
        row = duplicateIndex + 1;
      } else {
        const appended = await sheetsRequest(token, appendUrl, {
          method: "POST",
          body: { values: [buildRow(tx)] },
        });

        row = parseAppendedRow(appended);
      }

      await paymentSanityClient
        .patch(tx._id)
        .set({
          sheetsSyncStatus: "synced",
          sheetsSyncedAt: new Date().toISOString(),
          sheetsSyncingAt: "",
          sheetsSyncError: "",
          ...(row ? { sheetsRow: row } : {}),
        })
        .commit();

      return { synced: true, reason: "synced", row };
    } catch (error) {
      const message = getErrorMessage(error);

      console.error("[CASAKU SHEETS] Gagal menulis ke Google Sheets:", {
        orderId: tx.orderId,
        error: message,
      });

      await saveSheetsFailure(tx._id, message);

      // Jangan throw: kegagalan Sheets tidak boleh membatalkan pembayaran.
      return { synced: false, reason: "sheets_write_failed" };
    }
  } catch (error) {
    console.error(
      "[CASAKU SHEETS] Kesalahan internal:",
      getErrorMessage(error)
    );

    return { synced: false, reason: "sheets_internal_error" };
  }
}
