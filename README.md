# loquein-site

The loquein.com landing page: a static site (English `/`, Turkish `/tr/`, German `/de/` plus legal pages) built by
a zero-dependency Node script and served by one Cloudflare Worker with static assets. The Worker itself only answers
`/api/*` (the demo form endpoint, a `503 not_ready` stub until LP-1b). No cookies, no storage, no third-party requests;
every response carries a strict CSP and the security header set from `site/static/_headers` / `worker/headers.ts`.

Status: **live on loquein.com** (LP-go, 3 Dec 2026, reduced). The home pages carry the approved landing design with real
app screenshots; the legal pages (privacy notice, privacy policy, cookie policy and the legal notice
Legal notice / Künye / Impressum, each in EN/TR/DE) are short factual texts under `site/content/<lang>/legal/`, not yet checked by a lawyer. There is no demo form: the calls
to action are `mailto:hello@loquein.com` until LP-1b. Indexing depends on the build target (`APP_URL`): the production
build is indexable, the preview build and host keep `noindex` and `Disallow: /`. `www.loquein.com` redirects to the apex
in the Worker. `npm run check:prod` refuses a production build with a placeholder marker, a noindex or a preview target.

## Run locally

Node 26 LTS (`.nvmrc`), then:

```sh
npm ci
npx playwright install chromium firefox webkit   # once
npm run dev        # build + wrangler dev on https://127.0.0.1:8787 (self-signed certificate)
npm run verify     # everything CI runs: lint, typecheck, build, dist/link/HTML checks, wrangler dry-run, unit, e2e
```

Layout: `site/` (templates, content per language, CSS, JS, fonts, images, static files incl. `_headers`,
`robots.txt`, `.well-known/security.txt`), `worker/` (Worker code), `scripts/` (build + dist checks), `tests/unit/`
(vitest), `tests/e2e/` (Playwright: headers, privacy inventory, CSP, axe, i18n, no-JS, assets, intro, images, legal, contact, indexing, www).

Home page: `site/templates/home.html` + `site/content/<lang>/home.json` (copy) + `home-script.json` (scene data for
`site/assets/js/home.js`), styles in `site/assets/css/landing.css`. Screenshots: `node scripts/images.mjs <dir>` turns
the UI-close PNGs (`<screen>-<lang>.png`) into the committed AVIF/WebP files in `site/assets/img/app/`. The privacy spec writes the
cookie/storage inventory to `inventory/inventory.json` (a CI artifact).

## Deploy

GitHub Actions only (`.github/workflows/deploy.yml`); never run `wrangler deploy` by hand and never without `--env`.

- Push to `main`: deploy `--env preview` to https://preview.loquein.com (Cloudflare Access), then the header and
  privacy specs run against it with the Access service token.
- Production: Actions → Deploy → Run workflow → target `production`; the `production` environment needs Kaan's approval.
  The production build is `APP_URL=https://app.loquein.com` (indexable); the preview deploy builds with the local app and
  stays `noindex`. The production Worker serves `loquein.com` and `www.loquein.com` (custom domains; wrangler creates them).
- Secrets live only in the GitHub environments: `preview` = `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`; `production` = the first two. Missing secrets stop the job at its
  first step with one error line. The API token is rotated every 90 days.
- Rollback: Cloudflare dashboard → Workers → Deployments → Rollback, or `wrangler rollback <version-id>`.
