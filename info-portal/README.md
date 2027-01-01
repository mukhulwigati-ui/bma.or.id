# BMA Info

A read-only editorial portal on `https://info.bma.or.id`, using the existing published Sanity `news` documents and referenced category names/images only. It never uses a private token, user sessions, donation data, payment APIs or data writes. The existing `bma-or-id` Worker continues serving the donation site.

- `node --test info-portal/worker.test.mjs tests/bma-info-routing.test.mjs`
- `npx wrangler deploy --dry-run --config wrangler.info.jsonc`
- After approval, deploy **only** the dedicated `bma-info` Worker with `npx wrangler deploy --config wrangler.info.jsonc` using the existing BMA Cloudflare account. Do not change the default `wrangler.jsonc` or the primary Worker. The new Worker has no bindings, no secrets, and only its exact custom hostname.
- Confirm the portal homepage, published article, search, category, CSS, robots and sitemap. Unknown paths fail closed; no auth/API routes on the subdomain. Verify article canonicals and share previews. Only then publish the main-site changes; `/news` and `/news/:slug` redirect to the portal with referral cookie handling intact, and the donation sitemap excludes redirected news.

The index is bounded to the latest 250 published articles; extend pagination before the editorial archive grows past this limit. Ranking labels describe recency, not fabricated traffic/popularity. No content is duplicated into a new database.
