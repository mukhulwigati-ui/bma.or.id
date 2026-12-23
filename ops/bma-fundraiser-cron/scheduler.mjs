/**
 * Native Cloudflare Cron Trigger for BMA's Casaku reconciliation and fundraiser push retries.
 * Standalone Worker name: bma-fundraiser-cron (same account as bma-or-id).
 * Deploy as a JavaScript module, compatibility date 2026-12-17.
 * Required compatibility flag: fetch_redirect_error (fail closed on redirects).
 * Bind service BMA -> bma-or-id and secret_text CRON_SECRET -> same secure value
 * as CRON_SECRET on bma-or-id. Never commit or log either secret.
 * Schedule: * * * * * (UTC). Disable workers.dev and preview URLs; no routes.
 * Keep the old external cron-job.org reconciliation job disabled to avoid duplication.
 * Enable Workers logs for this scheduler and check bma-reconcile-complete counts.
 * The fetch handler intentionally does not expose reconciliation to the public.
 */
export async function reconcile(env) {
  if (!env.CRON_SECRET || !env.BMA) throw new Error("BMA cron is not configured");
  const response = await env.BMA.fetch("https://bma.or.id/api/cron/casaku-reconcile", {
    method: "GET",
    headers: { Authorization: "Bearer " + env.CRON_SECRET, "Cache-Control": "no-cache" },
    redirect: "error",
  });
  if (!response.ok) throw new Error("BMA reconciliation HTTP " + response.status);
  const body = await response.json();
  if (body.success !== true || !body.pushRetry) throw new Error("Invalid BMA reconciliation response");
  const s = body.summary || {}, p = body.pushRetry || {};
  const count = x => Number.isFinite(x) ? x : null;
  console.log(JSON.stringify({ event: "bma-reconcile-complete", checked: count(s.checked), paid: count(s.paid), pending: count(s.pending), paymentErrors: count(s.errors), pushChecked: count(p.checked), pushCompleted: count(p.completed), pushRetry: count(p.retry), pushErrors: count(p.errors) }));
}
export default {
  async scheduled(controller, env) { await reconcile(env); },
  async fetch() { return new Response("Not found", { status: 404 }); },
};
