# Public site — components (KAN-133)

Every component of `prototype-site/` and what the code uses for it. Rule: reuse the shared component;
a website difference is an **optional prop with the old default**, so the apps look the same (ROADMAP-SITE §4.5).

Decisions: **reuse** (as it is) · **prop** (shared component plus an optional prop) · **site** (own component in
`src/site/components`) · **panel** (reused from `src/panel` by KAN-119/120 through its public surface) ·
**later** (a page or shell built by its own epic).

| Prototype | Code | Difference on the site | Decision |
|---|---|---|---|
| `ActionBar` | `components/library/ActionBar` | none | reuse |
| `AppCard` | `site/components/AppCard` | marketing card, no QR placeholder | site |
| `Badge` | `components/library/Badge` | none | reuse |
| `BarChart` | `components/library/BarChart` | none | reuse |
| `CartItemRow` | `components/library/CartItemRow` | none | reuse |
| `CartSummary` | `components/library/CartSummary` | none | reuse |
| `CategoryItem` | `components/library/CategoryItem` | none | reuse |
| `ChoiceSheet` | `components/library/ChoiceSheet` | sheet or modal by width (KAN-137) | reuse |
| `ConfirmDialog` | `site/overlay/SiteConfirm` (base `Dialog`) | an outside click never answers it | site |
| `ContactRow` | `components/library/ContactRow` | `site/components/ContactLink` checks the address | reuse |
| `CookieBanner` | `site/components/CookieBanner` | essential cookies only, one button (D-160); the app popup is customer code | site |
| `CouponCard` | `components/library/CouponCard` | none | reuse |
| `CtaButton` | `site/components/CtaButton` | website call to action | site |
| `CursorGlow` | `site/components/CursorGlow` | mouse pointers only | site |
| `EmptyState` | `components/library/EmptyState` | none | reuse |
| `ErrorPage` | `components/library/ErrorPage` | none (wired in KAN-136) | reuse |
| `ErrorState` | `components/library/ErrorState` | none | reuse |
| `FaqItem` | `components/library/FaqItem` | none | reuse |
| `FeatureCard` | `site/components/FeatureCard` | marketing card | site |
| `FilterChip` | `components/library/FilterChip` | none | reuse |
| `FilterSheet` | `components/library/FilterSheet` | sheet or modal by width (KAN-137) | reuse |
| `FoodCard` | `components/library/FoodCard` | none: already fills its column | reuse |
| `FoodDetails` | `components/library/FoodDetails` | shown in the overlay of KAN-137 | reuse |
| `HeroOrderCard` | `site/components/HeroOrderCard` | no free-text address field (it had nowhere to go) | site |
| `HomePage` | `site/pages/home` | texts in `site/content/home.ts`; FAQ and restaurants from the server; no live-courier-map claims | site |
| `HoursRow` | `panel/components/HoursRow` | none | panel |
| `InfoList` | `components/library/InfoList` | none | reuse |
| `InstallGuide` | `site/components/InstallGuide` | links and checksum from `VITE_SITE_*` | site |
| `IntroSplash` | `site/components/IntroSplash` | the shared `EntrySplash`, once per session, skippable | prop |
| `ListRow` | `components/library/ListRow` | none | reuse |
| `LoadingState` | `components/library/LoadingState` | none | reuse |
| `MapPicker` | `components/library/MapPicker` | none | reuse |
| `Marquee` | `site/components/Marquee` | CSS loop instead of scroll-linked movement | site |
| `MenuItemRow` | `panel/components/MenuItemRow` | none | panel |
| `MenuList` | `components/library/MenuList` | none | reuse |
| `NewOrderAlert` | `panel/components/NewOrderAlert` | none | panel |
| `OptionEditRow` | `panel/components/OptionEditRow` | none | panel |
| `OptionGroupCard` | `panel/components/OptionGroupCard` | none | panel |
| `OrderCard` | `components/library/OrderCard` | none | reuse |
| `OrderDetail` | `panel/components/OrderDetail` | beside the list on wide screens (KAN-119) | panel |
| `OrderTile` | `panel/components/OrderTile` | none | panel |
| `PanelApp` | `site/panel` | website shell around panel logic (KAN-119) | later |
| `PartnerCard` | `site/components/PartnerCard` | marketing card | site |
| `PrepSheet` | `panel/components/OrderSheets` | none | panel |
| `Price` | `components/library/Price` | none | reuse |
| `PriceSummary` | `components/library/PriceSummary` | none | reuse |
| `PromoCodeInput` | `components/library/PromoCodeInput` | none | reuse |
| `QuantityStepper` | `components/library/QuantityStepper` | none | reuse |
| `RBottomNav` | `components/library/RBottomNav` | the site panel uses a header menu (KAN-119) | later |
| `RHeader` | panel shell header | website header (KAN-119) | later |
| `RToast` | `components/base/Toast` | `placement="page"` | prop |
| `Rating` | `components/library/Rating` | none | reuse |
| `ReasonSheet` | `components/library/ReasonSheet` | sheet or modal by width (KAN-137) | reuse |
| `RestaurantCard` | `components/library/RestaurantCard` | grid width through `--card-w` (`site/components/CardGrid`) | reuse |
| `RestaurantHeader` | `components/library/RestaurantHeader` | none | reuse |
| `ReviewSheet` | `components/library/ReviewSheet` | sheet or modal by width (KAN-137) | reuse |
| `RouteLine` | none | live courier map and route are out of scope | later |
| `ScrollProgress` | `site/components/ScrollProgress` | website only | site |
| `SearchBar` | `components/library/SearchBar` | none | reuse |
| `SectionHead` | `site/components/SectionHead` | website heading | site |
| `SegTabs` | `components/library/SegTabs` | none | reuse |
| `SelectCard` | `components/library/SelectCard` | none | reuse |
| `Site` | `site/router` | routing and logic (KAN-134) | later |
| `SiteFooter` | `site/components/SiteFooter` | links, socials of `/support/info`, downloads and eNamad from config | site |
| `SiteHeader` | `site/components/SiteHeader` | search and city picker arrive with the list pages (D-166) | site |
| `SiteMobile` | none | phone layout is CSS, not a second copy | later |
| `SocialCard` | `components/library/SocialCard` | optional `href` (`site/components/SocialLink`) | prop |
| `SoundPanel` | `panel/components/SoundPanel` | none | panel |
| `StarPicker` | `components/library/StarPicker` | none | reuse |
| `StatCard` | `components/library/StatCard` | none | reuse |
| `StatsStrip` | `site/components/StatsStrip` | figures from the server, no counting animation | site |
| `StepBar` | `components/library/StepBar` | none | reuse |
| `StepCard` | `site/components/StepCard` | marketing card | site |
| `SvgDefs` | `components/primitives/ArtSprite` | none | reuse |
| `TextField` | `components/base/TextField` | none | reuse |
| `Toast` | `components/base/Toast` | `placement="page"`: fixed to the window, no bottom-nav gap | prop |
| `ToggleRow` | `components/library/ToggleRow` | none | reuse |
| `TopBar` | `components/library/TopBar` | none (`level={1}` on pages) | reuse |
| `UploadTile` | `components/library/UploadTile` | none | reuse |
| `WizardBar` | `components/library/WizardBar` | none | reuse |

## Core pieces (KAN-113)

| Need | Use |
|---|---|
| Navigate, link, back | `site/router` (`go`, `replace`, `back`, `SiteLink`) |
| Load data with the four states | `site/lib/useSiteQuery` + `site/components/AsyncView` |
| Full-page error | `site/errors/SiteErrorPage` (kinds from `src/errors`) |
| Sheet or dialog | `site/overlay/useOverlay` (state in the URL) with the shared sheets; confirmations: `SiteConfirm` |
| API and session | `site/auth/session` (`siteApi`, `siteRestaurantApi`, cookie session) |

## Open for later epics

- `RestaurantCard`, `FoodCard` and `OrderCard` take an optional `href` (KAN-178). With it the title is a real
  link stretched over the card (`cardLink.module.css`), the inner buttons sit above it, a plain click still calls
  `onOpen` and Ctrl/Cmd-click opens the real address in a new tab. That removes axe `nested-interactive` and
  `label-content-name-mismatch`. The site passes `href` everywhere; the customer app does not (unchanged; same axe
  findings there: follow-up for the app).
- `ContactRow` labels every link «تماس با …», also for e-mail addresses. The site passes `nameFromContent`
  (KAN-177): no aria-label, a hidden «تماس با» before the visible text, so axe `label-content-name-mismatch`
  passes. The customer app keeps the old label (same axe finding there: follow-up for the app).
- Contrast at 12px on white, an **owner decision** (D-187, design system, release checklist): `FoodCard`'s
  description (`--mu`), `RestaurantCard`'s «ارسال رایگان» (`--success`) and the green `Badge` (white on
  `--success`). `e2e-site/a11y.spec.ts` lets exactly these nodes through; any other contrast failure fails.
- `Rating` has `role="img"` (its `aria-label` was not allowed on a plain span); `HoursRow`'s «+ بازه‌ی دیگر» is
  `--pr2` text and is named «افزودن بازه‌ی دیگر به …»; the site panel header's current link is white on
  `--primary-strong` (KAN-178).
- `RestaurantHeader` shows the favourite heart on the site again (KAN-158, D-155); `hideFav` stays for other
  callers. `CouponCard` has an optional `disabled` (default false) for an expired code on `/promos` (KAN-157).
  `/account/favorites` lists `RestaurantCard`s: `e2e-site/account.spec.ts` switches off `color-contrast` and
  `label-content-name-mismatch` there, as `restaurants.spec.ts` and `offers.spec.ts` do.
- `SelectCard` without `radio` (the chosen address on checkout, KAN-153) names its button with the title only
  while it also shows the address line, so axe reports `label-content-name-mismatch`; `e2e-site/checkout.spec.ts`
  switches that rule off. Same in the customer app; a fix belongs to the shared component (follow-up).

## E2E structure (KAN-177)

- `playwright.site.config.ts` runs every spec at 390×844, 768×1024 and 1280×800. `SITE_E2E_PORT` moves the
  preview server (default 5180), so parallel local runs do not share one. The cookie notice is pre-closed
  through `storageState`; `e2e-site/cookie-support.spec.ts` starts without it.
- `e2e-site/lib/fixtures.ts`: `test` (reduced motion on), `axe(page, disabled)` (serious/critical only),
  `sideScroll(page)`, `SHARED_LIMITS` (the axe rules of the shared-component limits above).
- `e2e-site/lib/pages.ts`: page objects (`LoginPage`, `Header`, `FoodSheet`, `CheckoutPage`, `PanelPage`).
  New specs use them instead of copying the sign-in or checkout steps.
- `e2e-site/journeys.spec.ts`: one end-to-end journey per flow; CI runs it three times in a row
  (`--repeat-each=3`).
- `e2e-site/lib/routes.ts` (KAN-178): how each route is opened (`PROBES`, typed by `RouteName`, so a new route
  without a probe does not compile). `a11y.spec.ts` runs axe on all of them (serious/critical = 0);
  `responsive.spec.ts` checks no sideways scroll, phone touch targets ≥ 48px (a `::before`/`::after` hit area
  counts) and keyboard use of the header, the food sheet and the sign-in form.
