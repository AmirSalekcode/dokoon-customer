# Dokoon (دکون) — Customer App Frontend

Persian food-delivery app. **Scope now: customer app only** (restaurant, courier, admin apps are later).
Owner is Persian-speaking; talk to the owner in Persian, keep code/comments/commit messages in English.

## Stack (approved)
One web app (React + TypeScript + Vite) that works as a **PWA** (iPhone users) and is wrapped with **Capacitor** for an Android APK (Bazaar, Myket, direct download). NOT Flutter. Phase 1 has no iPhone-native app.

## Source of truth (read before coding a screen)
- `docs/dokoon-screen-specs.md` — behavior of every screen (entry/exit, data, states, validation)
- `docs/dokoon-design-system.md` + `design-tokens/` — colors (light+dark), type, spacing, radii, sizes, motion
- `docs/dokoon-component-library.md` — 40 shared components, props, usage
- `contract/dokoon-openapi.yaml` — API contract (backend is built by someone else in parallel). Never invent endpoints; propose contract changes in a PR/note.
- `docs/dokoon-screen-map.md`, `docs/dokoon-context.md`, `docs/dokoon-ui-architecture.md` — product context; where old text conflicts with the screen-specs/changelog at the bottom of each file, the changelog (v48) wins.
- `prototype/*.dc.html` — the visual reference from Claude Design (open `App.dc.html` as code to read data and logic). It is a reference, not production code. Fonts/logos are in `assets/`.

## Permanent rules
1. Responsive, base frame 390×844 (content 358 wide, 16px gutters); never break this layout.
2. Persian UI, native RTL (`dir="rtl"`, logical CSS properties), Persian numerals everywhere (format with `Intl.NumberFormat('fa-IR')`; money = integer toman + «تومان»). Normalize Persian/Arabic digits on input.
3. Font **Yekan Bakh** everywhere (weights 300/400/500/700/800). Commercial licence is being purchased; do not publish publicly before it is confirmed.
4. Use only design tokens (`--bg --sf --ink --mu --ln --soft --pr2 --primary …`). No hard-coded colors/spacings in components. Light + dark themes with a switch (stored in localStorage `dk-theme`, wrapped in try/catch).
5. Components are shared and data-driven: no hard-coded names/prices/images inside components. One shared cart (single restaurant); adding from another restaurant asks for confirmation.
6. Every screen has defined entry/exit; **back returns to the exact previous screen** (also Android back). Overlays: only one at a time.
7. Greeting: «سلام (name) عزیز». Delivery time is **set by the restaurant** (`etaMin/etaMax`) and only displayed — user never selects it; no «هرچه زودتر», no scheduling.
8. Payments: online gateway (Zibal or ZarinPal behind a `PaymentProvider` interface) and cash on delivery (`allowCash` per restaurant). The courier collects cash.
9. Maps: `MapProvider` interface with **Neshan** and **Balad**; user picks one when the map opens, fall back to the other if one fails; store coordinates, not provider ids. Verify each provider's terms/keys before relying on them.
10. Push: `PushProvider` abstraction (FCM may be blocked in Iran; alternative TBD). iPhone Web Push only works iOS ≥16.4 when installed.
11. Every list/screen implements loading / empty / error / offline states; errors map to full-page ErrorPage kinds (offline, 401→login, 403, 404, 500, 503, 504).
12. Accessibility: touch targets ≥48px, aria labels on icon buttons, `prefers-reduced-motion`, visible focus.
13. Never claim a feature works unless you ran it (unit/e2e test or real browser). Report what is done and what remains. Before changing architecture or design-system decisions, warn the owner first.
14. **Brand (name, domain, logos) lives only in `brand/`** (D-253). In code use `BRAND.name` / `APP_NAME` from `@/brand`, in HTML shells `%BRAND_NAME%`, and `<Logo>` or the `#dk-logo` / `#dk-mark` symbols; never write the name or draw the logo by hand (a test fails). After changing the folder run `npm run brand:apply`. Guide: `brand/README.md`.

## Workflow per screen
Read its spec → reuse components → define data/states/actions → implement → test (RTL, dark, 390×844, offline/error) → update docs/changelog if behavior changed → report done/remaining.

## Out of scope for now
Wallet (open decision), live courier map, favorite foods, restaurant reviews, restaurant/courier/admin apps, domain/store accounts.

## Restaurant app/panel (added)
Scope: restaurant app + web panel (`panel.` subdomain), same codebase/backend/design system as the customer app. Docs in `restaurant/`: screen-specs, component-library, design-system (delta), openapi (contract), security-checklist. Visual reference: `prototype-restaurant/` (unverified Claude Design prototype).
Rules specific to this app:
1. **No green** anywhere (on = orange `#E4501E`, off = grey). Status colors per `restaurant/dokoon-restaurant-design-system.md`.
2. Restaurant Sheba is always **masked**; the customer phone is masked too, except in an own-courier order (DELIVERY + RESTAURANT) from acceptance until delivered/cancelled, when the server sends it in full (`recipient.phoneFull`, D-211). Never in exports, logs or offline storage. Sheba change = fresh OTP + admin review.
3. Commission is **read-only** for restaurants: default 12% of the whole order incl. delivery fee in all three delivery methods, admin-only per-restaurant override, stored on each order (D-209, D-215). Cash held by the restaurant (own courier, pickup) becomes debt offset in the next settlement, with an admin debt cap (D-210, D-219). The client shows server numbers only (`contract/finance-examples.json`), never computes money.
4. Registration documents are **data-driven** (`GET /r/doc-types`); never hardcode the list.
5. Dish photos need admin approval (`pending/approved/rejected`); show default art until approved.
6. New orders arrive over WebSocket with a full-screen alert, 3-minute timer, repeating sound. Browsers need a user gesture for audio → the «شروع شیفت» screen. iOS PWA cannot guarantee loud alerts (recommend Android for restaurants).
7. Responsive: phone <720 = bottom tabs, ≥720 = side rail + list/detail split. Use CSS media/container queries (the prototype's generated `AppTablet` copy is not a pattern to copy).
8. Formerly open items are decided in `.cloud/decisions.md` D-90…D-104 (domain `panel.loghmechiapp.ir`, Android `ir.loghmechiapp.restaurant`, ETA, cash settlement, multi-device, printing, sound/push, uploads, courier call, holidays, history filter, wallet, load testing); domain and Android ids since D-255: `loghmechiapp.ir`, `ir.loghmechiapp.*`. Still open: D-49, D-50, D-51, D-54. Do not decide anything else silently.
9. Work is run **epic by epic** (D-105): one chat per Jira epic (KAN-50..54); inside it, tasks in dependency order, each on its own `feature/KAN-xxx-…` branch with its own PR, and stop after each PR for the owner to review/merge. Order and which epics may run in parallel: `TASKS.md`.
10. Per-food discounts / festival (D-131, Epic KAN-107, plan `TASKS-DISCOUNT.md`): base `price` + `discount {price, label special|festival, endsAt}`; the restaurant writes the new price, customers see the struck old price and a «X٪ تخفیف» badge. Only the server decides the final price (quote).

## Delivery method, commission, support (epic KAN-249, all apps)
1. Each restaurant picks ONE courier type (`RESTAURANT` own courier / `DOKOON`); customers see it plus «مراجعهٔ حضوری» (PICKUP). Orders keep their own snapshot; stages and buttons come from the server (`stages`, `allowedActions`). D-207, D-208. This replaces «cash is always collected by the courier» (D-26/D-94).
2. Support = tickets (with photos) + phone; no live chat (D-212).
3. **Every value Dokoon enters by hand and may change** (support phones, hours/holidays, urgent-call grace, ticket reasons, photo limits, FAQ, commission rate, Dokoon courier fee, debt cap, own-courier limits, reject reasons) comes from the admin panel through the API; no defaults in frontend code; a missing value shows the fallback state (e.g. no phone → ticket). [پیش‌فرض] numbers are only initial server/mock data (D-221, D-222).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Courier app (added)
Scope: courier app (PWA + Capacitor Android), same codebase/backend/design system. Docs in `courier/`. Visual reference: `prototype-courier/` (unverified Claude Design prototype, mobile + tablet boards).
Rules specific to this app:
1. **No green.** Courier look = orange gradient header with white logo, 56–64px touch targets. On = orange, off = grey.
2. Customer phone/exact address are visible **only after accepting** and only until delivery; offers show the neighbourhood only. Sheba always masked; Sheba change = fresh OTP + admin review.
3. Location is tracked **only while online or with an active order**, always shown in the UI; no tracking when offline. Cannot go offline during an active order.
4. Offer acceptance is **atomic on the server** (first courier wins); the client must handle "already taken".
5. The courier app gets only DELIVERY + DOKOON orders (server filter, D-208). Cash orders: courier enters collected amount (`cash_collected`); mismatch with order total is allowed but reported. Courier cash settlement rule is **undecided** — show sample numbers only.
6. Registration documents are **data-driven** (`GET /c/doc-types`); expiring documents (e.g. insurance) show a renew action.
7. iOS PWA cannot track location in background → couriers are told to prefer Android. Android needs a foreground location service, notification permission and battery-optimisation exemption (Capacitor plugins).
8. Maps: Neshan or Balad via deep link (user picks, fallback to the other). The prototype's map is a stylized SVG, not a real map.
9. Responsive via CSS media/container queries: <720 bottom tabs, ≥720 side rail. Do not copy the prototype's separate tablet file.
10. Open decisions (do not decide silently): cash settlement, safe-call number, Push/sound provider, cancel penalties/rating, final map provider.

## Public site (added)
Scope: public website for customers and restaurant owners, a **4th Vite entry** (`site.html` + `src/site/`) in this codebase, reusing the shared code; the site's restaurant panel reuses `src/panel` logic inside a website shell (full width, normal scroll, sticky header — not a phone frame). Rules and epic plan: `START_PROMPT_SITE.md` (Jira epics KAN-111..124). Visual reference: `prototype-site/` (unverified Claude Design prototype; `Site.dc.html` = routing/logic, `PanelApp.dc.html` = owner panel).
Rules specific to the site:
1. **The site has no dark theme** (light only, v1). The apps' dark theme stays untouched.
2. Design sample data (demo restaurant-owner account 09130000001 / code 1234, the yellow «ورود نمونه» box, fake contact numbers/addresses, fake home-page stats, the eNamad placeholder) lives **only behind a dev/mock flag** and must never reach the production build.
3. Couriers have no site flow except the cooperation request form; customer and panel behaviour must match the customer and restaurant apps.
4. Branches `feat|fix|chore|test/KAN-xxx-slug`, Conventional Commits with the Jira key, TDD (red first).
5. **Execution follows `ROADMAP-SITE.md`** (D-149..D-161, 2026-11-30): all site decisions are made there and it overrides Jira task text. Each epic chat merges its own PRs after green CI and moves Jira tasks to Done. The former open items (`START_PROMPT_SITE.md` §6) are resolved there or are release gates (D-161) that never block coding; anything new → the roadmap fallback rules (§4) + a new D number.
