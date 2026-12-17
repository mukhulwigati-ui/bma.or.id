// app/api/fundraiser/withdraw/route.ts
import { getWithdrawalConfig, maskAccountNumber, parseAmount, withdrawalState } from "@/lib/fundraiser/core";
import {
  ApiError, errorResponse, getAccount, getFinance, isPhoneVerified, json, resolveOwnership, sanity,
} from "@/lib/fundraiser/server";

export const dynamic = "force-dynamic";

const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

export async function POST(request: Request) {
  try {
    const config = getWithdrawalConfig();
    if (!config.enabled) throw new ApiError(403, "Pengajuan penarikan komisi sedang dinonaktifkan.");

    const account = await getAccount();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Format permintaan tidak valid.");

    if (typeof body.amount !== "number" && typeof body.amount !== "string") {
      throw new ApiError(400, "Nominal penarikan tidak valid.");
    }
    if (body.note != null && typeof body.note !== "string") {
      throw new ApiError(400, "Catatan penarikan tidak valid.");
    }
    const amount = parseAmount(body.amount);
    if (!amount) throw new ApiError(400, "Nominal penarikan tidak valid.");
    if (amount < config.minimum) throw new ApiError(400, `Minimal penarikan adalah ${rupiah(config.minimum)}.`);
    if (config.maximum > 0 && amount > config.maximum) {
      throw new ApiError(400, `Maksimal penarikan adalah ${rupiah(config.maximum)}.`);
    }
    const note = String(body.note ?? "").trim().slice(0, 500);

    // PENTING: revisi kunci diambil SEBELUM saldo dihitung.
    const ownership = await resolveOwnership(account);
    const { claim, fundraiser } = ownership;

    if (ownership.blocked) throw new ApiError(403, "Akun fundraiser sedang tidak aktif.");
    if (!isPhoneVerified(account, fundraiser)) {
      throw new ApiError(403, "Nomor WhatsApp Anda belum diverifikasi admin. Hubungi admin sebelum penarikan pertama.");
    }

    const busy = "Masih ada pengajuan penarikan yang belum selesai.";
    if (claim.lastWithdrawalId) {
      const last = (await sanity.getDocument(claim.lastWithdrawalId)) as { status?: string } | undefined;
      if (last && withdrawalState(last.status) === "pending") throw new ApiError(409, busy);
    }

    const { balances } = await getFinance(account, ownership);

    if (balances.hasActiveWithdrawal) throw new ApiError(409, busy);
    if (balances.availableCommission <= 0) throw new ApiError(400, "Belum ada saldo komisi yang tersedia.");
    if (amount > balances.availableCommission) {
      throw new ApiError(400, `Nominal melebihi saldo tersedia (${rupiah(balances.availableCommission)}).`);
    }

    const bankName = account.bankName || fundraiser?.bankName || "";
    const accountName = account.accountName || fundraiser?.accountName || "";
    const accountNumber = account.accountNumber || fundraiser?.accountNumber || "";
    if (!bankName || !accountName || !accountNumber) {
      throw new ApiError(400, "Data rekening belum lengkap (nama bank, nomor, dan nama pemilik).");
    }

    const now = new Date().toISOString();
    // ID mengandung titik: tidak bisa dibaca publik.
    const withdrawalId = `fundraiserWithdrawal.${crypto.randomUUID()}`;

    // Dua request bersamaan: salah satunya gagal karena konflik revisi (409).
    await sanity
      .transaction()
      .create({
        _id: withdrawalId,
        _type: "fundraiserWithdrawal",
        userId: account.user.id,
        fundraiserName: account.name,
        fundraiserPhone: account.phone.international,
        ...(fundraiser ? { fundraiser: { _type: "reference", _ref: fundraiser._id } } : {}),
        amount,
        status: "pending",
        requestedAt: now,
        bankName,
        accountName,
        accountNumber,
        ...(note ? { note } : {}),
        commissionSnapshot: {
          totalEarnings: balances.totalEarnings,
          commissionRate: balances.commissionRate,
          totalCommission: balances.totalCommission,
          totalWithdrawn: balances.totalWithdrawn,
          pendingBefore: balances.pendingWithdrawal,
          availableBefore: balances.availableCommission,
          requestedAmount: amount,
          availableAfter: balances.availableCommission - amount,
        },
      })
      .patch(claim._id, (patch) =>
        patch.ifRevisionId(claim._rev).set({ lastWithdrawalId: withdrawalId, lastRequestAt: now })
      )
      .commit({ visibility: "sync" });

    return json(
      {
        success: true,
        message: "Pengajuan penarikan berhasil dikirim. Admin akan memeriksa dan memproses pembayaran Anda.",
        withdrawal: {
          _id: withdrawalId,
          amount,
          status: "pending",
          requestedAt: now,
          bankName,
          accountName,
          accountNumber: maskAccountNumber(accountNumber),
        },
      },
      201
    );
  } catch (error) {
    return errorResponse(error, "Terjadi kesalahan saat mengajukan penarikan komisi.");
  }
}
