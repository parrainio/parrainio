# Parrainio — Architecture A proof of concept (Cloudflare Pages + Workers Free + Upstash + QStash + OVH SMTP)

This folder is an isolated proof of concept. It does not change the existing
Next.js application, the Phase 2 Cloudflare Workers migration, or Vercel.

- Branch: `freebuff/737626847a2b3aa6a6fbc5f5-poc-arch-a`
- Static site output: `poc/architecture-a/site/` (Cloudflare Pages upload folder)
- Worker API: `poc/architecture-a/src/` (bundle ~50 KiB gzip, no Next.js runtime)
- Seed data: `poc/architecture-a/data/seed.json` (267 offers, 11 reviews)

## 1. What is in this folder

| Path | Role |
| --- | --- |
| `src/index.ts` | Worker router: offers, reviews, alert subscriptions, e-mail requests, cron alerts, admin API |
| `src/alerts.ts` | Effective offer signature, diff, 18 batches of 14–15 offers, KV lock, idempotent notify |
| `src/mail.ts` | Minimal SMTP client on `cloudflare:sockets` (no Nodemailer; see report for CPU reason) |
| `src/tokens.ts` | Web Crypto HMAC tokens (same formats as production alert tokens), QStash JWT verification |
| `src/kv.ts` | Upstash REST client (flat commands + pipeline + atomic lock/unlock) |
| `scripts/build-static.mjs` | Isolated static export build (`next build` with `output: "export"`) → `site/` |
| `scripts/static-server.mjs` | Local static server that applies `_redirects`, `_headers`, clean URLs and 404 |
| `scripts/mock-kv.mjs` | Local Upstash-compatible mock (port 4011) with counters |
| `scripts/smtp-mock.mjs` | Local SMTP mock (port 2527, `setNoDelay`) — no e-mail leaves the machine |
| `scripts/measure-cpu.mjs` | V8 CPU profiler measurements (writes `/tmp/poc-cpu.json`) |
| `scripts/test-e2e.mjs` | End-to-end acceptance checks (writes `/tmp/poc-e2e.json`) |
| `scripts/qstash-schedule.mjs` | Creates/lists/deletes the QStash schedule (needs `QSTASH_TOKEN`) |
| `admin/index.html` | Static admin SPA copied to `site/admin/index.html` (token in `sessionStorage`) |
| `wrangler.jsonc` | Worker config (`parrainio-api-poc`, no cron trigger, no paid binding) |
| `.dev.vars.example` | Template for local test variables. Copy to `.dev.vars` (gitignored). |

## 2. Local commands (no secret, no network e-mail)

```bash
# 1. Build the static site (uses mock KV on 4011, starts it if needed)
node poc/architecture-a/scripts/build-static.mjs

# 2. CPU measurements: mock KV + mock SMTP + wrangler dev + static server
node poc/architecture-a/scripts/measure-cpu.mjs

# 3. End-to-end checks, including admin save → Deploy Hook mock → rebuild → page
node poc/architecture-a/scripts/test-e2e.mjs
```

Local ports used: Worker `8789` (inspector `9231`), static `8790`, mock KV `4011`,
mock SMTP `2527`, Deploy Hook mock `8791`. All bind to `127.0.0.1`.

`wrangler pages dev` cannot serve `site/` in this repository: it loads the root
`wrangler.jsonc` (Durable Object bindings from the Phase 2 Workers migration) and
fails. `scripts/static-server.mjs` serves the same folder for tests.

## 3. Static site build

`build-static.mjs` never edits tracked files. It copies `app`, `components`, `lib`,
`data`, `public` and config files to `poc/architecture-a/.static-src/`, then:

1. removes `app/admin` and `app/api` (the endpoints live in the Worker); keeps
   `/favoris` and `/mes-favoris` as static HTML shells (their content comes from
   `localStorage` in the browser);
2. sets `dynamicParams = false` where needed, adds `force-static` to
   `robots.ts` and `sitemap.ts`, and removes `force-dynamic` from the
   `mes-favoris` copy;
3. writes a minimal `next.config.ts` with `output: "export"`, `images.unoptimized`;
4. runs `next build --webpack` with `ALERTS_KV_REST_API_URL/TOKEN` (overrides are
   read from KV at build time);
5. copies `out/` to `site/`, adds `admin/index.html`, `_redirects` (3 legacy
   redirects from `next.config.ts`) and appends `/admin/*` noindex + `no-store`
   to `_headers`.

Optional: set `POC_API_PROXY_ORIGIN=https://<worker-host>` (no trailing slash)
before the build. `_redirects` then gets `/api/* <worker-host>/api/:splat 200`,
so the static pages reach the Worker through Pages (the bundled client calls
`/api/reviews`, `/api/alerts/subscribe`, `/api/referral-request`,
`/api/reverse-request`, `/api/public-offers`; the Worker serves the last one as
an alias of `/api/offers`). Without this proxy, public forms return 404.

Result measured locally: 444 HTML pages (267 offer pages, 101 reverse pages,
12 category pages, 32 blog articles, 25 root pages including `/favoris` and
`/mes-favoris`), 71.4 MiB, 2,134 files (Next build metadata and RSC payloads
included), build 35–55 s on this VM.

## 4. Deploy steps (not done here: no credentials and no DNS change)

All resources are on free plans with no payment method.

### 4.1 Upstash Redis (existing or new free database)

Set the Worker secrets `ALERTS_KV_REST_API_URL` and `ALERTS_KV_REST_API_TOKEN`
to the database REST URL and token. Seed `admin:offer-overrides`,
`admin:reviews` and `admin:boosted-campaign` with the production keys before the
first request. While `admin:offer-overrides` is absent, `GET /api/offers`
returns 503 (alerts must not treat a missing key as an empty override map).
`admin:reviews` uses the embedded seed in read-only mode until the first write.

### 4.2 Worker API

```bash
npx wrangler deploy -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put PARRAINIO_ADMIN_PASSWORD -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put PARRAINIO_ADMIN_SESSION_SECRET -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put ALERTS_SIGNING_SECRET -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put CRON_SECRET -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put QSTASH_CURRENT_SIGNING_KEY -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put ALERTS_KV_REST_API_URL -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put ALERTS_KV_REST_API_TOKEN -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put SMTP_PASSWORD -c poc/architecture-a/wrangler.jsonc
# Other required values (add them as vars in wrangler.jsonc or with
# `npx wrangler secret put <NAME> -c poc/architecture-a/wrangler.jsonc`):
#   SMTP_HOST=ssl0.ovh.net   SMTP_PORT=465   SMTP_USER=<OVH mailbox>
#   API_PUBLIC_URL=https://<worker-test-host>   ADMIN_ORIGIN=https://<pages-test-host>
#   PAGES_DEPLOY_HOOK_URL=https://<deploy-hook-url>
# wrangler.jsonc already sets SITE_URL and PARRAINIO_CONTACT_EMAIL.
```

Use a test domain and test mailboxes first. Do not point DNS at the PoC.

### 4.3 Cloudflare Pages (static site)

1. Create a Pages project with Direct Upload (`wrangler pages deploy poc/architecture-a/site --project-name parrainio-poc`).
2. For automatic rebuilds, use a Git-connected project with a build script that
   runs the static export with the KV env vars, or serve the Direct Upload folder.
   Add a Deploy Hook URL and store it as the Worker secret `PAGES_DEPLOY_HOOK_URL`.
3. Pages Free: 500 builds/month, 1 concurrent build, 20 minutes max, 20 000 files,
   25 MiB per file. This PoC has 2,134 files and 71.4 MiB total.
   Build with `POC_API_PROXY_ORIGIN` set (see section 3) if the static pages must
   call the Worker through the Pages host.

### 4.4 QStash schedule

```bash
QSTASH_TOKEN=... API_PUBLIC_URL=https://<worker-test-host> \
  node poc/architecture-a/scripts/qstash-schedule.mjs
```

Schedule: cron `*/10 6-8 * * *`, method `GET`, destination
`<API_PUBLIC_URL>/api/cron/alerts?slot=1` (the script URL-encodes the destination
so `?slot=1` stays part of it). Each call maps UTC time to batch index 0..17.
QStash Free: 1 000 messages/day, 10 schedules. The schedule call with a real
`QSTASH_TOKEN` was not executed in this PoC.

### 4.5 Admin console

Serve `site/admin/index.html` from Pages at `/admin/`. Enter the Worker URL in the
"URL de l'API" field, then the admin password. The token stays in `sessionStorage`.

## 5. Security notes for the PoC

- `.dev.vars` contains test-only values and is gitignored; recreate it from
  `.dev.vars.example` before running tests.
- No real e-mail is sent by the tests: SMTP points to `127.0.0.1:2527`.
- `SMTP_HOST=ssl0.ovh.net` with `SMTP_PORT=465` uses implicit TLS through
  `cloudflare:sockets` (`secureTransport: "on"`). Plain SMTP is accepted only for
  local hosts.
- Admin login has an in-memory per-isolate rate limit (5 attempts / 10 min). It is
  not shared across isolates; use a long password and put Cloudflare WAF/rate
  limiting in front for production.

## 6. Measured results

See `docs/phase4-prototype-architecture-a.md` for the full report: CPU per
endpoint, KV command counts, rebuild delays, what works, what needs a rewrite,
what Free cannot do, and hidden risks.
