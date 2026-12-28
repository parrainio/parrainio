# Phase 4 — Prototype Architecture A: Cloudflare Pages + Workers Free

Date: 28 December 2026
Branch: `freebuff/737626847a2b3aa6a6fbc5f5-poc-arch-a`
Status: proof of concept built and tested locally. **Not deployed.** No DNS record changed.
Budget: €0/month. No paid resource, no payment method, no billing.

## 1. Result in one page

A working proof of concept of Architecture A exists in `poc/architecture-a/`:

- a static Cloudflare Pages export of the public site (444 HTML pages, 267 offer pages, 71.4 MiB);
- a lean Worker API (252.5 KiB raw, 51.2 KiB gzip) for admin, offers, reviews, alerts, e-mail, and cron batches;
- an 18-batch alert system for all 267 offers, with a KV lock and per-offer signatures;
- a static admin console (`site/admin/index.html`);
- local tests: **16/16 end-to-end checks pass**, including admin save → Deploy Hook → rebuild → public page update.

| Item | Status |
| --- | --- |
| Static site with all public URLs | Works locally (444 HTML, 267 offers, sitemap 338 URLs, robots, 3 redirects) |
| Worker endpoints (read/update, auth, reviews, alerts, e-mail) | Work locally against mock KV and mock SMTP |
| QStash scheduling | Simulated locally (cron expression, JWT signature check, 18 slots). A real QStash schedule is not created. |
| Real deployment to test addresses | **Not done**: the environment has no Cloudflare, QStash, or Upstash production credentials |
| Real Worker CPU in production | **Not measured**: only local `wrangler dev` measurements exist |
| Real OVH SMTP delivery | **Not tested**: all tests use a local SMTP mock and `@example.test` addresses |
| Admin update → public page | Verified locally through two full static rebuilds (latest: 34.9 s and 39.2 s; earlier runs 32.7–41.4 s) |
| Alerts without duplicates | Verified locally: 18 batches, 267 unique offers, 1 e-mail per change, 0 on replay, 409 on overlap |

Existing files are intact: the 40 tracked files modified by Phase 2 stay uncommitted and untouched. Phase 4 adds only `poc/architecture-a/` and this report. No commit, no push, no DNS change.

## 2. What was built

### Step 1 — Preservation

- New branch `freebuff/737626847a2b3aa6a6fbc5f5-poc-arch-a` from the Phase 2/3 branch.
- All Phase 4 code lives in `poc/architecture-a/`. The root Next.js application, the Phase 2 Worker (`worker.ts`, `wrangler.jsonc`, `open-next.config.ts`), Vercel configuration, and `data/*.json` are not modified.
- `.dev.vars` holds test-only values (gitignored). `.dev.vars.example` is versioned.

### Step 2 — Public static site

`scripts/build-static.mjs` builds a static export (`output: "export"`) from an isolated copy (`.static-src/`):

- 444 HTML pages: 267 `/offres/<slug>`, 101 `/demander-ma-reverse/<slug>`, 12 category pages, 32 blog articles, 25 root pages (including `/favoris`, `/mes-favoris` and `404.html`), 6 `/comparatif/*` pages, and `admin/index.html` (267 + 101 + 12 + 32 + 25 + 6 + 1 = 444).
- `sitemap.xml` (338 URLs, including all 267 offers), `robots.txt` (same rules as production), SEO canonical, title, H1, and JSON-LD on offer pages.
- `_redirects`: the 3 permanent redirects from `next.config.ts`.
- `_headers`: the 3 production cache rules plus `/admin/*` with `X-Robots-Tag: noindex` and `Cache-Control: no-store`.
- Size: 2,134 files, 71.4 MiB (74,883,819 bytes). Cloudflare Pages Free allows 20,000 files and 25 MiB per file.

Workarounds for `output: "export"` (in the temporary copy only, never in tracked files):
- `dynamicParams = false` in dynamic routes (all slugs are already listed);
- `export const dynamic = "force-static"` added to `robots.ts` and `sitemap.ts`;
- `export const dynamic = "force-dynamic"` removed from the `mes-favoris` copy (its content comes from `localStorage`);
- `/favoris` and `/mes-favoris` are kept as static HTML shells.

Overrides are read from Upstash (or the mock KV) at build time, so an admin save plus a rebuild publishes the new values.

### Step 3 — Worker API

Pure Worker (no Next.js), Web Crypto HMAC tokens, Upstash REST calls, native socket SMTP client.

| Route | Role |
| --- | --- |
| `GET /api/offers` (alias `/api/public-offers`) | 267 effective offers (seed + KV overrides); the alias matches the path used by the existing Next.js client |
| `POST /api/reviews` | Review submission → `pending` in KV `admin:reviews` |
| `POST /api/alerts/subscribe` | Double opt-in: KV record + signed confirmation e-mail |
| `GET/POST /api/alerts/confirm` | Confirmation form (GET), activation (POST) |
| `GET /api/alerts/unsubscribe` | Signed unsubscribe link |
| `POST /api/referral-request`, `/api/reverse-request` | Contact e-mail to `PARRAINIO_CONTACT_EMAIL` with `Reply-To` visitor |
| `GET/POST /api/cron/alerts` | Alert batch (`batch`, `count`, `dryRun`, `slug`, or `slot=1`); accepts `CRON_SECRET` or QStash JWT |
| `POST /api/admin/login` | Password → HMAC Bearer token (8 h) |
| `GET /api/admin/offers`, `GET/PUT /api/admin/offers/:slug` | List, read, update override; optional Deploy Hook call |
| `GET /api/admin/reviews`, `POST /api/admin/reviews/:id` | Review moderation |
| `POST /api/admin/publish` | Trigger the Pages Deploy Hook |

Details:
- Alert tokens use the production format (`base64url({e,s}).HMAC`, SHA-256 e-mail hash), so links already sent stay valid.
- QStash signature check: HS256 JWT with `iss=Upstash`, expiry, `nbf`, exact `sub` URL, and body. Replay on another URL returns 401.
- `PUT /api/admin/offers/:slug` supports `reversalMode` `fixed` (amount → `reversalFixedAmount` + label, with fr-FR thousands separator), `none`, and `auto` (free label; `reversalMode` and the structured amounts are set to `null` so the label wins in the public build). `range` and `commission` are not ported; the admin console warns that saving such an offer replaces its mode.
- E-mail uses a minimal SMTP client on `cloudflare:sockets` with implicit TLS on port 465 (plaintext only for localhost) and a 15-second global timeout. Nodemailer was removed (see section 4.1).
- Rate limits are in memory per isolate; the client IP comes from `CF-Connecting-IP` first.

### Step 4 — Scheduled alerts

- 18 batches of 14–15 offers (`position % 18 === batch index`): 267 offers, no overlap.
- QStash schedule (script `scripts/qstash-schedule.mjs`): cron `*/10 6-8 * * *`, `GET <API_PUBLIC_URL>/api/cron/alerts?slot=1`. The Worker maps 06:00–08:50 UTC (every 10 minutes) to batch 0..17.
- Lock: KV `SET alert:batch-lock:<i>/18 <runId> NX EX 600`, released by compare-and-delete `EVAL`. A concurrent run returns HTTP 409.
- Per-offer signature `alertsig:<slug>` stores `{signature, lastNotifiedSignature, checkedAt, changedFields}`. First run stores references. A changed offer notifies only subscribers with status `active`. Replay sends nothing.
- Subscribers: `alert:<sha256(email)>:<slug>` with `pending|active|unsubscribed`.

### Step 5 — Local test environment

- Worker: `wrangler dev` on `127.0.0.1:8789` (inspector 9231), real `workerd`.
- KV: `scripts/mock-kv.mjs` on `4011` (GET/SET NX EX/EXISTS/DEL/SCAN/EVAL/pipeline, command counters).
- SMTP: `scripts/smtp-mock.mjs` on `2527` (copy of the repository mock with `setNoDelay(true)`).
- Static: `scripts/static-server.mjs` on `8790` (clean URLs, `_redirects`, `_headers`, 404).
- Deploy Hook: local HTTP server on `8791`.
- `wrangler pages dev` does not start in this repository: it loads the root `wrangler.jsonc` (Durable Object bindings from Phase 2) and fails. The local static server replaces it for tests.

## 3. What works (local evidence)

End-to-end checks: **16/16 pass** (`scripts/test-e2e.mjs`, results in `/tmp/poc-e2e.json`).

1. Static structure: index, offers, 404, admin, 3 redirects, `_headers`, favicon, `/favoris`, `/mes-favoris` (noindex, H1).
2. 267 offer pages, 12 category pages, 32 blog articles; all 267 slugs in `sitemap.xml`.
3. SEO: canonical, title, H1, JSON-LD; robots.txt with `Disallow: /admin` and `/api`; sitemap 338 URLs.
4. Secret scan: 2,134 files checked, 0 test secret found.
5. Admin auth: 401 for wrong password, no token, or forged token; 200 with a valid Bearer token.
6. Offers: 267 from admin, `/api/offers`, and alias `/api/public-offers`; BoursoBank override (24 €) read from KV.
7. Admin reversal modes: switching BoursoBank from `fixed` to `auto` clears `reversalMode` and `reversalFixedAmount`; switching back to `fixed` 24 restores 24 € on the public API.
8. Reviews: bad rating and honeypot → 400; valid review → `pending` in KV; admin approval → `approved`.
9. Alerts: subscribe → 1 confirmation e-mail (mock) → signed link → confirmation form → activated; second subscribe → `already-subscribed`.
10. Unsubscribe: signed HMAC token → `unsubscribed`; re-subscribe works.
11. Baseline: 18 batches → 267 unique offers (14–15 per batch), 267 signatures, 0 e-mail, 588 KV commands.
12. Change: two parallel batch calls → HTTP 200 and 409 (lock); exactly 1 e-mail; replay → `noChange=15`, 0 e-mail.
13. QStash: valid JWT 200; tampered 401; replayed on another URL 401; `slot=1` outside the window 400.
14. E-mail requests: referral and reverse → 200, invalid → 400; all 5 messages captured by the local mock only (`@example.test` or `parrainage@parrainio.fr`).
15. Admin save `reversalFixedAmount: 26.5` + `rebuild: true` → Deploy Hook called → rebuild 34.9 s → `/offres/boursobank.html` shows 26,50 €. Restore to 24 € → rebuild 39.2 s → page shows 24 € again; public API confirms.
16. Admin console static, no password inside, token in `sessionStorage`.

Typecheck: `tsc --noEmit` passes. `wrangler deploy --dry-run`: 252.46 KiB, 51.22 KiB gzip. No cron trigger and no paid binding in `wrangler.jsonc`.

## 4. Actual measurements

Environment: local `wrangler dev` (workerd), V8 CPU profiler through the inspector at 100 µs sampling, 1 warm-up + 3–5 runs per row (median), on a shared cloud VM. `/tmp/poc-cpu.json`. CPU is **local** CPU: it is not a Cloudflare production measurement.

### 4.1 Endpoint CPU (final run after audit fixes, 18:19 UTC)

| Endpoint | CPU min / median / max (ms) | Wall median (ms) | Note |
| --- | --- | --- | --- |
| `POST /api/admin/login` | 4.03 / 7.16 / 12.15 | 20.3 | Web Crypto HMAC |
| `GET /api/admin/offers` (267) | 2.23 / 5.26 / 9.57 | 20.1 | |
| `GET /api/offers` (267, public) | 4.80 / 6.82 / 8.28 | 16.6 | JSON of 267 offers |
| `GET /api/admin/offers/boursobank` | 6.41 / 6.79 / 7.32 | 13.1 | |
| `PUT /api/admin/offers/boursobank` | 5.81 / 7.07 / 9.46 | 15.7 | KV GET + SET |
| `POST /api/reviews` | 4.42 / 5.49 / 5.49 | 13.5 | KV GET + SET |
| `GET /api/cron/alerts?dryRun=1` (15 offers) | 5.62 / 8.20 / 10.63 | 16.0 | reads only |
| `GET /api/cron/alerts` first reference (18 lots) | 4.26 / 8.89 / 18.54 | 19.0 | 18 samples, 1 per lot; 6 of 18 above 10 ms |
| `POST /api/alerts/subscribe` (KV + SMTP) | 6.62 / 9.58 / 10.17 | 18.2 | includes confirmation e-mail |
| `POST /api/alerts/confirm` | 3.92 / 5.14 / 5.81 | 14.1 | |
| `GET /api/cron/alerts` change + e-mail (3 rounds) | 9.85 / 9.93 / 26.81 | 24.6 | 3 samples, 1 e-mail each; one outlier at 26.8 ms |
| `GET /api/cron/alerts` replay (no change) | 6.36 / 8.20 / 9.53 | 18.1 | lock + reads + unlock |
| `POST /api/referral-request` (SMTP) | 2.47 / 5.33 / 5.82 | 12.6 | |
| `POST /api/reverse-request` (SMTP) | 6.30 / 7.33 / 9.35 | 16.0 | |

Reference batch samples (ms): 18.54, 8.80, 8.28, 7.94, 10.47, 6.33, 8.89, 6.92, 4.26, 10.76, 8.21, 9.06, 7.41, 7.79, 10.84, 9.82, 11.72, 11.19.
Change-notify samples (ms): 9.93, 26.81, 9.85.

Run-to-run variation is significant on this shared VM (about ±2–5 ms, with occasional 15–30 ms outliers). The preceding run (18:00 UTC, before the last audit fixes) gave: login 4.88, admin offers 9.84 (max 18.63), public offers 6.63, save 6.94, dryRun 7.14, first reference median 8.93 (max 14.35, 6 of 18 above 10 ms), subscribe 7.44, notify **16.05 ms median** (14.35–16.32), replay 10.76, referral 1.93, reverse 2.46. Earlier runs also showed `PUT saveOffer` at 10.06 ms and a 30 ms first-reference outlier. The profiler counts native runtime work (URL parsing, JSON, serialization, waits) in the top frames; own business code is usually 1–4 ms.

**Conclusion for criterion 6:** every median in the final run is below 10 ms, but the tails are not: 6 of 18 first-reference batches exceed 10 ms (max 18.54), login max 12.15, subscribe max 10.17, dryRun max 10.63, and the change-notify path reached a 16.05 ms median in the preceding run and a 26.81 ms outlier in the final run. The local evidence therefore does **not** prove that the Free 10 ms CPU limit is safe for the alert and login paths; real Workers CPU must be measured after deployment.

Optimizations done before concluding:
1. Replaced Nodemailer with a minimal SMTP client on `cloudflare:sockets`. Bundle size fell from 138.44 KiB to 51.22 KiB gzip (final code).
2. Found that most of the 45–65 ms "CPU" seen on e-mail endpoints was blocked socket wait from the test mock's TCP Nagle delay (~40 ms), counted by the local profiler as CPU:
   - Nodemailer + original mock: subscribe 64.76 ms median, referral 47.06 ms, reverse 53.51 ms;
   - native client + original mock: subscribe 51.69 ms, referral 49.67 ms, reverse 46.49 ms;
   - native client + `setNoDelay(true)` mock: subscribe 7.14 ms, referral 1.93–7.89 ms, reverse 2.46–4.22 ms.
   The remaining cost is mostly network wait and KV round trips, not JavaScript.
3. Kept the alert path lean: 4 KV round trips and 588 commands for the 18 baseline batches.

These optimizations do not prove production CPU. The 16 ms notify path and the 10–14 ms tails must be measured on a real Workers Free deployment. If they exceed 10 ms in production, the options are: fewer round trips per batch (merge lock release into the write pipeline), an HTTP e-mail API instead of SMTP, or the $5/month Workers Paid plan (excluded by the €0 rule).

### 4.2 KV reads/writes (Upstash REST)

| Measure | Value |
| --- | --- |
| Baseline first reference, 18 batches / 267 offers | 588 commands total, 32.7 per batch, 4 HTTP round trips per batch |
| Commands per no-change batch (lock + overrides + 15 GET + unlock) | about 18 |
| Keys after baseline | 270 (267 signatures + 3 seed keys) |
| Overrides key | one JSON map (`admin:offer-overrides`), read by every batch and by the build |
| Estimated Upstash use | roughly 10,000–18,000 commands/month for alerts; far below 500,000/month Free |

### 4.3 Static delivery

The static server serves files directly; no Worker code runs, so Worker CPU is **0 ms** per visit by design.

| Path | Local wall median | Bytes |
| --- | --- | --- |
| `/` | 3.7 ms | 642,206 |
| `/offres` | 3.8 ms | 684,351 |
| `/offres/boursobank` | 1.1 ms | 100,226 |
| `/sitemap.xml` | 0.6 ms | 55,889 |
| `/admin/` | 0.5 ms | 14,365 |

Real Cloudflare edge delivery times are not measured (no deployment). Page sizes are unchanged from the Next.js static export; `/admin/` adds 14 KB.

### 4.4 Rebuild delay

| Measure | Value |
| --- | --- |
| Full static export on this VM | 32.7–55 s across runs; consecutive rebuild pairs: 34.9 s and 39.2 s (latest), 32.7 s and 35.3 s (audit rerun), 40.2 s and 41.4 s (earlier run) |
| Output | 444 HTML pages, 2,134 files, 71.4 MiB |
| Trigger | `PUT /api/admin/offers/:slug` with `rebuild: true`, or `POST /api/admin/publish` → Pages Deploy Hook |
| Real Pages total delay | not measured: build time + upload + CDN propagation |

## 5. Acceptance criteria (Step 6)

| # | Criterion | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Public pages work without Worker CPU per visit | **Yes by design, local** | Static files served by Pages; local static server; 0 Worker invocation. Real Pages test pending. |
| 2 | All 267 offers accessible | **Yes, local** | 267 `/offres/<slug>` pages, 267 in sitemap, 267 from `/api/offers`; 14–15 per alert batch, no overlap. |
| 3 | Admin updates propagate to public pages | **Yes, local** | Save → Deploy Hook → rebuild → page shows 26,50 €, restore → 24 €. |
| 4 | E-mail works | **Yes, local mock only** | Subscription confirmation, change alert, referral and reverse requests captured by SMTP mock. Real OVH delivery not tested. |
| 5 | Alerts work without duplicates | **Yes, local** | 267 first references, 1 e-mail per change, 0 on replay, 409 on overlap, signature QStash JWT. |
| 6 | Dynamic endpoints within free CPU limits | **Not proven** | Final local medians are 5.1–9.9 ms, but tails exceed 10 ms (first reference max 18.54 ms with 6/18 samples above 10; notify median 16.05 ms in the preceding run, 26.81 ms outlier in the final run; login max 12.15). Real Workers CPU not measured. |
| 7 | No paid resources or billing | **Yes** | No paid binding, no payment method, no paid API; only free plans are used in the design. |

## 6. What needs rewriting before a full migration

1. **Static forms are not connected to the Worker by default.** The bundled client JavaScript calls relative paths `/api/reviews`, `/api/alerts/subscribe`, `/api/referral-request`, `/api/reverse-request` and `/api/public-offers` on the Pages origin, where no endpoint exists. The Worker serves `/api/offers` and the alias `/api/public-offers`. `build-static.mjs` accepts `POC_API_PROXY_ORIGIN`: when set, it adds `/api/* <worker-origin>/api/:splat 200` to `_redirects`. The proxy was not tested on a real Pages host because the Worker URL is unknown (no deployment), so public forms would return 404 on a Pages upload built without this variable.
2. **Admin parity.** The Worker port covers 6 of the 10 production admin actions. Missing: range and commission reversal modes, description/steps/logo edits, logo upload (local filesystem in production), featured offers configuration, boosted campaign, JSON export, blog publishing and its scheduled task. The PoC admin console edits a subset (name, partner reward, fixed/none/free reversal, code, link, conditions). In `auto` mode the Worker sets `reversalMode`, `reversalFixedAmount` and `reversalRate` to `null`, so the free label applies to the public build; a `range` or `commission` offer saved from the console loses its structured mode.
3. **Static build patches.** A real migration must apply the `output: "export"` changes in source code, not in a temporary copy: `dynamicParams`, `force-static` on metadata routes, `mes-favoris` marker, removal of `app/admin`, `app/api`, middleware, and Session/server-action code.
4. **No server-side search.** `/api/offers` returns all 267 offers in one JSON response. Filtering stays client-side, as today on `/offres`. Add a search endpoint only if the catalogue grows.
5. **KV bootstrap.** The Worker expects the keys `admin:offer-overrides`, `admin:reviews`, and `admin:boosted-campaign`. If `admin:offer-overrides` is absent, `GET /api/offers` returns 503. A seed or migration script is needed.
6. **Shared rate limiting.** Current limits are per isolate in memory. Use a KV/Upstash counter or Cloudflare WAF for real protection.
7. **Unsubscribe is a GET side effect.** Mail scanners can open the link and unsubscribe a user. Move the state change to a POST form like the confirmation flow.
8. **Review IDs** use max+1 on a JSON array; concurrent submissions can collide. Use UUIDs or a KV counter.
9. **Auth storage.** The admin token is in `sessionStorage` (XSS-readable) instead of an HttpOnly cookie. Set `ADMIN_ORIGIN` in production (default is `*`).
10. **Image optimization.** `images.unoptimized` is required by static export; no `/_next/image`. Images are ~4.8 MB of `public/`. If resizing is needed, use Cloudflare Images or pre-generated sizes.
11. **SMTP client scope.** Supports AUTH LOGIN and implicit TLS 465 only; no STARTTLS, attachments, or AUTH PLAIN. A 15-second global timeout ends stalled sends. OVH behaviour (sender, quota, TLS, deliverability) is unverified.
12. **Confirmation page links.** The Worker HTML pages link to `/` on the Worker host, not the public site. The confirmation link needs `API_PUBLIC_URL` set to the Worker origin, otherwise it falls back to `SITE_URL` where `/api/alerts/confirm` does not exist.
13. **QStash schedule script not executed.** `scripts/qstash-schedule.mjs` URL-encodes the destination so `?slot=1` stays in the path; this follows the QStash v2 convention but was not confirmed against the live API (no `QSTASH_TOKEN`).

## 7. What the free plan cannot do (or does not prove)

- **Production CPU is unproven.** Workers Free stops a request that exceeds 10 ms CPU. Local medians are below 10 ms in the final run, but tails exceed 10 ms on first-reference batches (18.54 ms max), login (12.15 ms max), and notify (16.05 ms median in the preceding run, 26.81 ms outlier in the final run). A real deployment on the free plan must measure CPU with Cloudflare metrics/logs. If these paths exceed 10 ms in production, the free plan cannot absorb them without code changes or an HTTP e-mail API.
- **Real deployment.** Cloudflare, Upstash, QStash and OVH credentials were absent. Nothing ran on Cloudflare's network, so edge latency, Pages build queue, Deploy Hook latency, TLS to OVH, and QStash delivery are unmeasured.
- **Pages Free limits:** 500 builds/month, 1 concurrent build, 20 minutes per build, 20,000 files, 25 MiB per file. A manual rebuild takes ~40 s locally; at 16 builds/day the 500/month quota is reached. Each save with `rebuild: true` starts a build, and there is no coalescing.
- **QStash Free limits:** 1,000 messages/day, 10 schedules. The PoC uses 18 messages/day and 1 schedule. Delivery retries that land after 08:50 UTC hit the closed window and return 400, so that batch is lost for the day.
- **Upstash Free limits:** 500,000 commands/month, 10 GB bandwidth, 250 MB storage. Estimates are far below these limits; one large overrides key is read 18 times/day and at each build.
- **OVH SMTP:** sender, quotas, SPF/DKIM/DMARC, and real TLS handshake were not tested. Port 25 is not usable on Workers; port 465 is used.
- **No ISR / no on-demand purge of static HTML:** every content change needs a full rebuild (40–55 s local plus Pages queue and propagation). Without a deploy, a change stays in KV only.
- **Durable Objects, Cloudflare KV, D1, Queues** were not used (architecture choice: Upstash Free, no paid Workers features).

## 8. Hidden limitations and operational risks

- **Silent stale build:** at build time, if Upstash is unreachable, `lib/adminKv.ts` falls back to `data/offer-overrides.json` from Git. A build can publish older values without failing. Check the build logs and add an explicit failure mode.
- **Lost updates on overrides:** admin save is GET → merge → SET of the whole map, without WATCH/Lua. Two admins saving at the same time can overwrite each other.
- **Missed notification risk (at-most-once), not duplicate risk:** for a changed offer, the new signature is written before subscribers are scanned and before e-mails are sent. If the subscriber scan fails, or no e-mail is sent, the code restores the previous signature so the next batch retries (if that restore also fails, the change is lost; status `storage-unavailable`). If some sends succeed and others fail, the new signature stays, so failed subscribers are not retried. If the isolate stops between the signature write and the sends, nobody is notified on later runs. Duplicate e-mails are avoided by design.
- **Lock TTL:** 600 s. Each e-mail now has a 15-second timeout, but a batch with many subscribers can still exceed 600 s and allow an overlapping run. QStash HTTP timeout and retries interact with this.
- **Late or missed QStash call:** `?slot=1` returns 400 outside 06:00–08:50 UTC. There is no catch-up. Slots are UTC, so local time shifts with daylight saving.
- **One-click unsubscribe GET** can be triggered by security scanners.
- **Deploy Hook URL is a bearer secret:** anyone with it can consume the 500 builds/month. Keep it as a Worker secret.
- **Deploy Hook failure:** KV is updated but the public site stays old; the admin console only reports `rebuildTriggered: false`. No retry or alert.
- **In-memory rate limits** reset on cold start and are not shared between isolates; `CF-Connecting-IP` is trusted only behind Cloudflare.
- **No audit log** for admin changes; `lastUpdated` is overwritten on each save.
- **Test secrets in `.dev.vars`:** test-only, gitignored. `.dev.vars.example` contains dummy values; never reuse them in production.
- **`wrangler pages dev` incompatibility:** local Pages emulation needs the separate static server because the root Workers config is loaded first.
- **`nodejs_compat` flag** is still enabled in `wrangler.jsonc` although the Worker no longer needs Node libraries.

## 9. Real deployment checklist (when credentials exist)

1. Set Cloudflare secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) in Freebuff project secrets, then:
   `npx wrangler deploy -c poc/architecture-a/wrangler.jsonc` (test `workers.dev` URL only).
   Rebuild the static site with `POC_API_PROXY_ORIGIN=https://<worker-test-host>` so `_redirects` proxies `/api/*` to the Worker.
2. Configure Worker secrets and variables: `ALERTS_KV_REST_API_URL/TOKEN` (Upstash), `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD`, `API_PUBLIC_URL`, `ADMIN_ORIGIN`, `PAGES_DEPLOY_HOOK_URL`.
3. Deploy `poc/architecture-a/site` to a test Pages project and record its `pages.dev` URL; do not touch DNS.
4. Create the QStash schedule with `QSTASH_TOKEN` and `API_PUBLIC_URL` (script as above).
5. Measure on Cloudflare: Worker CPU per route, alarm batch CPU on change days, Pages build/deploy delay after a save, real SMTP delivery to a test mailbox.
6. Decide only then whether the free plan covers the real notify CPU; otherwise apply the listed code optimizations before any migration.

## 10. Files

- PoC: `poc/architecture-a/` (see `poc/architecture-a/README.md` for commands).
- Worker: `src/index.ts`, `src/alerts.ts`, `src/mail.ts`, `src/tokens.ts`, `src/kv.ts`, `src/env.ts`.
- Scripts: `build-static.mjs`, `measure-cpu.mjs`, `test-e2e.mjs`, `harness.mjs`, `mock-kv.mjs`, `smtp-mock.mjs`, `static-server.mjs`, `qstash-schedule.mjs`, `export-data.mjs`.
- Admin console: `admin/index.html` (copied to `site/admin/index.html`).
- Test outputs: `/tmp/poc-cpu.json` (CPU rows), `/tmp/poc-e2e.json` (16 checks).
- Local commands: `node poc/architecture-a/scripts/build-static.mjs`, `measure-cpu.mjs`, `test-e2e.mjs`.
