// lib/member.ts — logika bersama halaman akun (aman dipakai di client).
import {ownsDonationRow} from "./donation-ownership";

export const SUCCESSFUL_STATUSES = ["success", "paid", "completed", "settlement", "settled", "capture"];
export const PENDING_STATUSES = ["pending", "unpaid", "waiting", "processing"];

export const normalizeStatus = (s: unknown) => String(s || "pending").trim().toLowerCase();
export const isSuccessful = (s: unknown) => SUCCESSFUL_STATUSES.includes(normalizeStatus(s));
export const isPending = (s: unknown) => PENDING_STATUSES.includes(normalizeStatus(s));
export const donationTitle = (d: any): string =>
  String(d?.program_name || "").trim() || String(d?.programTitle || "").trim() || "Sedekah Umum BMA";
export const donationId = (d: any): string =>
  String(d?.invoice_id || d?.order_id || d?.orderId || d?.transaction_id || d?.casaku_transaction_id || "").trim();
export const sumAmount = (rows: any[]) =>
  rows.reduce((total, d) => total + (Number(d?.amount) || 0), 0);

export function formatDate(value: unknown, month: "short" | "long" = "long"): string {
  const date = new Date(String(value ?? ""));
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("id-ID", { day: "numeric", month, year: "numeric", timeZone: "Asia/Jakarta" })
    : "-";
}

/** Hanya path internal, agar ?redirect= tidak bisa mengarah ke situs lain. */
export function safeRedirect(value: string | null, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return fallback;
  return value.startsWith("/login") ? fallback : value;
}

export const loginUrl = (from: string) => `/login?redirect=${encodeURIComponent(from)}`;

/** null = belum login. Gangguan jaringan dilempar agar tidak dianggap logout. */
export async function getCurrentUser(supabase: any): Promise<any | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403) return null;
    throw error;
  }
  return data.user ?? null;
}

/** Profil dibuat hanya jika memang belum ada; tidak pernah menimpa data lama. */
export async function ensureProfile(supabase: any, user: any): Promise<any> {
  const read = () => supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();

  const first = await read();
  if (first.error) throw first.error;
  if (first.data) return first.data;

  const meta = user.user_metadata || {};
  const fresh = {
    id: user.id,
    email: user.email,
    name: meta.full_name || meta.name || user.email?.split("@")[0] || "Dermawan",
    avatar: meta.avatar_url || meta.picture || "",
    phone: "",
  };
  const { error } = await supabase.from("profiles").upsert(fresh, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
  const second = await read();
  if (second.error) throw second.error;
  return second.data ?? fresh;
}

const PAGE_SIZE = 1000; // batas baris bawaan Supabase per permintaan

/** Ambil semua halaman agar riwayat dan total tidak terpotong. */
async function fetchAll(query: () => any): Promise<{ data: any[]; error: any }> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query().range(from, from + PAGE_SIZE - 1);
    if (error) return { data: [], error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null };
  }
}

/** Donasi MILIK user saja. Tidak ada fallback tanpa filter. */
export async function fetchMyDonations(supabase: any, user: any): Promise<any[]> {
  const base = () =>
    supabase.from("donations").select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

  // Cocokkan email hanya jika email sudah terverifikasi.
  if (user.email && user.email_confirmed_at) {
    const email = String(user.email).replace(/["\\]/g, "\\$&");
    const result = await fetchAll(() => base().or(`user_id.eq.${user.id},and(user_id.is.null,donor_email.eq."${email}")`));
    if (!result.error) return result.data.filter(row=>ownsDonationRow(row,user));
    console.warn("Pencarian lewat email gagal, memakai user_id saja:", result.error);
  }

  const { data, error } = await fetchAll(() => base().eq("user_id", user.id));
  if (error) throw error;
  return data.filter(row=>ownsDonationRow(row,user));
}

