import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isReviewConfigured, mayReadReviewIdentity, mayViewReviewDemo, reviewConfig } from "./play-reviewer-identity";

/** Read-only session validation; no profile, finance, Sanity, or device writes. */
async function readReviewUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const jar = await cookies();
    const supabase = createServerClient(url, key, {
      cookies: { getAll: () => jar.getAll(), setAll: () => { /* Server component, no mutations. */ } },
    });
    const { data, error } = await supabase.auth.getUser();
    return error ? null : data.user;
  } catch { return null; }
}
export async function getReviewAccess(): Promise<"allowed" | "anonymous" | "denied"> {
  const config = reviewConfig();
  if (!isReviewConfigured(config) || !config.userId) return "denied";
  const user = await readReviewUser();
  if (!user) return "anonymous";
  return mayViewReviewDemo(user, config) ? "allowed" : "denied";
}
// An authenticated reviewer can retrieve only their OWN UUID for private owner configuration.
// This does not enable the demo or grant privileges when the immutable pin is absent.
export async function getOwnReviewId(): Promise<string | null> {
  const config = reviewConfig();
  if (!isReviewConfigured(config)) return null;
  const user = await readReviewUser();
  return user && mayReadReviewIdentity(user, config) ? user.id : null;
}
