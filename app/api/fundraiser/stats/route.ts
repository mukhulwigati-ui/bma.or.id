// app/api/fundraiser/stats/route.ts
import { getWithdrawalConfig, maskAccountNumber, maskName } from "@/lib/fundraiser/core";
import {
  errorResponse, getAccount, getFinance, isPhoneVerified, json, resolveOwnership, sanity,
} from "@/lib/fundraiser/server";

export const dynamic = "force-dynamic";

type HistoryRow = { _id: string; donorName?: string };

export async function GET() {
  try {
    const account = await getAccount();
    const ownership = await resolveOwnership(account);
    const { fundraiser } = ownership;
    const { donations, withdrawals, balances } = await getFinance(account, ownership);
    const verified = isPhoneVerified(account, fundraiser);

    const ids = donations.slice(0, 100).map((d) => d._id);
    const history = await sanity.fetch<HistoryRow[]>(
      `*[_id in $ids] | order(_createdAt desc) {
        _id, amount, donorName,
        "programTitle": coalesce(programName->title, programTitle),
        "createdAt": _createdAt, paidAt
      }`,
      { ids }
    );

    return json({
      success: true,
      verified,
      referralCode: fundraiser?.referralCode ?? "",
      profile: {
        name: account.name,
        status: ownership.blocked ? "suspended" : fundraiser?.status || "active",
        feePaid: ownership.feePaid,
        bankName: account.bankName || fundraiser?.bankName || "",
        accountName: account.accountName || fundraiser?.accountName || "",
        accountNumber: maskAccountNumber(account.accountNumber || fundraiser?.accountNumber),
      },
      ...balances,
      // Nama donatur disamarkan sampai kepemilikan nomor terverifikasi.
      history: verified ? history : history.map((h) => ({ ...h, donorName: maskName(h.donorName) })),
      withdrawals: withdrawals.slice(0, 50).map((w) => ({
        ...w,
        accountNumber: maskAccountNumber(w.accountNumber),
      })),
      withdrawalConfig: getWithdrawalConfig(),
    });
  } catch (error) {
    return errorResponse(error, "Terjadi kesalahan pada server.");
  }
}
