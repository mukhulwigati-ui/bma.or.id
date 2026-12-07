import { google } from "googleapis";
import { paymentSanityClient } from "./casaku-settlement";

// ============================================================================
// PENCATATAN GOOGLE SHEETS UNTUK DONASI SUKSES
//
// Sebelumnya hanya route webhook yang menulis ke Sheets, sehingga donasi yang
// terdeteksi lebih dulu oleh poller halaman bayar atau cron tidak pernah
// tercatat. Modul ini dipanggil dari SEMUA jalur sukses dan idempoten:
// sheetSyncedAt + lock "syncing" mencegah baris ganda.
// ============================================================================

const GOOGLE_SHEET_ID = process.env.GOOGLE_SHEET_ID?.trim() || "";

const SHEET_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

interface SheetTransaction {
  _id: string;
  _rev?: string;

  orderId?: string;
  status?: string;

  donorName?: string;
  donorPhone?: string;

  amount?: number;
  paidAt?: string;
  programTitle?: string;

  sheetSyncStatus?: string;
  sheetSyncedAt?: string;
  sheetSyncingAt?: string;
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

function formatJakartaDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function phoneForWhatsappLink(value: string): string {
  let phone = value.replace(/[^0-9]/g, "");

  if (phone.startsWith("0")) {
    phone = `62${phone.slice(1)}`;
  }

  return phone;
}

async function getSheetTransaction(
  id: string
): Promise<SheetTransaction | null> {
  return paymentSanityClient.fetch<SheetTransaction | null>(
    `*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      _id,
      _rev,

      orderId,
      status,

      donorName,
      donorPhone,

      amount,
      paidAt,

      "programTitle": programName->title,

      sheetSyncStatus,
      sheetSyncedAt,
      sheetSyncingAt
    }`,
    { id }
  );
}

async function appendRow(transaction: SheetTransaction): Promise<void> {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!clientEmail || !privateKey) {
    throw new Error("Kredensial Google Sheets belum lengkap.");
  }

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const sheets = google.sheets({ version: "v4", auth });

  const phoneText = cleanText(transaction.donorPhone, 30);
  const linkPhone = phoneForWhatsappLink(phoneText);

  const whatsappCell = linkPhone
    ? `=HYPERLINK("https://wa.me/${linkPhone}"; "${phoneText.replace(
        /"/g,
        ""
      )}")`
    : "-";

  await sheets.spreadsheets.values.append({
    spreadsheetId: GOOGLE_SHEET_ID,
    range: "Sheet1!A:F",
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [
        [
          formatJakartaDate(transaction.paidAt || new Date().toISOString()),
          cleanText(transaction.orderId, 250),
          cleanText(transaction.donorName, 150) || "Hamba Allah",
          whatsappCell,
          Number(transaction.amount || 0),
          cleanText(transaction.programTitle, 200),
        ],
      ],
    },
  });
}

// ============================================================================
// SYNC
// ============================================================================

export async function syncDonationToSheets(
  transactionDocId: string
): Promise<{ synced: boolean; reason: string }> {
  try {
    if (
      !GOOGLE_SHEET_ID ||
      !process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
      !process.env.GOOGLE_PRIVATE_KEY
    ) {
      return { synced: false, reason: "sheets_not_configured" };
    }

    const transaction = await getSheetTransaction(transactionDocId);

    if (!transaction) {
      return { synced: false, reason: "transaction_not_found" };
    }

    if (cleanText(transaction.status, 30).toLowerCase() !== "success") {
      return { synced: false, reason: "payment_not_success" };
    }

    if (transaction.sheetSyncedAt) {
      return { synced: false, reason: "already_synced" };
    }

    const syncingAt = transaction.sheetSyncingAt
      ? new Date(transaction.sheetSyncingAt).getTime()
      : 0;

    const lockActive =
      transaction.sheetSyncStatus === "syncing" &&
      syncingAt > 0 &&
      Date.now() - syncingAt < SHEET_LOCK_TIMEOUT_MS;

    if (lockActive) {
      return { synced: false, reason: "sync_in_progress" };
    }

    if (!transaction._rev) {
      return { synced: false, reason: "revision_missing" };
    }

    // Klaim lock secara atomik: hanya satu pemanggil yang lolos.
    try {
      await paymentSanityClient
        .patch(transaction._id)
        .ifRevisionId(transaction._rev)
        .set({
          sheetSyncStatus: "syncing",
          sheetSyncingAt: new Date().toISOString(),
          sheetSyncError: "",
        })
        .commit();
    } catch {
      return { synced: false, reason: "sheet_lock_conflict" };
    }

    try {
      await appendRow(transaction);

      await paymentSanityClient
        .patch(transaction._id)
        .set({
          sheetSyncStatus: "synced",
          sheetSyncedAt: new Date().toISOString(),
          sheetSyncingAt: "",
          sheetSyncError: "",
        })
        .commit();

      console.log("BMA GOOGLE SHEETS SYNC BERHASIL:", transaction.orderId);

      return { synced: true, reason: "synced" };
    } catch (error) {
      const message = getErrorMessage(error);

      console.error("BMA GOOGLE SHEETS ERROR:", message);

      try {
        await paymentSanityClient
          .patch(transaction._id)
          .set({
            sheetSyncStatus: "failed",
            sheetSyncingAt: "",
            sheetSyncError: cleanText(message, 500),
          })
          .commit();
      } catch (saveError) {
        console.error(
          "[CASAKU SHEETS] Gagal menyimpan status kegagalan:",
          getErrorMessage(saveError)
        );
      }

      // Kegagalan Sheets tidak boleh membatalkan pembayaran.
      return { synced: false, reason: "sheets_append_failed" };
    }
  } catch (error) {
    console.error(
      "[CASAKU SHEETS] Kesalahan internal:",
      getErrorMessage(error)
    );

    return { synced: false, reason: "sheets_internal_error" };
  }
}
