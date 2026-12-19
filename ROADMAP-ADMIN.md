# Dokoon admin panel — execution roadmap (epics KAN-199..KAN-206)

Written 2026-12-08 so every admin epic can be **executed** without new product or architecture
decisions. Decisions: D-195..D-199 and D-203..D-206 (prompt v2, 2026-12-17) in `.cloud/decisions.md`. **Where this file and a Jira task
disagree, this file wins.** Talk to the owner in Persian; code, comments, commits and PRs in English.

---

## 1. How one epic chat runs

Start prompt (owner pastes it; replace the key):

> اپیک `KAN-2xx` پنل مدیریت را طبق `ROADMAP-ADMIN.md` اجرا کن.

**Before the first task:**
1. `searchJiraIssuesUsingJql` for `parent in (KAN-199..KAN-206)` epics + `gh pr list --state all --search "KAN-2"`.
   If this chat's epic is already merged, mark it Done, pick the **first epic in §4 that is not Done and whose
   dependencies are Done**, print its one-line start prompt and stop. Never run two epics in one chat.
2. `prototype-admin/Main.dc.html` must exist on `origin/main`. If it does not, stop and ask the owner.

**Per task**, in the order of §4:
1. `git fetch origin` → `git worktree add ../dokoon-<KEY> -b feat/<KEY>-<slug> origin/main`
   (never `checkout` in `E:\dokoon-app\dokoon`; other chats share it). `npm ci` in the worktree.
2. Read the Jira task (`getJiraIssue`) and **only** the files it names. Use `graphify query` before grepping.
   In the prototype read only the screen(s) of the task (search `Main.dc.html` for the screen name).
3. TDD: write the listed tests, run them **red**; implement; run them **green**; refactor.
4. Local gate (all must pass; never claim without running):
   `npm run lint && npm run lint:design && npm run format:check && npm run typecheck && npm test && npm run build:admin`
   plus `npm run e2e:admin` when the task touches UI (Playwright on 127.0.0.1, unsandboxed).
   If the task touches shared code (`src/components`, `src/lib`, `src/api`, `src/panel`, `src/site`),
   also `npm run build && npm run build:panel && npm run build:courier && npm run build:site`.
5. Atomic Conventional Commits with the key (`feat(admin): … (KAN-2xx)`), rebase on `origin/main`, push,
   `gh pr create` (template; body: Jira link, what ran + result, what did not run and why).
6. CI: `gh pr checks <n> --watch` in the background. Green → `gh pr merge <n> --merge --delete-branch`.
   Red → fix (max two attempts), else stop and report.
7. Jira task → **Done**. Remove the worktree.
8. Next task. After the last one: epic → Done, short Persian report (task / PR / result / not run),
   then the one-line start prompt of the next epic per §4.

Stop only for: usage limit, CI red after two attempts, missing prototype, or something §3 cannot resolve.

## 2. Fixed technical decisions

| Topic | Decision |
|---|---|
| Entry | `admin.html` + `src/admin/`, `vite.admin.config.ts` → `dist-admin/`, Docker `APP=admin`, `docker/nginx.admin.conf` (KAN-207). |
| Look | Light only (no dark theme, no `dk-theme`). Tokens only. Yekan Bakh, RTL, Persian digits. White logo from `assets/logo/`. Short motion, off under `prefers-reduced-motion`. |
| Layout | ≥1024 fixed sidebar; below it a drawer. Lists: table ≥768, cards below. Touch targets ≥48px. |
| Router | Reuse the thin router in `src/site/router/` (move to a shared place only if needed). No react-router. |
| API | Own contract `contract/dokoon-admin-openapi.yaml` (each task adds its paths); generated types; `openapi-fetch`; MSW in `mock` mode. Never invent behaviour the prototype lacks; a gap → `docs/contract-notes.md` + ask. |
| Session | Cookie only (HttpOnly/Secure/SameSite), `credentials:'include'`, CSRF per D-193 (`dk_csrf` → `X-CSRF-Token`). No token in any web storage. Idle 15 min → expired screen. |
| Auth | mobile (`09` + 9 digits) or email → password → SMS code; server lockout after 5 failures (423). No authenticator app (D-195). |
| Roles | `super` and `city`. City scoping is enforced **by the server**; UI only mirrors it (KAN-210). |
| High-risk | `RiskyActionDialog` (KAN-213): reason + password + `Idempotency-Key`; server writes the audit entry (who, when, before/after, IP) and uses optimistic concurrency (409/412). |
| Validation | `zod` schemas in `src/admin/validation/`, mirrored in the contract (`pattern`, `maxLength`, …) and checked by the contract test (KAN-208). Server re-validates everything; queries parameterized (contract note). |
| HTML | No `dangerouslySetInnerHTML`/`innerHTML`. Links pass `safeUrl()` (http/https only). User text renders as text. |
| Money/PII | Integer toman + «تومان». Phones masked by the server. Card = bank + masked number only. Sheba masked except on the settlements screen (copy logged). |
| Dates | `src/lib/jalali.ts` + `JalaliDatePicker`. No date library. |
| Excel | Server returns masked, city-scoped rows; file built with `src/lib/xlsx.ts`; export audited (KAN-215). |
| Realtime | `src/lib/socket.ts` with polling fallback (live orders, dashboard). |
| Demo data | Prototype demo box (fixed password/code, role picker), fake data and «نمایش انقضای نشست» exist only in `mock` builds; KAN-238 adds a production bundle check. |
| Tests | Vitest + Testing Library; one Playwright spec per epic for its main flow; K6 only in KAN-238. |

## 3. Fallback rules (when something is unclear)

1. **§6 (prompt v2) wins over the prototype and the contract.** Otherwise the prototype `prototype-admin/Main.dc.html` decides texts, states and flows; then this file; then the Jira task.
2. Prototype and contract disagree → follow the prototype in the UI, write a contract note, mention it in the report.
3. Anything in §5 (open topics) → render server data only, no client formula, no invented field.
4. A new decision is needed → take the next free `D-` number on `origin/main` and say so in the report.
5. Out of scope (D-198) → do not build, even if the prototype shows it (e.g. «اعتبار هدیه» on the customer profile); list it in the report.
6. «تغییر رمز عبور» (account menu) is part of KAN-209: current password + new + repeat, then the session ends on other devices (server).

## 4. Order and dependencies

| # | Epic | Tasks (in order) | Depends on |
|---|---|---|---|
| 0 | KAN-199 Foundation | 207 → 208 → 209 → 210 | – |
| 1 | KAN-200 Shell & shared | 211 → 212 → 213 → 214 → 215 → 216 | 199 |
| 2 | KAN-201 Orders (track A) | 217 → 218 → 219 | 200 |
| 3 | KAN-202 Payments (track A) | 220 → 221 → 222 | 201 |
| 4 | KAN-203 Partners (track B) | 223 → 224 → 225 → 226 → 227 | 200 |
| 5 | KAN-204 Finance (track B) | 228 → 229 → 230 (231 dropped, D-213) | 203 |
| 6 | KAN-205 Marketing & support (track B) | 232 → 233 → 234 → 244 | 204 |
| 7 | KAN-206 Admin & hardening | 235 → 236 → 237 → 238 | 202, 205 |

Tracks A and B may run at the same time in two chats after KAN-200. Both add paths to the same
contract file and the same nav config: on conflict, rebase on `origin/main` and keep both sides.

## 5. Open topics (owner decides; never decide in code)

Dokoon-courier income and cash settlement · gateway provider and partial-refund support · discount codes
created in the restaurant app · two-person approval for large payouts. Until decided: show server numbers
only, hide partial refund unless the gateway capability says yes. (Restaurant cash settlement, the commission
base with discounts, the delivery fee per method, refund payer, cash-order refunds, the debt cap and support
phones/hours were decided in D-207..D-222 — see §7.)


## 6. Prompt v2 rules (2026-12-17; win over prototype and contract — D-203..D-206)

The prototype was drawn before these. Items marked **[default]** are not an explicit owner decision: build
them, keep them easy to change. Contract: each epic adds the fields below to `contract/dokoon-admin-openapi.yaml`
(new paths as a proposal in the PR body for the owner) and works on MSW until the backend has them.

**A. Delivery method (D-203)** — orders KAN-217/218/219, restaurants KAN-223, providers KAN-231
- Restaurant has exactly one `courierType`: `RESTAURANT` | `DOKOON`. Order has `deliveryMethod`: `RESTAURANT` | `DOKOON` | `PICKUP`, **read from the order**, never from the restaurant's current setting.
- Order list, detail, export: «روش تحویل» column + filter. Steps per method: `PICKUP` has no courier step and no «در مسیر».
- «تعیین پیک» and stuck cause «پیک پیدا نشد» only for `DOKOON`. In `RESTAURANT` the delivery step's owner is the restaurant, suggested action «تماس با رستوران».
- Changing `courierType` (restaurant profile): risky (reason + password, audited), affects new orders only; switching to `RESTAURANT` requires the restaurant's delivery fee and area.
- Delivery-fee tiers apply to `DOKOON` only. Providers: remove «پیک خود رستوران» from provider types; **[default]** local agency and external service carry `DOKOON` orders only, customer sees «پیک دکون».

**B. Commission (D-204)** — KAN-219, 228, 229, 233
- Default **12 % of the whole order incl. delivery fee**, all three methods; city default + per-restaurant exception kept. «از اقلام» (items-only) texts in the prototype are obsolete: fix them.
- Rate and amount are stored on the order at placement; a rate change never alters past orders. Computed **only on the server** (one shared module); the admin UI only displays (also Excel and discount preview).
- Server formula (for mocks and display tests only, never computed in the client):
  `grossTotal = items − restaurantDiscount + deliveryFee` · `commission = grossTotal × rate` · `customerPays = grossTotal − dokoonDiscount` ·
  `restaurantShare = grossTotal − commission − dokoonCourierFee` · `restaurantDue = restaurantShare − cashHeldByRestaurant`.
- Mock fixtures must contain exactly these rows (thousand toman; food 500, delivery 50, 12 %), each with a display test
  («owed» = restaurant owes Dokoon, «due» = Dokoon owes the restaurant):

| Case                                        | Customer pays | Commission | Restaurant share | Net if cash |
| ------------------------------------------- | ------------: | ---------: | ---------------: | ----------- |
| Dokoon courier                              |           550 |         66 |              434 | 434 due     |
| Restaurant courier                          |           550 |         66 |              484 | 66 owed     |
| Pickup                                      |           500 |         60 |              440 | 60 owed     |
| Restaurant courier + 50 Dokoon discount     |           500 |         66 |              484 | 16 owed     |
| Restaurant courier + 50 restaurant discount |           500 |         60 |              440 | 60 owed     |

**C. Settlement (D-205)** — KAN-228 (+ commission report by method in 228)
- `DOKOON`: cash is with the courier → courier settlement. `RESTAURANT`/`PICKUP`: cash is with the restaurant → never on any courier's account.
- Commission of a cash order held by the restaurant is restaurant **debt**, deducted from the next settlement; the remainder carries over.
- Restaurant settlement rows: online sales, cash sales, commission, Dokoon-courier fee, restaurant's own discount, cash held by restaurant, previous balance, net.
- Net < 0 → status «بدهکار» + carried amount, **no «ثبت واریز» button**. Filter «رستوران‌های بدهکار». Commission report per delivery method.
- Full cancel reverses commission and debt with a reversing entry (old entry kept). Ledger writes idempotent (server). Remove the note «قاعده‌ی فروش نقدی هنوز نهایی نیست» from the restaurant settlement.

**D. Support (D-206)** — KAN-234, KAN-244
- One shared inbox for customer, restaurant and courier tickets; tickets about an active order on top with a priority badge. Filters: role, status, reason; search by ticket or order number. City admin sees only its city (server).
- Statuses: «ثبت شد», «در حال بررسی», «پاسخ داده شد» (replace «باز/پاسخ‌داده/بسته»). Admin opening a ticket, or a new user message after a reply → «در حال بررسی». **[default]** «بستن» becomes internal «بایگانی» (user does not see it; a new message unarchives).
- Conversation shows photos, order summary, delivery method, payment state. A reply sends a notification (server).
- Contact settings (KAN-244): support phone, restaurant priority line, answering hours, urgent-call window after delivery **[default 15 min]**, ticket reasons. **[default]** one global setting; a city's «تلفن پشتیبانی», if filled, overrides it. Empty number → call button hidden in apps (say so next to the field). No fake number in code. No live chat in v1.

**E. Acceptance (checked in KAN-238 smoke + each task's tests)**: every row of table B has a display test; changing courier type or rate does not change a past order; «تعیین پیک» only for `DOKOON`; a debtor restaurant has no payout button; a city admin cannot reach another city's tickets or debts (server 403/404, UI mirrors).

## 7. Delivery method, commission, support (epic KAN-249, D-207..D-222, 2026-12-17)

**Newer than §6: where they differ, this section wins.** Contract names: §6 `courierType` = `deliveryProvider`; §6 `deliveryMethod` = `fulfillmentType` + `deliveryProvider` (PICKUP ↔ provider null); the commission is floored (D-209); §6.A «providers» is replaced by D-213. Admin UI is not built in that epic; these are the specs the admin tasks build against (contract paths in
`contract/dokoon-admin-openapi.yaml`, contract note 67). Every value below is edited only here, never in app
code (D-221).

- **KAN-223 restaurant profile:** «روش ارسال» view/edit (`GET|PUT /admin/restaurants/{id}/delivery`), risky
  action with reason + password, history list with user and time; RESTAURANT needs fee + radius (km).
- **KAN-218 orders:** «روش تحویل» column, filter and export (`fulfillmentType` + `deliveryProvider`, read from
  the order). «تعیین پیک» / «پیک پیدا نشد» only for DOKOON.
- **KAN-228 settlements/debts:** restaurant debts list (`GET /admin/restaurant-debts`), offset of debt in
  the next settlement, «بدهکار» without payout button; refunds with payer «رستوران / دکون»
  (`POST /admin/orders/{id}/refunds`), cash orders refunded as a personal code (D-218).
- **KAN-229 commission & fees:** global default 12 % and per-restaurant override, debt cap default + override,
  warning percent, own-courier limits (`/admin/settings/finance`, `/finance-overrides`); Dokoon courier fee
  rules; commission report by delivery method (`GET /admin/reports/commission`).
- **KAN-221 / KAN-202 refund dialog:** required payer «رستوران / دکون»; a cash order has no card refund — the
  result is a personal discount code (D-218). Online orders: same card only, no card/account field.
- **KAN-233 discount codes:** the list also shows personal refund codes (read-only, linked order, used/unused).
- **KAN-223 note:** the task was Done before the epic; the delivery-method section and its audit list
  (user + time) are a follow-up on the restaurant profile.
- **KAN-231 delivery providers:** dropped (D-213) — Dokoon courier is Dokoon's own fleet. Closed in Jira as
  Won't Do (the workflow has no such status: closed as Done, title marked).
- **KAN-234 tickets:** one inbox for the three roles, ACTIVE_ORDER first, filters role/status/reason, search
  by ticket or order number, order summary + method + payment beside the thread, internal notes.
- **KAN-244 support settings:** phone, restaurant priority line, hours + holidays, urgent-call grace,
  attachment rules, ticket reasons per role, reject reasons with `appliesTo`, restaurant FAQ. Empty phone →
  call buttons hidden in every app (say so next to the field).
