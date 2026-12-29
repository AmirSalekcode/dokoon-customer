# Dokoon customer app — development

React 19 + TypeScript + Vite 8, PWA (vite-plugin-pwa / Workbox) and Capacitor 8 (Android).

## Commands

| Command | What it does |
|---|---|
| `npm run dev:mock` | App on http://localhost:5173 with the MSW mock API (no backend needed) |
| `npm run dev` | App against `VITE_API_BASE_URL` (real backend) |
| `npm test` | Vitest unit tests (API client vs. mock server, cart, nav, providers, view models) |
| `npm run e2e` | Playwright e2e at 390×844 (RTL, theme, back, overlays, cart, offline, errors) |
| `npm run lint` / `npm run typecheck` / `npm run format` | ESLint / tsc / Prettier |
| `npm run storybook` | Storybook on :6006 — 5 base + 39 library components, light/dark toolbar |
| `npm run api:gen` | Regenerate `src/api/schema.d.ts` from `contract/dokoon-openapi.yaml` |
| `npm run mock:prism` | Contract-only mock (Prism) on :4010, alternative to MSW |
| `npm run lighthouse` | Lighthouse mobile on the URL entry points of a running `preview:perf` (budget: Performance & Accessibility ≥ 90); reports in `perf/results/` |
| `npm run android:debug` | Mock build → `cap sync` → `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run android:panel:debug` | Restaurant app (KAN-71): panel mock build → `android-panel/` `cap sync` → `android-panel/android/app/build/outputs/apk/debug/app-debug.apk` (`ir.loghmechiapp.restaurant`, «دکون رستوران») |
| `npm run android:courier:debug` | Courier app (KAN-103): courier mock build → `android-courier/` `cap sync` → `android-courier/android/app/build/outputs/apk/debug/app-debug.apk` (`ir.loghmechiapp.courier`, «دکون پیک») |

Restaurant Android app (`android-panel/`, its own `capacitor.config.ts`, `webDir: ../dist-panel`): phones are
locked to portrait and tablets rotate (MainActivity); the WebView plays sound without a tap, so the app skips the
«شروع شیفت» screen (`src/panel/native/app.ts`); deep links `ir.loghmechiapp.restaurant://order/<id>` (also
`orders|menu|reports|account|notifs|sound|help`). Icons/splash: `npm run brand:apply`.
Never `npm install` inside `android-panel/` — its `package.json` only marks the Capacitor root.

Courier Android app (`android-courier/`, its own `capacitor.config.ts`, `webDir: ../dist-courier`): phones are
locked to portrait and tablets rotate (MainActivity); the WebView plays sound without a tap (new-offer alert);
the session token lives in the Keystore through the shared plugin (`src/courier/api/session.ts`); Android back
follows the courier nav stack (`initSystemBack`). Deep links `ir.loghmechiapp.courier://orders|earn|account` and
`hist|settle|info|docs|support|cookies` (`src/courier/native/app.ts`; ignored before the tabs, during an open
offer alert or an active delivery). Icons/splash: `npm run brand:apply`. Never
`npm install` inside `android-courier/`.

Courier native features (KAN-104, `src/courier/native/device.ts` + `DokoonNativePlugin`/`LocationService`):
location, notification and battery-exemption permissions (a blocked one opens the app settings); a foreground
location service with an ongoing notification that runs exactly while `online || hasActive` and stops when the
app is swiped away (no `ACCESS_BACKGROUND_LOCATION`); keep-awake on the same condition; native vibration for the
offer alert; a local «پیشنهاد سفارش جدید» notification while the app is in the background, removed when the
offer is gone or the app returns. The service and these permissions are declared only in the courier manifest.
Real push is still an open decision.

Native code shared by the Android apps (KAN-72): `native-android/dokoon-plugins` (our own Capacitor plugin
`DokoonNative`, JS side `src/lib/native.ts`), included from each app's `settings.gradle` and registered in
each `MainActivity`. It stores the session encrypted with an Android Keystore key (`src/lib/secureStore.ts`;
the web keeps localStorage), keeps the screen on during the shift, vibrates, and posts the local «سفارش جدید»
notification while the restaurant app is in the background (`src/panel/native/orderNotify.ts`).

Android build needs `JAVA_HOME` (JDK 21) and `ANDROID_HOME` (Android SDK, platform 35).

Store release: push a tag `vX.Y.Z` on main. `cd.yml` refuses to build without the four `ANDROID_KEY*`
secrets and `vars.VITE_API_BASE_URL`, sets `versionCode = X*10000 + Y*100 + Z`, signs, runs
`apksigner verify` and attaches `app-release.apk` to the GitHub release. Everything else needed
before a public release is tracked in `docs/release-checklist.md`.

Restaurant app (KAN-73): every merge to main also puts `dokoon-restaurant-test.apk` (debug, demo data) in the
same `test-build` prerelease. Store build: push a tag `panel-vX.Y.Z` on main; `cd.yml` job
`android-panel-release` needs its **own** keystore secrets `PANEL_ANDROID_KEYSTORE_BASE64`,
`PANEL_ANDROID_KEYSTORE_PASSWORD`, `PANEL_ANDROID_KEY_ALIAS`, `PANEL_ANDROID_KEY_PASSWORD` plus
`vars.VITE_API_BASE_URL`, refuses without them, versions from the tag, verifies signature + package and attaches
`dokoon-restaurant-X.Y.Z.apk`. Docker images are not rebuilt for `panel-v*` tags.

Courier app (KAN-105): CI job `android-courier` builds its debug APK (demo data) on every PR and checks the
package id and name; every merge to main adds `dokoon-courier-test.apk` to the `test-build` prerelease. Store
build (Bazaar/Myket): push a tag `courier-vX.Y.Z` on main; `cd.yml` job `android-courier-release` needs its
**own** keystore secrets `COURIER_ANDROID_KEYSTORE_BASE64`, `COURIER_ANDROID_KEYSTORE_PASSWORD`,
`COURIER_ANDROID_KEY_ALIAS`, `COURIER_ANDROID_KEY_PASSWORD` plus `vars.VITE_API_BASE_URL`, refuses without
them, versions from the tag, verifies signature + package and attaches `dokoon-courier-X.Y.Z.apk`. Docker
images are not rebuilt for `courier-v*` tags.

## Layout

```
src/
  api/          generated schema types, openapi-fetch client, HTTP layer (timeout, retry, 401 refresh, error kinds), useApi
  mocks/        MSW handlers + sample data (browser worker in mock mode, node server in tests)
  nav/          stack navigation, overlays, system back (Android/Capacitor + browser popstate), connectivity
  cart/         single shared cart (one restaurant) + confirm-replace flow
  errors/       ErrorPage content per kind + retry registry
  providers/    MapProvider (Neshan/Balad + fallback), PaymentProvider, PushProvider — interfaces + fakes
  theme/        light/dark, persisted in localStorage `dk-theme`
  components/   base/ (Button, TextField, Sheet, Dialog, Toast), library/ (39 from the component library), primitives/
  features/     API → component view models (all Persian formatting lives here)
  screens/      phase-1 demo screens only (home/restaurant/cart/account/settings lab); real screens come next
  app/          App shell: ScreenHost (keeps stack mounted for exact back), OverlayHost, BottomNav
  panel/        restaurant panel (second entry, see below)
  courier/      courier app (third entry, see below)
  site/         public website (fourth entry, see below)
```

## Restaurant panel (second entry, D-91)

The restaurant app/panel (`panel.loghmechiapp.ir`) lives in the same repo: `panel.html` → `src/panel/main.tsx`,
built by `vite.panel.config.ts` into `dist-panel/` with its own PWA manifest («دکون رستوران»), icons and
`robots.txt` from `public-panel/`. It reuses the shared code (`src/components`, `src/lib`, `src/theme`,
`src/errors`, `src/nav`, `src/ui`, `design-tokens/`, `assets/fonts`).

| Command | What it does |
|---|---|
| `npm run dev:panel:mock` | Panel on http://localhost:5175 with mock data |
| `npm run dev:panel` | Panel against `VITE_API_BASE_URL` |
| `npm run build:panel` / `build:panel:mock` | Typecheck + build into `dist-panel/` |
| `npm run e2e:panel` | Playwright for the panel (`e2e-panel/`, against a mock build on :5176) |
| `npm run secrets:scan:dist-panel` | Secret scan of the panel bundle |
| `docker build --build-arg APP=panel .` | Panel image (nginx `docker/nginx.panel.conf`); `docker compose up` serves it on :8081 |

- **Boundary:** ESLint rule `dokoon/app-boundaries` (`scripts/eslint-app-boundaries.mjs`): the panel may not
  import customer-only code (`app`, `screens`, `features`, `cart`, `auth`, `consent`, `mocks`, the customer
  API client/types), the customer app may not import `src/panel`, and shared code imports neither (only
  `import type` of customer contract types). Tests/stories are exempt.
- **Tokens:** restaurant delta tokens in `design-tokens/dokoon-restaurant-tokens.css`, scoped to
  `<html data-app="restaurant">`; they also repaint `--success`/`--okbg` to orange/soft so shared components
  never show green. `npm run lint:design` has a `no-green` rule for `src/panel`.
- **Not indexed:** `<meta name="robots" content="noindex, nofollow">`, `robots.txt` and an
  `X-Robots-Tag` header on every nginx response; CSP also allows `wss:` for the live orders socket.
- **API (KAN-56):** `src/panel/api/` — types generated from `restaurant/dokoon-restaurant-openapi.yaml`
  (`npm run api:gen:panel`), its own session (`dk-r-session`), rotating refresh, `Idempotency-Key` on order
  actions (kept for retries until a definite answer), and the shared HTTP layer for ErrorPage kinds.
  Inline errors via `businessError()` / `isAlreadyAnswered()` (409 from another device, D-96).
- **Mocks:** `src/panel/mocks/` — MSW handlers for every contract operation (checked against the contract
  schemas in `handlers.test.ts`), prototype sample data, a mock realtime stream (socket factory) and
  in-page mode for Android (D-71). Dev tools in mock builds:

  | localStorage / global | Effect |
  |---|---|
  | `dk-mock-status` = `503` | every GET fails with that status (error pages) |
  | `dk-mock-config` = `{"maintenance":true}` / `{"minVersion":"99.0.0"}` | maintenance / forced-update page |
  | `dk-mock-neworder-ms` = `30000` (`0` = off, default 90 s) | demo new order on the live stream |
  | `__dkPanelMocks.stream.dropAll()` | every device loses the live connection |
  | OTP `1234`; phones `09130000001/2/3` | pending / needs_docs / rejected registration |
  | `dk-mock-debt` = `2500000` / `3000000` | debt balance → warning / cap (cash off, `DEBT_CAP`) |
  | `dk-mock-provider` = `none` | restaurant without a delivery method (`deliveryProvider: null`) → «روش ارسال را انتخاب کنید» (KAN-261) |
  | `dk-mock-support` = `{"phone":null,"workingHours":null}` | support settings without phone/hours (D-220) |
- **Delivery / finance / support mocks (KAN-260):** every order carries `fulfillmentType`, `deliveryProvider`,
  `allowedActions` and `recipient` (full phone only for an active own-courier order, D-211); ship/deliver/
  handover follow the method (409 `INVALID_TRANSITION`). Finance numbers are rows of
  `contract/finance-examples.json` (orders `f1`…`f8`, settlements = sums of rows; the mock never applies a
  rate). Tickets for all three apps come from the shared `src/sharedMocks/support.ts` (owner-only access →
  404, 422/429 rules, Idempotency-Key replay). The customer/site mock: `dk-mock-delivery` (JSON per
  restaurant id, e.g. `{"naghsh":{"deliveryProvider":"RESTAURANT","fee":30000}}`) changes a restaurant's
  delivery settings so a seen quote goes stale (409 `FULFILLMENT_CHANGED`); `naghsh` = legacy → LOGHMECHI,
  `burger` = own courier (3 km), `cafe` = not chosen (pickup only); refund code `REFUND-7Q2K` (D-218). The
  courier mock keeps own-courier/pickup orders in its "server" pool and filters them out (D-208);
  `dkc-mock-support` = the courier's support override.
- **Shell (KAN-58):** `src/panel/shell/` — `RHeader` (dark business header, open/closed switch), `RBottomNav`
  (bottom bar < 720, 104px side rail ≥ 720 via CSS), stack navigation from the shared `createStackNav`
  (`src/panel/nav/nav.ts`: tabs orders/menu/reports/account, exact back, Android back + «press again to exit»),
  full-page errors with panel actions, startup `/app/config` check. Mock builds: Account → error page previews.
- **Login (KAN-59):** `src/panel/auth/` (flow + validation) and `src/panel/screens/auth/`. Without a session the
  panel opens at `login`; after the code: `active` → `shift`, `pending`/`needs_docs`/`rejected` → `reg-status`,
  no restaurant (`new`) → `reg`. Mock: code `1234`; phones `09130000000` (new), `…01` pending, `…02` needs
  documents, `…03` rejected, any other valid phone = approved restaurant. E2E helper `e2e-panel/helpers.ts`
  (`seedSession`, `openPanel`) signs in and passes the shift screen.
- **Registration + uploads (KAN-60):** `src/panel/screens/reg/` (wizard, `DocsUploader`, needs-docs screen) and the
  shared upload tool `src/panel/upload/upload.ts` (type/size rule → `src/lib/image.ts` shrink → `POST /uploads`).
  Sheba checksum in `src/panel/auth/validation.ts`. Use the same tool for dish photos and the logo (KAN-67/70).
- **Shift + sound (KAN-61):** `src/panel/sound/` — `engine.ts` (Web Audio, unlock on the shift tap, repeat until
  answered, mute, 5 levels, vibration), `wakeLock.ts`, `settings.ts` (`dk-r-sound`). The alert file is generated:
  `node scripts/gen-alert-sound.mjs` → `public-panel/sounds/new-order.wav` (a test checks the committed file matches).
- **Live connection (KAN-62):** `src/panel/realtime/client.ts` (ticket → WebSocket, backoff, frames) and `live.ts`
  (offline page after 2.5 s, 15 s list refresh, resync, `onLiveEvent`); active orders in `src/panel/state/orders.ts`.
  Mock builds: `__dkPanelMocks.stream.outage(true|false)`, `.dropAll()`, `.emit({event, data})`, `__dkPanelMocks.addOrder()`.
  Unit tests get an in-page stream from `src/panel/test/session.ts`.
- **E2E locally:** `npm run e2e:panel` builds the mock panel and serves it on `127.0.0.1:5176`.

## Courier app (third entry, D-125)

The courier app (`courier.loghmechiapp.ir`, D-124) is the third entry: `courier.html` → `src/courier/main.tsx`, built
by `vite.courier.config.ts` into `dist-courier/` with its own PWA manifest («دکون پیک»), icons and `robots.txt`
from `public-courier/` (icons: `npm run brand:apply`). Plan and progress: `TASKS-COURIER.md`
(Epics KAN-76..84); specs in `courier/`, visual reference `prototype-courier/`.

| Command | What it does |
|---|---|
| `npm run dev:courier:mock` | Courier app on http://localhost:5177 with mock data |
| `npm run dev:courier` | Courier app against `VITE_API_BASE_URL` |
| `npm run build:courier` / `build:courier:mock` | Typecheck + build into `dist-courier/` |
| `npm run e2e:courier` | Playwright for the courier app (`e2e-courier/`, against a mock build on :5178) |
| `npm run secrets:scan:dist-courier` | Secret scan of the courier bundle |
| `docker build --build-arg APP=courier .` | Courier image (nginx `docker/nginx.courier.conf`); `docker compose up` serves it on :8082 |

- **Boundary:** `dokoon/app-boundaries` has three app zones: `src/courier` imports neither the customer app nor
  `src/panel`, neither of them imports `src/courier`, and shared code imports no app.
- **Tokens:** `design-tokens/dokoon-courier-tokens.css` under `[data-app="courier"]`, loaded only by
  `src/courier/styles/courier.css`: orange gradient header (`--hd-bg`, white logo in both themes), alert gradient
  (`--alert-bg`), touch targets `--tap-main` 56 / `--tap-alert` 64, status colors `--status-ok|wait|bad|on|off`.
  No green: `--success`/`--okbg` are repainted orange, and `npm run lint:design` applies `no-green` to `src/courier`.
- **API (KAN-86):** `src/courier/api/` — typed client from `courier/dokoon-courier-openapi.yaml`
  (`npm run api:gen:courier`) on the shared HTTP layer (timeout, GET retry, ErrorPage kinds; `401` → session
  cleared → login, no refresh until the contract has one). Session: **HttpOnly cookie on the web**
  (`credentials: 'include'`, no token in JS or localStorage), **Keystore token in the Android app**
  (`dkc-session`, `hydrateCourierSession()` before the first render); every request sends
  `X-Loghmechi-Client: courier-web|courier-android`. `Idempotency-Key` on offer/order actions
  (shared `src/api/idempotency.ts`). Inline 409s: `isOfferGone` (another courier won / expired),
  `hasActiveOrder` (cannot go offline). Contract gaps: `docs/contract-notes.md` 30–37.
- **Mocks:** `src/courier/mocks/` — MSW handlers for every operation (checked against the contract in
  `handlers.test.ts`), an in-memory server (`db.ts`: offers, atomic accept, stages, cash delivery) and a mock
  WebSocket (`stream.ts`: `offer.created`, `offer.gone`, `order.updated`, `order.cancelled`). Demo phones:
  `09120000001` new, `…002` pending, `…003` suspended, any other approved; OTP `1234`. Dev tools in mock
  builds: `__dkCourierMocks.stream.takeByOther('of1')`, `.pushOffer()`, `.outage(true)`; localStorage
  `dkc-mock-offer-ms` (new offer interval, default 45 s, 0 = off) and `dkc-mock-status` (force a GET status).
- **Components (KAN-88):** `src/courier/components/` — the 14 courier-only components (CHeader, OnlineSwitch,
  OfferCard, OfferAlert, RouteMap, StageBar, PlaceCard, ItemCheckRow, CashPanel, TripSummary, HistoryRow,
  EarnBalance, DocStatusRow, PermissionCard). Props only (the screen formats Persian digits and money), courier
  delta tokens only, every animation off under `prefers-reduced-motion` (checked in `components.test.tsx`).
  Stories: `Courier/*` (`parameters: { app: 'courier' }`). Shared ones (TopBar, RBottomNav, ReasonSheet …) come
  from `src/components`.
- **Shell (KAN-89):** `src/courier/shell/CourierShell.tsx` on the shared `createStackNav` (`src/courier/nav`):
  tabs orders / earn / account (bottom bar < 720, side rail ≥ 720), exact back incl. Android/browser back and
  «press again to exit», lower screens stay mounted (hidden + inert). One overlay at a time: `dlg`
  (ConfirmDialog spec) and `sheet` (ReasonSheet with fixed reasons) are built in; `alr` is plugged in with
  `registerOverlay('alr', View)` (KAN-94). Global offline page (`initConnectivity`), courier error texts
  (`src/courier/errors`), theme switch on the account tab (`dk-theme`). New screens: add the id to
  `COURIER_SCREENS` and the component to `screens/registry.tsx`.


## Public site (fourth entry, KAN-126)

The public website (customers + restaurant owners, Epics KAN-111..124, rules in `START_PROMPT_SITE.md`) is the
fourth entry: `site.html` → `src/site/main.tsx`, built by `vite.site.config.ts` into `dist-site/` with its own PWA
manifest («دکون»), `robots.txt` (indexable) and a copy of the customer icons in `public-site/icons/` (after
regenerating `public/icons`, copy them again; `scripts/site-foundation.test.ts` checks they are identical).
Visual reference `prototype-site/`. **Light only:** the site never loads the theme store and sets no `data-theme`.
`site.html` has no inline script (strict CSP): the iOS 16px-field class is set by `markIos()` (`src/lib/ios.ts`).

| Command | What it does |
|---|---|
| `npm run dev:site:mock` | Site on http://localhost:5179 with mock data |
| `npm run dev:site` | Site against `VITE_API_BASE_URL` |
| `npm run build:site` / `build:site:mock` | Typecheck + build into `dist-site/` |
| `npm run e2e:site` | Playwright for the site (`e2e-site/`, mock build on 127.0.0.1:5180, phone 390×844 + desktop 1280×800) |
| `npm run secrets:scan:dist-site` | Secret scan of the site bundle |
| `docker build --build-arg APP=site .` | Site image (nginx `docker/nginx.site.conf`); `docker compose up` serves it on :8083 |

- **Security headers (KAN-127):** `docker/nginx.site.conf` sends `nosniff`, `X-Frame-Options DENY`,
  `Referrer-Policy strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS (1 year, no `includeSubDomains`)
  and a strict CSP on every response: `script-src 'self'`, `style-src 'self'` (no `unsafe-inline`/`unsafe-eval`
  anywhere — React styles go through the CSSOM, which CSP does not block; markup never carries `style=`),
  `font-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`. Indexable (no `X-Robots-Tag`).
- **CSP hosts at container start (KAN-171):** `docker/nginx.site.conf` is an envsubst template. The nginx
  entrypoint sources `docker/15-site-csp.envsh`, which reads `SITE_API_ORIGIN` (→ `connect-src` + its `wss://`
  form, `img-src`), `SITE_IMG_HOSTS` (→ `img-src`), `SITE_MAP_HOSTS` (→ `connect-src`, `img-src`) and
  `SITE_PAYMENT_HOSTS` (→ `form-action`), space-separated origins; anything else stops the container. Unset
  `SITE_API_ORIGIN` = the origin of `VITE_API_BASE_URL` recorded at build by `scripts/site-nginx.mjs`.
  `e2e-site/csp.spec.ts` walks every public, customer and owner-panel page under that policy and fails on any
  `securitypolicyviolation`; CI's `docker-perf` job checks the rendered headers with curl, with and without env.
- **No raw HTML / unsafe links (KAN-171):** ESLint errors on `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`
  writes, `insertAdjacentHTML` and `document.write` in `src/site`; every link from data passes `safeUrl()`.
- **CD:** GHCR image `…/site`; on main, `deploy-site-staging` POSTs the image tag to the
  `SITE_STAGING_DEPLOY_HOOK` secret (environment `staging`). Without that secret the job passes and writes
  "skipped" to the run summary.

- **Boundary:** `src/site` is a fourth `dokoon/app-boundaries` zone. It may import shared code, the customer
  modules it serves the same flows with (`src/api`, `src/cart`, `src/auth`) and only the panel's explicit public
  surface `src/panel/public(.ts|/)` (to be created by the site panel epics; panel internals stay private). It
  never imports `src/courier`, customer screens/app/mocks, and no other app or shared code imports `src/site`.
- **No sample data (KAN-128, D-256):** screens never show made-up accounts, figures or contacts; everything comes
  from the server. Test fixtures live only in `src/*/mocks` and load only in `--mode mock` builds (automated tests).
  CI runs `npm run check:no-demo:site` / `check:no-demo:admin` on the production builds.

## Environment variables are public

Every `VITE_*` variable is inlined into the browser bundle by Vite, so anyone can read it: put only
browser-safe values there (domain-restricted map web keys, the public VAPID key, the API URL). Real secrets
(payment merchant keys, SMS/FCM server keys, signing passwords) never get a `VITE_` prefix; they live in the
backend or in CI secrets (`.env.example` lists them so the secret scanner knows their values).
`src/config/env.ts` is the only place that reads `import.meta.env` for app config.

## Rules enforced in code
- Tokens only: components use `var(--…)` from `design-tokens/dokoon-tokens.css`; derived transparencies live in
  `src/styles/derived-tokens.css` (color-mix of existing tokens). ESLint flags hex colors in inline styles.
- Persian digits via `src/lib/format.ts` (`Intl.NumberFormat('fa-IR')`); inputs are normalized to ASCII.
- Dev-only: Settings → error page previews and mock failure injection (`localStorage dk-mock-status`).

## Brand (name and logos, D-253)

`brand/brand.json` and `brand/logo/*.svg` are the only source of the platform's name, domain and logos. Web text reads
the JSON directly (`src/brand`); `npm run brand:apply` checks the folder and regenerates the logo sprite, all
PWA/site/admin/Android icons and splashes, the Android app names and `og-image.png`. Commit its output. Guide:
`brand/README.md`.

## Real backend

Run the backend repository next to this one with Docker (its `.env` from `.env.example`), adding `-f <this repo>/scripts/backend/compose.local.yml`. The first admin needs a role: put `AdminPanel__Assignments__<admin id>__Role=super`, `__Name` and `__Email` in a git-ignored file and pass its path as `BACKEND_ADMIN_ENV`. Then start any app against it:

```bash
BACKEND_URL=http://127.0.0.1:8090 npm run dev:panel -- --host 127.0.0.1
```

All five apps at once in Docker (production builds, API on the same origin):

```bash
node scripts/backend/build-front.mjs && docker compose -f scripts/backend/compose.front.yml up -d
```

Customer http://localhost:5173, panel :5175, courier :5177, site :5179, admin :5181. Open them as `localhost` (the map keys refuse 127.0.0.1). The admin SMS code is the fixed OTP padded to six digits.

Checks (local servers only): `node scripts/backend/compare.mjs` (contracts vs. the backend's OpenAPI), `flow.mjs` (whole orders and a fleet over the API), `ui-check.mjs`, `fleet-check.mjs` and `admin-check.mjs` (the apps in a browser). `BACKEND_ACCOUNT=2` uses the next seeded account when one has used up its codes for the hour.

The development seed is English and has no pictures, texts or ratings. After it, `node scripts/backend/demo-fa.mjs` loads Persian sample data (8 restaurants, menus with options and discounts, reviews, offers, support texts) into the LOCAL database by the backend's own rules; running it again is safe. Then `docker restart dokoon-api-1` clears the cached answers.
