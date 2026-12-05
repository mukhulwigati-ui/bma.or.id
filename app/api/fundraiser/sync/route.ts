// app/api/fundraiser/sync/route.ts
import { errorResponse, getAccount, json, syncFundraiser } from "@/lib/fundraiser/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const account = await getAccount();
    const result = await syncFundraiser(account);

    return json(
      {
        success: true,
        ...result,
        phone: account.phone.international,
        message: result.created
          ? "Akun otomatis diaktifkan sebagai fundraiser."
          : "Data fundraiser berhasil disinkronkan.",
      },
      result.created ? 201 : 200
    );
  } catch (error) {
    return errorResponse(error, "Gagal menyinkronkan akun fundraiser.");
  }
}
