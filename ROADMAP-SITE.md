# Dokoon public site — execution roadmap (epics KAN-112..KAN-124)

Written 2026-11-30 so that every remaining site epic can be **executed** (by Claude Sonnet) without new
product or architecture decisions. All decisions are final: D-149..D-161 in `.cloud/decisions.md`.
**Where this file and a Jira task disagree, this file wins.** Report to the owner in Persian; code,
comments, commits and PRs in English.

---

## 1. How one epic chat runs (D-149)

Start prompt for every epic chat (owner pastes it; replace the key):

> اپیک `KAN-1xx` سایت را طبق `ROADMAP-SITE.md` اجرا کن.

Then, per task, in the order of §5:

1. `git fetch origin` → `git worktree add ../dokoon-<KEY> -b <type>/<KEY>-<slug> origin/main`
   (never `checkout` in `E:\dokoon-app\dokoon`; other chats share it). `npm ci` in the worktree.
2. Read the Jira task (`getJiraIssue`), this file's notes for it (§5), and only the files the task names.
   Use `graphify query` before grepping.
3. TDD: write the listed tests, run them, see them **red**; implement; run them **green**.
4. Local gate (all must pass, run them, never claim without running):
   `npm run lint && npm run lint:design && npm run typecheck && npm test && npm run build:site`
   plus `npm run e2e:site` when the task touches UI (Playwright on 127.0.0.1, unsandboxed — see memory).
   If the task touches shared code (`src/components`, `src/lib`, `src/api`, `src/auth`, `src/nav`,
   `src/providers`, `src/panel`), also `npm run build && npm run build:panel && npm run build:courier`.
5. Atomic Conventional Commits with the key (`feat(site): … (KAN-xxx)`), push, `gh pr create`
   with `.github/pull_request_template.md`. PR body: what ran and its result, what did not run and why.
6. Wait for CI (Docker + k6 jobs take ~14 min; use `gh pr checks <n> --watch` in the background, not polling loops).
   Green → `gh pr merge <n> --merge --delete-branch`. Red → fix (max two attempts), else stop and report.
7. Jira: transition the task to **Done** (`transitionJiraIssue`, transitionName `Done`). Remove the worktree.
8. `graphify update .` is run by the hooks; do not hand-edit `graphify-out/`.
9. Next task. After the last task: epic → Done, short Persian report (table: task / PR / result / not run).

Stop only for: usage limit, CI red after two fix attempts, or something §4 cannot resolve.

## 2. Fixed technical decisions (summary)

| Topic | Decision |
|---|---|
| Entry | `site.html` + `src/site/`, `vite.site.config.ts` → `dist-site/`, Docker `APP=site` (done in KAN-111). |
| Theme | Light only; ignore `dk-theme`. Tokens only (`--bg --sf --ink …`), no hard-coded colors/spacings. |
| Breakpoints | `<768` phone, `768–1199` tablet, `≥1200` desktop; container max 1200, gutter 16 (phone) / 24 / 32. |
| Router | Own thin History-API router in `src/site/router/` (D-152). No react-router. URL table in §3. |
| State | `zustand` (already a dependency). One shared cart, same storage key/behaviour as the customer app. |
| API | `openapi-fetch` + generated types from `contract/` and `restaurant/` YAML; MSW in `mock` mode. Never invent endpoints: missing → `docs/contract-notes.md` + MSW handler + hide/degrade UI. |
| Session | `cookieSession` only (D-150): `credentials:'include'`, `X-CSRF-Token` from cookie `dk_csrf` on POST/PUT/PATCH/DELETE. No token in any web storage. Built in KAN-135. |
| Validation | `zod` schemas in `src/site/validation/` (one per form), mirrored in the OpenAPI (`pattern`, `maxLength`, …) and checked by a contract test (KAN-173). |
| HTML | Never `dangerouslySetInnerHTML`/`innerHTML`. Server text renders as paragraphs (`split('\n\n')`). Links pass `safeUrl()` (http/https only). |
| Dates | `src/lib/jalali.ts`, panel `JalaliDatePicker`. No date library. |
| Numbers | `Intl.NumberFormat('fa-IR')`, money = integer toman + «تومان»; normalize Persian/Arabic digits on input (existing util in `src/lib`). |
| Motion | Staggered entrance top→bottom, total < 1 s, disabled under `prefers-reduced-motion`. |
| Demo data | Only via `isDemo()` + `src/site/config/demoData.ts` (dynamic import). `scripts/check-no-demo.mjs` guards prod. |
| Public config | `src/site/config/site.ts` reads `VITE_SITE_*` (all public, never secrets). Empty value → item not rendered. |
| Maps / payment | Reuse `src/providers/map` and `src/providers/payment` (D-156). Fakes in mock/test. |
| Push | None on the site (D-157). Panel uses WebSocket + sound after «شروع شیفت». |
| Excel | Data from the server, file built in the browser with the existing `src/lib/xlsx.ts` (D-158, same as the restaurant app). No new library, no new export endpoint. |
| Perf | Initial JS ≤ 170 KB gzip, Lighthouse ≥ 90 (D-159). Routes lazy-loaded. |
| Panel look | Website shell: dark sticky header, white logo without box (`assets/logo/`), full width, normal scroll, header menu fully visible on phone. **No green** (on = `#E4501E` token, off = grey). Phone and Sheba masked by server. Commission read-only. |
| Couriers | Only the cooperation form (`/apply?kind=courier`). |

## 3. URL map (KAN-134 implements; later tasks only add screens)

| URL | Screen | Auth |
|---|---|---|
| `/` | Home | – |
| `/restaurants?cat=&sort=&open=&q=` | Restaurant list + filters (state in URL) | – |
| `/search?q=` | Search results | – |
| `/r/:id` | Restaurant + menu; `/r/:id/info` restaurant info | – |
| `/r/:id?food=:foodId` | Food detail overlay (overlay state in URL query, so back closes it) | – |
| `/offers`, `/campaign/:id` | Offers, campaign | – |
| `/cart` | Cart | – |
| `/checkout` | Checkout | customer |
| `/pay/return` | Payment return → server status → `/orders/:id/paid` or `/orders/:id/payfail` | customer |
| `/orders`, `/orders/:id` (track), `/orders/:id/rate` | Orders, tracking, rating | customer |
| `/addresses`, `/addresses/new` | Addresses, add with map | customer |
| `/promos`, `/notifications` | Discounts, notifications | customer |
| `/account`, `/account/edit`, `/account/settings`, `/account/favorites`, `/account/invite` | Account | customer |
| `/login?after=`, `/login/otp`, `/setup` (role) | Auth | – |
| `/apply?kind=restaurant\|courier` | Cooperation form | – |
| `/support`, `/about`, `/terms`, `/privacy`, `/socials`, `/install`, `/faq` | Public pages | – |
| `/panel` (orders), `/panel/shift`, `/panel/orders/:id`, `/panel/menu`, `/panel/menu/:foodId`, `/panel/hours`, `/panel/settings`, `/panel/account`, `/panel/reports`, `/panel/settlements`, `/panel/settlements/:id` | Owner panel | owner |
| anything else | ErrorPage 404 | – |

Back rule: in-app history → exact previous URL; direct entry → logical parent
(`/orders/:id` → `/orders` → `/`; `/r/:id` → `/restaurants`; `/panel/*` → `/panel`).
`after` must be a same-origin relative path (validate; else ignore). Overlays: one at a time; browser back closes the overlay first.

## 4. Fallback rules for anything still unclear (apply, then log a new D-xxx in the PR)

Check `origin/main:.cloud/decisions.md` for the next free D number first (parallel chats).

1. **Behaviour** → do exactly what the customer app (`src/`) or restaurant app (`src/panel`) does for the same screen; the site only changes layout.
2. **Look** → `prototype-site/` (`Site.dc.html`, `PanelApp.dc.html`) using existing tokens; if the prototype needs a color with no token, use the nearest existing token, never a new hex.
3. **Missing API field/endpoint** → contract note + MSW mock + hide the UI part in production. Never invent final business logic.
4. **Out of scope** (wallet, favourite foods, restaurant reviews, live courier map, scheduling, ETA selection, minimum order) → not rendered; mention in the report.
5. **Shared component needs a change** → add an optional prop with the old default; never change the customer app's look (snapshot/visual check `npm run build` + existing e2e green).
6. **Owner-only items** (D-161 list) → build behind config/interface, add a row to `docs/release-checklist-site.md`, continue.
7. **Copy text** → natural Persian, short; reuse wording from the customer/restaurant app strings.

## 5. Epics in execution order (one chat each, strictly sequential)

Sequential order avoids conflicts and keeps each chat small. Each epic starts only after the previous one is fully merged.

### KAN-112 — design system (129 → 130 → 131 → 132 → 133)
- 129: site tokens are a *delta* file `src/site/styles/tokens.css` importing the shared tokens; force light by not loading the dark block; test with `dk-theme=dark` in localStorage.
- 130: `useStagger()` hook + CSS; `IntroSplash` reuses `src/components/library/EntrySplash` (D-148) — do not build a second splash. `CursorGlow` only on `(hover:hover) and (pointer:fine)`; off for reduced motion.
- 131/132: put site components in `src/site/components/`. `ContactRow`, `FaqItem` already exist in `src/components/library` → reuse (task 133 decides props). CookieBanner per D-160. InstallGuide: APK SHA-256 from `VITE_SITE_APK_SHA256`; PWA link from `VITE_SITE_PWA_URL`.
- 133: write `docs/site-components.md` table; changes to shared components only as optional props.

### KAN-113 — core (134 → 135 → 136 → 137)
- 134: router per §3 and D-152; unit-test the back rule table and `after` validation (reject `//evil`, `https://…`, `javascript:`).
- 135: **also builds `SessionAdapter` + `cookieSession` (D-150)** and the contract note «Web session via cookie + CSRF» in `docs/contract-notes.md`. MSW sets/reads the cookies in mock mode. Test: after login no session key exists in localStorage/sessionStorage.
- 136: reuse `src/components/library/ErrorPage` and `src/errors`; 401 → `/login?after=<current>`.
- 137: `useOverlay()`; sheet `<768`, modal `≥768`; overlay state in URL query.

### KAN-114 — header, footer, home, public pages (138 → 139 → 140 → 141 → 142)
- 139: links/socials from `/support/info` + `VITE_SITE_*` (D-154); eNamad only if `VITE_SITE_ENAMAD_CODE` or `isDemo()`.
- 140: suggested restaurants from `/home`; stats hidden in prod if the `Home` schema has no stats (contract note).
- 141: about/terms/privacy from `/content/{key}` as plain paragraphs; FAQ and contacts from `/support/info`. No HTML, no DOMPurify.
- 142: `POST /partner-requests` (exists). zod: name 2–60, phone `^09\d{9}$` after digit normalization, `cityId` from `/cities`. Honeypot field + server 429 handling ("too many requests" generic message).

### KAN-115 — login and role (143 → 144 → 145)
- 143: uses `cookieSession` from 135. Demo account box only under `isDemo()`.
- 144: role decision table is a pure function with unit tests; server is the source of truth (`/me` for customer, `/r/me` for owner). Missing field → contract note + mock.
- 145: logout clears cart and server session (`/auth/logout`), then `/`.

### KAN-116 — customer 1 (146 → 147 → 148 → 149 → 150)
- 148: **no minimum order** (D-151); no restaurant reviews (D-155); discount display per D-131.
- 149: other-restaurant confirmation dialog = same as the customer app.

### KAN-117 — customer 2 (151 → 152 → 153 → 154)
- 151: **remove** the minimum-order criterion and its test (D-151); only unavailable food blocks checkout.
- 152: MapProvider (D-156); user picks Neshan/Balad on open, fallback to the other; store coordinates only.
- 153: `Idempotency-Key` header is required by the contract on `POST /orders` (uuid per checkout attempt); totals only from `/checkout/quote`; cash only if `allowCash`.
- 154: gateway URL from server, host must be in `VITE_PAYMENT_HOSTS`; `/pay/return` trusts only the server status.

### KAN-118 — customer 3 (155 → 156 → 157 → 158)
- 155: live updates via `/orders/{id}/events` the same way the customer app does; no courier map.
- 158: favourites = restaurants only (D-155); settings without theme switch; invite via `/me/invite`; rate-app link from `VITE_SITE_BAZAAR_URL`/`VITE_SITE_MYKET_URL`.

### KAN-119 — owner panel 1 (159 → 160 → 161 → 162)
- Code lives in `src/site/panel/`; reuse `src/panel` hooks/stores/api through explicit public modules (ESLint boundary from KAN-126). Do not copy screens.
- 161: multi-device 409 handling per D-96. 162: print per D-97 (80 mm + A4 `@media print`).

### KAN-120 — owner panel 2 (163 → 164 → 165 → 166)
- 164: discount/festival per D-131 / `TASKS-DISCOUNT.md`; photo approval states with default art.
- 165: **no minimum-order setting** (D-151); hours allow multiple ranges and crossing midnight; holidays per D-101.
- 166: Sheba masked; change = fresh OTP + admin review (same flow as `src/panel`).

### KAN-121 — reports and Excel (167 → 168 → 169 → 170)
- 168: cash settlement = server numbers only (D-94/D-157); sample numbers only under `isDemo()` labelled «نمونه».
- 169 (replaces the task's "new export endpoint" idea, D-158): `src/site/panel/reports/reportXlsx.ts` builds 4 sheets (خلاصه، تفکیک، پرفروش‌ها، سفارش‌ها) from `GET /r/reports?period=today|week|month` with `src/lib/xlsx.ts`, next to the existing `src/panel/reports/export.ts` pattern. Data the contract lacks (orders of a period, custom from/to) → contract note + MSW; that sheet stays header-only until the server has it. Tests: parse the built file (unzip the XML in the test) → 4 sheets, money cells numeric; contract test that every report field used exists in the OpenAPI.
- 170: button with period picker → build Blob → `src/lib/saveFile.ts`; filename `dokoon-report-<period>-<jalali date>.xlsx`; error → toast + retry.

### KAN-122 — security (171 → 173 → 174 → 172)
- 171: CSP: `default-src 'self'`; `script-src 'self'`; `style-src 'self'`; `font-src 'self'`; `img-src 'self' data: <api/cdn host>`; `connect-src 'self' <api host> wss://<api host> <map hosts>`; `frame-ancestors 'none'`; `form-action 'self' <payment hosts>`; `base-uri 'self'`. Hosts come from env at container start (envsubst), not hard-coded.
- 174: now only hardening + tests on top of 135 (cookie flags asserted in the contract note, CSRF header on every mutating call, no web-storage tokens E2E).
- 172: last, after all pages exist.

### KAN-123 — performance and load (175 → 176)
- 175: budget 170 KB gzip (D-159) enforced by a script in CI.
- 176: no staging → scripts + `k6 inspect` in CI; report «اجرا نشد» (D-159).

### KAN-124 — final E2E and release (177 → 178 → 179)
- 179: `docs/release-checklist-site.md` with the D-161 gate table (status per item). SEO: meta, `robots.txt` (disallow `/panel`), `sitemap.xml` of public pages only.

## 6. Owner-only items (do not block coding; tracked in the release checklist)

Font licence · payment gateway D-49 · map keys D-51 · final legal text on the server · real contacts,
socials and eNamad · backend cookie session D-150 · staging for K6 · DNS/TLS for D-153 domains.
