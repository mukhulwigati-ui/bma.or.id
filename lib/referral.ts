// lib/referral.ts — cookie link referral/afiliasi (atribusi klik terakhir).
import type { NextRequest, NextResponse } from "next/server";
import { normalizePhone } from "./fundraiser/core";

export const REFERRAL_COOKIE = "bma_ref";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 hari

// Kode: diawali huruf, 3-20 karakter (huruf kecil/angka).
const CODE_PATTERN = /^[a-z][a-z0-9]{2,19}$/;
// Gelar / awalan umum dilewati agar tidak semua menjadi "muhammad".
const SKIP = new Set(["muhammad", "muhamad", "mohammad", "mohamad", "mochammad", "moch", "muh", "moh",
  "abdul", "siti", "nur", "haji", "hajjah", "ustadz", "ustadzah", "ust", "drs", "dra"]);

export const isReferralCode = (value: string) => CODE_PATTERN.test(value);

/** "Muhammad Budi Santoso" -> "budi". Nama panggilan "Mas Jo" -> "mas". */
export function referralBase(name: unknown): string {
  const words = String(name ?? "")
    .split("@")[0]
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => w.replace(/^\d+/, ""))
    .filter((w) => w.length >= 3);
  return (words.find((w) => !SKIP.has(w)) ?? words[0] ?? "sahabat").slice(0, 16);
}

/** Kode nama, atau nomor HP dari link LAMA. Selain itu string kosong. */
export function cleanReferral(value: unknown): string {
  const text = String(value ?? "").trim();
  if (isReferralCode(text.toLowerCase())) return text.toLowerCase();
  if (!/^\+?\d+$/.test(text)) return "";
  const phone = normalizePhone(text);
  return phone.valid ? phone.international : "";
}

/** Dipanggil dari middleware/proxy. */
export function attachReferralCookie(request: NextRequest, response: NextResponse) {
  const code = cleanReferral(request.nextUrl.searchParams.get("ref"));
  if (code) {
    response.cookies.set(REFERRAL_COOKIE, code, {
      maxAge: MAX_AGE,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

/** Cookie diutamakan, `fallback` (ref dari body) dipakai bila cookie tidak ada. */
export function readReferral(request: Request, fallback?: unknown): string {
  const match = (request.headers.get("cookie") || "").match(
    new RegExp(`(?:^|;\\s*)${REFERRAL_COOKIE}=([^;]*)`)
  );
  return cleanReferral(match?.[1]) || cleanReferral(fallback);
}
