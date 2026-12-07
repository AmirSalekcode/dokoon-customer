# Site ↔ design parity audit

Date: 2026-12-07. Source of truth: `prototype-site/Site.dc.html` (desktop board, 1440) and `SiteMobile.dc.html`
(the same `Site` component at 390), plus the component boards (`SiteHeader`, `SiteFooter`, `CookieBanner`,
`ScrollProgress`, `HomePage`, …). These files equal the owner's design artifact. Compared with the site on
`main` at `eb46879` (`site.html` + `src/site/`, mock build).

Method: every route of the prototype's router (`nav()` / `renderVals()`) was read and compared with the site's
route table (`src/site/router/routes.ts`) and page components, then checked in the mock build at 1440×900 and
390×844. Screenshots of the site and design are attached to the PRs, not kept in the repo.

Legend: **M** = missing on the site, **D** = different, **X** = extra on the site (not in the design).
"Sample" = kept visible with sample data because the final logic is an owner decision (listed in
`docs/release-checklist-site.md`). "Keep" = a site difference that stays because a technical or security rule
wins (reason given); it is still counted.

## Status after epic KAN-180 (2026-12-07)
Every row now has a **Status** column. Of the 83 gaps:
- **66 done** in KAN-181..190 (PRs #155–#164);
- **13 intentional differences**, each with its decision (D-190, D-161/D-167, D-168, D-89/D-151 and D-192);
- **3 wait for the contract** (§7 #7, #9, #12: contract notes 56–58, proposals only; nothing is shown until the backend has them);
- **1 open**: §1 #25, the design's `TopBar` (back arrow + title) on inner pages. Inner pages still open with a plain `h1`; this is a follow-up.

Rows marked "Matches" were never gaps.

Responsive rule of the design (SiteHeader): ≥1121 px full nav; 961–1120 px nav hidden; ≤960 px city picker and
search move into the hamburger panel; ≤420 px tighter paddings.

## 1. Shell (every page except the panel)

### Header (`SiteHeader.dc.html`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | City picker «شهرضا» (pill with pin icon + chevron, dropdown of cities) | M | Cities from `GET /cities` (exists); choice = the site's city (`useSiteCity`). | Done (KAN-181) |
| 2 | Inline search field «جست‌وجوی رستوران یا غذا» + «جست‌وجو» button | M | Site shows only a search icon. Design sends the query to «رستوران‌ها» (`/restaurants?q=`). | Done (KAN-181; goes to `/restaurants?q=` since KAN-185, D-191) |
| 3 | Floating pill header (rounded 999, glass background, top 3px, max 1200) that turns opaque with a shadow after 24px | D | Site has a full-width sticky bar. | Done (KAN-181) |
| 4 | Nav hover pill that slides under the hovered link | M | | Done (KAN-181) |
| 5 | Nav: رستوران‌ها · تخفیف‌ها · نصب اپ · ارتباط با ما · سؤالات پرتکرار | D | Same labels, but «نصب اپ» and «سؤالات پرتکرار» are anchors on the home page (`/#install`, `/#faq`), «ارتباط با ما» opens the contact page (design `social`). Site links to `/install`, `/faq`, `/support`. | Done (KAN-181, D-190) |
| 6 | Full nav from 1121px (site: from 1200px) | D | | Done (KAN-181; breakpoints 1121/961/420) |
| 7 | Cart button: round white 48px with bag icon, count badge top-left | D | Site uses a plain icon button. | Done (KAN-181) |
| 8 | CTA «ورود / ثبت‌نام» (primary CtaButton) | D | Site: «ورود» link. | Done (KAN-181) |
| 9 | Signed-in CTA = primary button with the user's name → حساب کاربری | D | Site: greeting button with a dropdown (حساب من، سفارش‌ها، آدرس‌های من، تغییر نقش، خروج). The design has no dropdown; its account page holds the menu. | Done (KAN-181, D-190) |
| 10 | «تغییر نقش» in the account dropdown | X | Not in the design. | Done: removed (KAN-181, D-190) |
| 11 | Hamburger (≤960) opens an inline panel under the pill: search + city chips + nav links | D | Site: a full dialog with nav links only. | Done (KAN-181) |
| 12 | «پنل» link for a signed-in owner | X | Keep: needed to reach the panel when signed in as owner (design reaches it via «ورود رستوران‌داران»). | Intentional (D-190) |

### Footer (`SiteFooter.dc.html`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 13 | Column «دکون»: درباره‌ی ما · ارتباط با ما · سفارش‌ها | D | Site adds «شبکه‌های اجتماعی» (X) — the design puts socials inside «ارتباط با ما». | Done (KAN-182; socials link removed) |
| 14 | Column «همکاری»: ثبت‌نام رستوران · همکاری با پیک · ورود رستوران‌داران · نصب اپ · سؤالات پرتکرار | D | Same labels; install/FAQ go to home anchors. | Done (KAN-182; home anchors) |
| 15 | Column «قوانین»: + «سیاست کوکی» | M | Page `legal/cookies` missing (see §9). | Done (KAN-183) |
| 16 | Column «قوانین»: + «تنظیمات کوکی» (opens the cookie-settings dialog) | M | | Done (KAN-183) |
| 17 | eNamad slot under the about text («جای نماد اینماد») | D | Site shows it only in demo builds or with a configured code. Keep the production rule (D-161 gate); the slot box itself is shown in every build. | Intentional (D-161/D-167: real seal when configured, placeholder only in demo builds) |
| 18 | Bottom row: «© ۱۴۰۵ دکون…» + «ساخته‌شده برای شهرهای ما» | M | Second span missing. | Done (KAN-182) |
| 19 | Giant logo watermark at the bottom of the footer | M | | Done (KAN-182; hidden ≤600px) |
| 20 | Dark-mode switch | M | The footer takes `themeLabel`/`onTheme` («حالت تیره» / «حالت روشن») and the panel takes `dark/onDark`; the site is light-only (KAN-129). Design wins → D-188. | Done (KAN-182, D-188) |
| 21 | Column «دریافت اپ» (web, APK, Bazaar, Myket) | X | Not in the design footer (download links live in the home «نصب اپ» section). | Done: removed (KAN-182) |
| 22 | Social pills under the about text | X | The design footer receives `socials` but does not render them. | Done: removed (KAN-182) |

### Global
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 23 | Scroll-to-top button (round, progress ring, shows after 8% scroll) | M | | Done (KAN-182) |
| 24 | Scroll progress bar exposed as `role=progressbar` with value | D | Site bar is decorative (`aria-hidden`). | Intentional (D-192) |
| 25 | Inner pages open with a `TopBar` (back arrow + title) | D | Only `StaticPage` pages have it; account, orders, cart, checkout, search, offers use a bare `h1`. | **Open** (not built; follow-up) |

**Shell: 25 gaps.**

## 2. Cookie (`CookieBanner.dc.html`, Site `ck`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Bar with cookie art, title «درباره‌ی کوکی‌ها», text «…کوکی‌های تحلیلی فقط با اجازه‌ی شما فعال می‌شوند. توضیح بیشتر» | D | Site text says there are no tracking tools. | Done (KAN-183, D-189) |
| 2 | Three buttons: «قبول همه»، «فقط ضروری»، «تنظیمات» | M | Site: one button «متوجه شدم» (D-160). Design wins → D-189. | Done (KAN-183, D-189) |
| 3 | «توضیح بیشتر» → سیاست کوکی (`legal/cookies`) | D | Site → `/privacy`. | Done (KAN-183, D-189) |
| 4 | Settings dialog «تنظیمات کوکی»: ضروری (always on, disabled switch), تحلیلی (switch), «ذخیره‌ی انتخاب» + «بستن», toast «انتخاب شما ذخیره شد» | M | | Done (KAN-183, D-189) |
| 5 | Footer link «تنظیمات کوکی» reopens the dialog | M | | Done (KAN-183, D-189) |
| 6 | Stored choice `all` / `necessary` | D | Site stores a single acknowledgement. Sample: the site has no analytics tool, so «تحلیلی» only records the choice (release checklist). | Done (KAN-183, D-189) |

**Cookie: 6 gaps.**

## 3. Home (`HomePage.dc.html`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Hero text: «یکی را انتخاب کن: همین‌جا سفارش بده، یا اپ را نصب کن.» | D | Site: «…یا اپ دکون را نصب کن.» | Done (KAN-184) |
| 2 | Accent underline squiggle under «گرم و سریع» | M | | Done (KAN-184) |
| 3 | AppCard «راهنمای نصب» → home `#install` | D | Site → `/install`. | Done (KAN-184) |
| 4 | Dish marquee after the hero | X | Not in the design home. | Done: removed (KAN-184) |
| 5 | StatsStrip always shown | D | Site shows it only in demo builds (contract note 44). Keep: no server figures; sample in demo builds. | Intentional (D-168, contract note 44) |
| 6 | «سه قدم تا غذا» has the animated `RouteLine` above the step cards | M | | Done (KAN-184) |
| 7 | Partners text «درآمد بیشتر برای رستوران و پیک» | D | Site: «برای رستوران‌ها و پیک‌های موتوری». | Done (KAN-184) |
| 8 | Home FAQ always shown (design data) | D | Site hides the section without server FAQs. Keep (data-driven). | Intentional (D-192) |

**Home: 8 gaps.**

## 4. Browse and restaurant
### Restaurants (`isRestaurants`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | SearchBar «دنبال چه رستوران یا غذایی؟» with filter button + filter count | M | Site has a separate filter button, no search; the header query must land here. | Done (KAN-185, D-191) |
| 2 | Header search fills this page's query | M | | Done (KAN-185, D-191) |
| 3 | Grid of `RestaurantCard` (176 wide cards, `sgrid`) | D | Site `CardGrid`; same card. Minor. | Intentional (D-192) |
| 4 | «نمایش رستوران‌های بیشتر» paging | X | Keep: server pages. | Intentional (D-192) |

### Restaurant (`isRestaurant`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 5 | Desktop right column «سبد خرید» with restaurant row, cart rows, PriceSummary and checkout button; empty state «سبد خرید شما خالی است / غذای دلخواه را اضافه کنید.» | D | Site aside «خلاصه‌ی سبد» shows a summary only. Built in KAN-186 (`src/site/cart/CartColumn.tsx`); phones and tablets keep the CartSummary dock. | Done (KAN-186) |
| 6 | Mobile dock `CartSummary` | – | Matches. | Matches |
| 7 | «اطلاعات رستوران و ساعت کاری» button | – | Matches. | Matches |

### Restaurant info (`isRestInfo`)
| 8 | Restaurant row (logo + name + sub) above InfoList; rows: حداقل سفارش … | D | Site has «مشخصات رستوران / شرایط ارسال» headings; no «حداقل سفارش» row. Row built (KAN-185); «حداقل سفارش» stays out: there is no minimum order (D-89/D-151, a business rule, not a design choice). | Done (KAN-185); no minimum order (D-89/D-151) |

### Search (`isSearch`)
| 9 | Placeholder «رستوران یا غذا را جستجو کنید», headings «جستجوهای اخیر / محبوب» | D | Site spells «جست‌وجو» (house style). Keep spelling, same structure. | Intentional (D-192) |

### Food details / filter / address overlays
| 10 | FoodDetails sheet, FilterSheet, ChoiceSheet, ReviewSheet, cart-replace confirm | – | Match (shared components). | Matches |

**Browse/restaurant: 7 gaps** (#1, #2, #3, #4, #5, #8, #9).

## 5. Cart and checkout
### Cart (`isCart`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Empty: «از رستوران‌ها غذای دلخواه خود را انتخاب کنید.» + «دیدن رستوران‌ها» | D | Site text/CTA differ. | Done (KAN-186) |
| 2 | Restaurant row with logo, name, minimum-order text and «افزودن غذا» | D | Site: «سفارش از …» row without logo/min text. KAN-186: logo row built; the minimum-order text stays out (no minimum order, D-89/D-151). | Done (KAN-186); no minimum order (D-89/D-151) |
| 3 | Closed-restaurant warning, below-minimum warning | – | Present. | Matches |
| 4 | Headings: یادداشت برای رستوران · کد تخفیف · خلاصه‌ی هزینه | D | Site: «غذاهای سبد», «خلاصه‌ی سفارش»; no «کد تخفیف» heading. | Done (KAN-186) |
| 5 | Note placeholder «مثلاً: بدون پیاز، لطفاً کیسه‌ی جدا» | D | | Done (KAN-186) |
| 6 | Bottom dock ActionBar with payable value | D | Site: inline button. | Done (KAN-186) |
### Checkout (`isCheckout`)
| 7 | Heading «گیرنده‌ی سفارش» with two FilterChips (برای خودم / برای شخص دیگر) | D | Site uses SelectCards and «گیرنده». Built in KAN-186. | Done (KAN-186) |
| 8 | Recipient fields side by side (name, phone) placeholders | D | KAN-186: side by side; the design's placeholders are visible labels (accessible names). | Done (KAN-186; labels instead of placeholders, D-192) |
| 9 | Out-of-zone warning text | – | Present (server). | Matches |
| 10 | Delivery-time card «زمان تحویل» with clock icon | – | Present. | Matches |
| 11 | Pay options: «پرداخت آنلاین / پرداخت امن از طریق درگاه بانکی», «پرداخت نقدی هنگام تحویل / مبلغ را هنگام تحویل به پیک بپردازید» | D | Site texts shorter. | Done (KAN-186) |
| 12 | Summary box «یادداشت شما برای رستوران» | M | | Done (KAN-186) |
| 13 | Dock ActionBar | D | | Done (KAN-186) |
### Gateway / paid / payfail
| 14 | Gateway page: logo, shield card, amount, «انصراف و بازگشت»; design-only simulate buttons | D | Site redirects to the real gateway (Keep: payment rule 8); design-only buttons not built. | Intentional (rule 8, D-192) |
| 15 | Paid receipt rows (کد سفارش، رستوران، گیرنده، آدرس، روش پرداخت، مبلغ، زمان تقریبی) | – | Present. | Matches |
| 16 | Payfail text «پرداخت انجام نشد. اگر مبلغی…» | D | | Done (KAN-186) |

**Cart/checkout: 12 gaps.**

## 6. Orders
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Orders: TopBar, FilterChips «فعال (n)» / «گذشته» | D | Site: SegTabs. KAN-188: chips built, n from the session `activeOrders`. | Done (KAN-188) |
| 2 | Track: hero card with art, title, ETA box «زمان تقریبی تحویل» | D | Site: StepBar first. | Done (KAN-188) |
| 3 | Track headings «اطلاعات سفارش», «غذاهای سفارش», «هزینه‌ها» | D | Site: «جزئیات سفارش», «اقلام سفارش». | Done (KAN-188) |
| 4 | Track actions: «پشتیبانی سفارش», «گزارش مشکل سفارش», «سفارش مجدد» | D/M | «سفارش مجدد» missing. KAN-188: built on `GET /orders/{id}/reorder` (asks before replacing another restaurant's cart). | Done (KAN-188) |
| 5 | Cancel/report/rate texts | D | Wording differences only. | Intentional (D-192) |

**Orders: 5 gaps.**

## 7. Account
### Account home (`isAccount`)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Title «حساب کاربری» | D | Site: «حساب من». | Done (KAN-187) |
| 2 | Profile card: initial avatar, name, phone, «ویرایش» | M | Site: a list row «ویرایش پروفایل». | Done (KAN-187) |
| 3 | MenuList in 5 groups with icons and badges: (سفارش‌ها «n فعال»، علاقه‌مندی‌ها، آدرس‌های من) · (اعلان‌ها «unread»، کدهای تخفیف «count»، تنظیمات) · (دعوت از دوستان «هدیه»، پشتیبانی و پرسش‌های متداول) · (درباره ما و قوانین، امتیاز دادن به دکون) · (خروج از حساب, red) | D | Site: flat ListRows, different labels/order, no badges, no «درباره ما و قوانین». | Done (KAN-187) |
| 4 | Footer logo + «نسخه ۱٫۰» | M | | Done (KAN-187) |
### Sub-pages
| 5 | Favorites empty «هنوز علاقه‌مندی ندارید / با زدن قلب…» + «دیدن رستوران‌ها» | D | | Done (KAN-187) |
| 6 | Notifications action label + empty text | D | | Done (KAN-187) |
| 7 | Edit profile: birthday field «تاریخ تولد (اختیاری، برای کد تخفیف تولد)», «ذخیره‌ی تغییرات», saved notice | M | Birthday not in the contract → contract note 56 (KAN-187); the field stays out until the contract has it (a field that saves nothing would mislead). | Waits for the contract (note 56, D-192) |
| 8 | Settings: «نمایش» section (theme), «عمومی» (شهر with current city, زبان «فارسی») | M | Site has a cookie-notice reset under «حریم خصوصی» (X). | Done (KAN-187, D-188) |
| 9 | Promos: «ثبت کد جدید» with PromoCodeInput + «کدهای من» | M | No add-code endpoint → contract note 57 (KAN-187); codes are still applied in cart and checkout. | Waits for the contract (note 57, D-192) |
| 10 | Support (پشتیبانی): contacts, FAQ, message form | – | Present (`/support`). | Matches |
| 11 | Invite card (art, title, text, code, copy) + «چطور کار می‌کند؟» ListRows | D | | Intentional (D-192) |
| 12 | Rate app: StarPicker + text + «ثبت امتیاز», done state | D | Site sends to stores. No endpoint for app rating → contract note 58 (KAN-187). | Waits for the contract (note 58, D-192) |
| 13 | Addresses open as a sheet from the account menu (no page) | X | Keep the `/addresses` page (deep link, back rule); the menu item opens it. | Intentional (D-192) |

**Account: 12 gaps.**

## 8. Info pages
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | About = «درباره ما و قوانین»: logo + version, text, rows (قوانین، حریم خصوصی، سیاست کوکی، شبکه‌های اجتماعی، ثبت‌نام رستوران، همکاری با پیک) with icons | D | Site: «درباره‌ی دکون» with three text links. KAN-189: built (rows are links). | Done (KAN-189) |
| 2 | Contact = «ارتباط با ما» (design `social`): intro, «راه‌های ارتباطی» ContactRows, «شبکه‌های اجتماعی» SocialCards | D | Site splits it: `/support` (contacts + FAQ + form) and `/socials`. KAN-189: `/support` now has the design's intro, «راه‌های ارتباطی» and «شبکه‌های اجتماعی»; `/socials` stays as the SEO page. | Done (KAN-189; `/socials` kept, D-192) |
| 3 | Legal pages render items as FaqItem accordions | D | Site renders server content body. Keep server content; render sections as accordions when the body has headings. KAN-189: done (the heading holds the toggle). | Done (KAN-189) |
| 4 | Legal «سیاست کوکی» page | M | | Done (KAN-183) |
| 5 | Install and FAQ are home sections, no own pages | X | Keep `/install` and `/faq` as SEO pages; header/footer links go to the home anchors as in the design. | Intentional (D-192) |
| 6 | Apply restaurant/courier: TopBar, intro text, fields, done card | – | Present; wording close. | Matches |
| 7 | Login: logo above role switch; demo box (dev flag only) | D | Logo missing on site. KAN-189: logo added. | Done (KAN-189) |

**Info pages: 6 gaps.**

## 9. Error pages
| 1 | ErrorPage kinds offline/401/403/404/500/503/504 | – | Present. Design-only «صفحه‌های خطا» preview list in Settings is not built (design review aid). | Matches |

**Errors: 0 gaps** (the preview list is a design aid, not a feature).

## 10. Panel (`PanelApp` embedded)
| # | Item | Type | Note | Status |
|---|------|------|------|--------|
| 1 | Panel dark toggle (`dark/onDark`) | M | Follows D-188. Built in KAN-190: a moon/sun switch in `PanelHeader`, and the shared account screen's dark switch is no longer hidden on the site. | Done (KAN-190, D-188) |
| 2 | Link back to the customer site (`on-site`) | D | Site panel header has the logo link only. Built in KAN-190: «سایت دکون» link in `PanelHeader`. | Done (KAN-190) |
| 3 | Screen-level parity of the panel screens | – | Reuses `src/panel` (restaurant app, already audited in KAN-50..54); not re-audited here. | Not re-audited |

**Panel: 2 gaps.**

## Totals
| Area | Gaps |
|------|------|
| Shell (header, footer, global) | 25 |
| Cookie | 6 |
| Home | 8 |
| Browse/restaurant | 7 |
| Cart/checkout | 12 |
| Orders | 5 |
| Account | 12 |
| Info pages | 6 |
| Errors | 0 |
| Panel | 2 |
| **Total** | **83** |

## Overrides of earlier decisions (design wins)
- D-188: the site gets the dark/light switch (footer, settings, panel); overrides KAN-129 "light only".
- D-189: cookie banner with «قبول همه / فقط ضروری / تنظیمات» and a settings dialog; overrides D-160's single button.
- D-190: header contents (city picker, inline search, cart, «ورود / ثبت‌نام», name button to the account page,
  no account dropdown) and nav anchors to home sections.

## Plan (Jira epic KAN-180 «Site parity with design»), in dependency order
| Order | Task | Area | Audit sections |
|-------|------|------|----------------|
| 1 | KAN-181 | Shell: header | §1 #1–12 |
| 2 | KAN-182 | Shell: footer, scroll-to-top, dark switch | §1 #13–25 |
| 3 | KAN-183 | Cookie banner, settings dialog, cookie policy | §2, §8 #4 |
| 4 | KAN-184 | Home | §3 |
| 5 | KAN-185 | Browse/restaurant | §4 |
| 6 | KAN-186 | Cart/checkout | §5 |
| 7 | KAN-187 | Account | §7 |
| 8 | KAN-188 | Orders | §6 |
| 9 | KAN-189 | Info pages | §8 |
| 10 | KAN-190 | Panel | §10 |
