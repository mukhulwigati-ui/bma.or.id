/** Review-only identity matching. Never use this to grant real roles or finance access. */
type ReviewUser = { id?: string; email?: string | null; email_confirmed_at?: string | null };
type ReviewConfig = { email?: string; userId?: string };
function normalized(value?: string | null) { return (value || "").trim().toLowerCase(); }
function validId(value?: string) { return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)); }
export function isReviewConfigured(config: ReviewConfig) {
  return Boolean(normalized(config.email) && normalized(config.email).includes("@"));
}
// Even an unverified matching email or pinned ID must never access actual Mitra operations.
export function isRestrictedReviewIdentity(user: ReviewUser | null, config: ReviewConfig) {
  if (!user) return false;
  const expected = normalized(config.email);
  const pinned = normalized(config.userId);
  return Boolean((isReviewConfigured(config) && normalized(user.email) === expected) || (pinned && normalized(user.id) === pinned));
}
// Identification is read-only and available only to the verified exact configured email.
export function mayReadReviewIdentity(user: ReviewUser | null, config: ReviewConfig) {
  if (!user || !isReviewConfigured(config) || normalized(user.email) !== normalized(config.email) || !validId(user.id)) return false;
  if (!user.email_confirmed_at || !Number.isFinite(Date.parse(user.email_confirmed_at))) return false;
  const pinned = normalized(config.userId);
  return !pinned || (validId(pinned) && normalized(user.id) === pinned);
}
// Activation always requires the immutable user ID as well as the verified exact email.
export function mayViewReviewDemo(user: ReviewUser | null, config: ReviewConfig) {
  return validId(normalized(config.userId)) && mayReadReviewIdentity(user, config);
}
export function reviewConfig(): ReviewConfig {
  return { email: process.env.BMA_PLAY_REVIEWER_EMAIL, userId: process.env.BMA_PLAY_REVIEWER_USER_ID };
}
