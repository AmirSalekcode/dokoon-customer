# Dokoon admin panel — execution roadmap (epics KAN-199..KAN-206)

Written 2026-12-08 so every admin epic can be **executed** without new product or architecture
decisions. Decisions: D-195..D-199 in `.cloud/decisions.md`. **Where this file and a Jira task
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

1. Prototype `prototype-admin/Main.dc.html` decides texts, states and flows; then this file; then the Jira task.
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
| 6 | KAN-205 Marketing & support (track B) | 232 → 233 → 234 | 204 |
| 7 | KAN-206 Admin & hardening | 235 → 236 → 237 → 238 | 202, 205 |

Tracks A and B may run at the same time in two chats after KAN-200. Both add paths to the same
contract file and the same nav config: on conflict, rebase on `origin/main` and keep both sides.

## 5. Open topics (owner decides; never decide in code)

Dokoon-courier income and cash settlement · gateway provider and partial-refund support · discount codes
created in the restaurant app · two-person approval for large payouts. Until decided: show server numbers
only, hide partial refund unless the gateway capability says yes. (Restaurant cash settlement, the commission
base with discounts, the delivery fee per method, refund payer, cash-order refunds, the debt cap and support
phones/hours were decided in D-207..D-222 — see §7.)

## 7. Delivery method, commission, support (epic KAN-249, D-207..D-222, 2026-12-17)

Admin UI is not built in that epic; these are the specs the admin tasks build against (contract paths in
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
- **KAN-231 delivery providers:** dropped (D-213) — Dokoon courier is Dokoon's own fleet.
- **KAN-234 tickets:** one inbox for the three roles, ACTIVE_ORDER first, filters role/status/reason, search
  by ticket or order number, order summary + method + payment beside the thread, internal notes.
- **KAN-244 support settings:** phone, restaurant priority line, hours + holidays, urgent-call grace,
  attachment rules, ticket reasons per role, reject reasons with `appliesTo`, restaurant FAQ. Empty phone →
  call buttons hidden in every app (say so next to the field).
