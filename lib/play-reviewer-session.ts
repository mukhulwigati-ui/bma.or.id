import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isReviewConfigured, mayViewReviewDemo, reviewConfig } from "./play-reviewer-identity";

/** Read-only session validation; no profile, finance, Sanity, or device writes. */
export async function getReviewAccess(): Promise<"allowed" | "anonymous" | "denied"> {
  const config = reviewConfig();
  if (!isReviewConfigured(config)) return "denied";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return "denied";
  try {
    const jar = await cookies();
    const supabase = createServerClient(url, key, {
      cookies: { getAll: () => jar.getAll(), setAll: () => { /* Server component, no mutations. */ } },
    });
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return "anonymous";
    return mayViewReviewDemo(data.user, config) ? "allowed" : "denied";
  } catch { return "denied"; }
}
