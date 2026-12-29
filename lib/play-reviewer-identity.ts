/** Review-only identity matching. Never use this to grant real roles or finance access. */
type ReviewUser = { id?: string; email?: string | null; email_confirmed_at?: string | null };
type ReviewConfig = { email?: string; userId?: string };
function normalized(value?: string | null) { return (value || "").trim().toLowerCase(); }
export function isReviewConfigured(config: ReviewConfig) {
  return Boolean(normalized(config.email) && normalized(config.email).includes("@"));
}
// Even an unverified matching email or pinned ID must never access actual Mitra operations.
export function isRestrictedReviewIdentity(user: ReviewUser | null, config: ReviewConfig) {
  if (!user) return false;
  const expected = normalized(config.email);
  const pinned = (config.userId || "").trim();
  return Boolean((isReviewConfigured(config) && normalized(user.email) === expected) || (pinned && user.id === pinned));
}
// The simulation requires a VERIFIED exact email, and the pinned immutable ID if configured.
export function mayViewReviewDemo(user: ReviewUser | null, config: ReviewConfig) {
  if (!user || !isReviewConfigured(config) || normalized(user.email) !== normalized(config.email)) return false;
  if (!user.email_confirmed_at || !Number.isFinite(Date.parse(user.email_confirmed_at))) return false;
  const pinned = (config.userId || "").trim();
  return !pinned || user.id === pinned;
}
export function reviewConfig(): ReviewConfig {
  return { email: process.env.BMA_PLAY_REVIEWER_EMAIL, userId: process.env.BMA_PLAY_REVIEWER_USER_ID };
}
