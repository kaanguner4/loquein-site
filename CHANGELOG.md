# Changelog

## SHOTS-C — 2026-12-12
- The nine "Inside the app" screens (27 shots, 108 files) re-shot from the canned Northline server of Loquein (`frontend/scripts/shots-landing.sh`, Loquein #510): Appliance and Central 0.5.1, contract 0.31.0 (were 0.4.3 / 0.24.0), capture day 12 Dec 2026 with the clock at 11:20 (were 25 Nov, 23:12). Versions and dates only; no real database or model behind them (the live capture, SHOTS-CAP, is a later row). Contact sheet: `~/Desktop/docs/work/LP/shots/c-1212/`.

## LP-DEP — 2026-12-04
- Dev dependencies (supersede Dependabot #6-#10): vitest 5.1.2, @types/node 26.6.11, @biomejs/biome 2.6.9, @axe-core/playwright 4.14.1, html-validate 11.22.1 (devDependencies only; the lockfile also moves vitest's own sub-dependencies).
- Hero slogans: Turkish "Kesintisiz hız, tam güvenlik, doğru veri." (two lines, "doğru veri." emphasised; fix in the follow-up PR), German "Der gute Lock-in." (lock-in emphasised like the English line); the page titles follow. English and the footer taglines are unchanged.
- Legal notice in three languages: `/tr/kunye/` (Künye) and `/legal-notice/` (Legal notice) join `/de/impressum/` as one hreflang triple, built from the same template; the footer links each language's own page. Name and e-mail only, no postal address. The new pages are dated 4 December 2026 (EN without a colon, like the other EN legal pages) (optional `pages.<id>.updated` key); the German Impressum keeps 3 December 2026.
- Tests: legal, headers and the footer link specs cover the two new pages.

## LP-go — 2026-12-03 (reduced, early go-live)
- Live: production deploy run 47125838458 on main 9f6654d; apex 200 without cookies or noindex, www 301/308 to the apex.
- Legal: real texts in EN/TR/DE (privacy notice, privacy policy, cookie policy) and the German Impressum (name and e-mail only), each dated 3 December 2026; the draft marker and the "Draft" shells are gone.
- Contact: no demo form; the header, hero and price calls to action are `mailto:hello@loquein.com` in all languages. `POST /api/demo` still answers 503.
- Indexing by build target: the production build has no noindex (meta, `_headers`, Worker) and a `robots.txt` that allows crawling and names the sitemap; preview keeps noindex and `Disallow: /`. check-dist enforces both.
- www.loquein.com is a second custom domain of the production Worker and answers 301 to `https://loquein.com` (same path and query). `run_worker_first` is `true` for it.
- Tests: legal, contact, indexing and www specs; worker, build and check-dist unit tests for both targets; deploy specs include indexing (and www on production).

## LP-1e — 2026-11-26
- Paths: English is the first language. English at the root (`/`, `/privacy-notice/`, `/privacy/`, `/cookies/`), Turkish under
  `/tr/`, German stays under `/de/`; language switch order EN, TR, DE; hreflang x-default is `/`. No redirect by language.
- Contact: the contact section shows and links `hello@loquein.com`; security.txt Contact is `mailto:security@loquein.com`.
- Wording: contact heading "Bize ulaşın" / "Contact us" / "Kontakt", button "E-posta gönderin" / "Send an email" / "E-Mail
  senden"; the contact copy no longer mentions a form.
- Header sign-in link in all languages ("Giriş yap" / "Sign in" / "Anmelden"), target from the build setting `APP_URL`
  (production app by default; the preview deploy builds with the local app). check-dist allows exactly those two targets.

## LP-1d — 2026-11-26
- Deploy: "Wait until preview serves this build" counts a curl error (exit 6, name not yet resolvable on a first deploy) as one
  failed try; each try has a 10 s limit and logs the HTTP code and curl exit.
- Headers: "/" carried two Content-Security-Policy headers on the deployed Worker (its own and the one from "/*"; evidence in
  deploy run 45729927458). The page CSP moved from "/*" to "/:seg" and "/:seg/*", which do not match "/", so "/" has one rule.
- Header and privacy specs name the evidence on failure: every value and header name when a header count is wrong, and the
  DOM elements that name a third-party host.

## LP-1c — 2026-11-26
- Home pages TR/EN/DE: the approved landing design v13 (hero, both scroll stories, product cards, app tabs, security
  console and layers, install story, audiences, pricing, FAQ, contact), light theme, rendered per language at build time.
- Real app screenshots replace the nine drawn app screens (UI-close set, fictional Northline data), AVIF + WebP at 1x/2x.
- Intro on the home pages for visitors from outside the site only (skip button + Escape, inert page, reduced motion off).
- Copy matches the product (OI-279): 10 objects in the install scene, 7/30/90-day usage; health notes match the screen.
- Contact section shows a mail link until the form (LP-1b); the design's fonts self-hosted; legal shells and 404 restyled.
- New specs: intro, images, CSP through the interactions; content unit tests; header cases for JS and images.

## 0.1.0 — 2026-11-22 (LP-1a)
- Site skeleton: build script, placeholder TR/EN/DE pages, legal page shells, self-hosted fonts, security.txt.
- Worker serving static assets; `/api/demo` answers `503 not_ready`; security headers on every response.
- Test harness: check-dist, link check, HTML validation, vitest unit tests, Playwright (headers, privacy inventory,
  CSP, axe, i18n, no-JS, assets) in chromium, firefox and webkit.
- CI on GitHub-hosted runners; deploy workflow for preview (Access) and approved production.
