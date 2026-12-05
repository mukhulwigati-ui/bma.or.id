// app/api/fundraiser/register/route.ts
// Wajib login. Nama & nomor diambil dari profil, bukan dari body request.
import { errorResponse, getAccount, json, syncFundraiser } from "@/lib/fundraiser/server";

export const dynamic = "force-dynamic";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.bma.or.id").replace(/\/+$/, "");

export async function POST() {
  try {
    const account = await getAccount();
    const result = await syncFundraiser(account);
    const phone = account.phone.international;

    // WA hanya dikirim sekali, saat akun fundraiser baru dibuat (mencegah spam).
    const token = process.env.FONNTE_TOKEN || process.env.TOKEN_FONNTE;
    if (result.created && token) {
      const name = account.name.replace(/[*_~`\r\n]/g, " ").slice(0, 80);
      const message =
        `*Pendaftaran Fundraiser bma.or.id Berhasil!* 🎉\n\n` +
        `Assalamu'alaikum *${name}*,\n\n` +
        `Pendaftaran Anda sebagai fundraiser telah *AKTIF*.\n\n` +
        `Masuk ke akun Anda untuk mengambil tautan afiliasi dan memantau donasi:\n` +
        `👉 ${SITE_URL}/akun\n\n` +
        `Jazakumullah Khairan Katsiran! 🙏`;

      try {
        const res = await fetch("https://api.fonnte.com/send", {
          method: "POST",
          headers: { Authorization: token },
          body: new URLSearchParams({ target: phone, message }),
          signal: AbortSignal.timeout(8000),
        });
        const reply = await res.json().catch(() => null);
        if (!res.ok || reply?.status === false) console.warn("Fonnte menolak pesan:", reply);
      } catch (waError) {
        console.warn("Gagal kirim WA Fonnte:", waError);
      }
    }

    return json({
      success: true,
      message: result.created ? "Pendaftaran berhasil dan akun langsung aktif!" : "Akun fundraiser sudah terdaftar.",
      data: { _id: result.fundraiserId, name: account.name, phone },
    });
  } catch (error) {
    return errorResponse(error, "Pendaftaran gagal. Silakan coba lagi.");
  }
}
