# دکون — یادداشت هماهنگی فرانت ← بک‌اند

> تاریخ: ۲۰ دسامبر ۲۰۲۶ (۲۹ آذر ۱۴۰۵)، بخش ۲-د: ۲۲ دسامبر · وضعیت کد: `origin/main` @ `f2f9d6c` (PR #237)
> برای: توسعه‌دهنده‌ی بک‌اند · از طرف: فرانت (هر پنج کلاینت)
> این فایل خلاصه است؛ **منبع حقیقت** همان فایل‌هایی است که در هر بخش لینک شده‌اند. هر جا این فایل با آن‌ها فرق داشت، آن‌ها درست‌اند.

---

## ۰. خلاصه در یک نگاه

- سمت فرانت **همه‌ی اپیک‌ها مرج شده** و CI روی آخرین main کاملاً سبز است (lint، typecheck، unit، E2E هر پنج کلاینت، Lighthouse، k6 روی mock، سه APK اندروید).
- همه‌ی کلاینت‌ها فعلاً فقط با **mock (MSW)** آزمایش شده‌اند. هیچ‌چیز هنوز روی سرور واقعی اجرا نشده.
- این هفته یک **تغییر مدل بزرگ** (اپیک KAN-249) آمد: **روش تحویل + کمیسیون/بدهی + تیکت پشتیبانی**، که هر چهار قرارداد API را عوض کرد. قواعد تازه‌ی «پیدا نشدن پیک و نجات سفارش پیک رستوران» هم در بخش ۲-د آمده. اگر فقط یک بخش را می‌خوانی، بخش ۲ را بخوان.
- **پنل مدیریت** (اپ پنجم) هم این هفته کامل شد و قرارداد خودش را دارد: `contract/dokoon-admin-openapi.yaml` (~۲۲۰۰ خط جدید).

### کلاینت‌ها و قراردادها

| کلاینت | دامنه / بسته | قرارداد | نشست |
|---|---|---|---|
| اپ مشتری (PWA + اندروید) | `loghmechiapp.ir` | `contract/dokoon-openapi.yaml` | توکن (access + refresh) |
| سایت مشتری (وب) | `loghmechiapp.ir` | همان `contract/dokoon-openapi.yaml` | **کوکی** HttpOnly + CSRF |
| پنل/اپ رستوران | `panel.loghmechiapp.ir` · `ir.loghmechiapp.restaurant` | `restaurant/dokoon-restaurant-openapi.yaml` | وب: کوکی · اندروید: توکن |
| اپ پیک | `courier.loghmechiapp.ir` | `courier/dokoon-courier-openapi.yaml` | وب: کوکی · اندروید: توکن |
| پنل مدیریت (فقط وب) | `admin.loghmechiapp.ir` (پیشنهادی) | `contract/dokoon-admin-openapi.yaml` | **فقط کوکی** `dk_admin_session` |

اسناد کمکی:
- `docs/contract-notes.md` — همه‌ی پیشنهادهای قرارداد با شماره؛ **این هفته شماره‌های ۶۲ تا ۹۷ اضافه شد**.
- `.cloud/decisions.md` — تصمیم‌ها؛ **این هفته D-203 تا D-252**.
- `contract/finance-examples.json` — ردیف‌های مرجع مالی (بخش ۲-ب).
- `docs/dokoon-backend-brief.md` — راهنمای کلی بک‌اند (۱۷ دسامبر به‌روز شد).
- `docs/release-checklist-*.md` — ردیف‌هایی که «⛔ بک‌اند» خورده‌اند = کار تو برای انتشار.

---

## ۱. قاعده‌های کلی که برای همه‌ی مسیرها برقرار است

1. **همه‌ی اعداد مالی فقط در سرور حساب می‌شوند.** هیچ کلاینتی (اپ، سایت، پنل رستوران، پنل ادمین) فرمول ندارد؛ فقط عدد سرور را با فرمت فارسی نشان می‌دهد. پول = عدد صحیح تومان.
2. **هر مقدار متغیر از پنل ادمین می‌آید (D-221).** شماره‌ی پشتیبانی، ساعت‌ها، نرخ کمیسیون، سقف بدهی، هزینه‌ها، مهلت‌ها، دلیل‌های تیکت، FAQ، محدودیت آپلود. کلاینت مقدار پیش‌فرض ندارد؛ اگر فیلد نیاید، حالت جایگزین نشان می‌دهد (مثلاً بدون شماره ← فقط تیکت). یعنی این‌ها باید در DB باشند و با API برسند، نه در کد.
3. **دکمه‌ها از سرور:** در سفارش‌ها `allowedActions[]` و در مغایرت‌ها `actions[]`. کلاینت حدس نمی‌زند؛ گذر غیرمجاز = `409 INVALID_TRANSITION`.
4. **ماسک در سرور:** موبایل مشتری، شبا، آدرس، کارت (فقط بانک + شماره‌ی ماسک‌شده). در پاسخ و در داده‌ی خروجی اکسل.
5. **Idempotency-Key** روی هر نوشتن مالی، هر گذر وضعیت سفارش، هر تیکت، و هر اقدام پرخطر ادمین. کلید تکراری = همان نتیجه‌ی اول.
6. **خطاها:** `{code, message, details}`. `401` در **همه‌ی** کلاینت‌ها یعنی «نشست تمام شد» و کاربر را به ورود می‌برد؛ پس برای «رمز اشتباه در دیالوگ تأیید» هرگز ۴۰۱ نده (بخش ۴).
7. **CSRF یکسان برای همه‌ی کلاینت‌های کوکی‌دار (D-193):** کوکی خواندنی `lc_csrf` ← هدر `X-CSRF-Token` روی هر درخواست نوشتنی + بررسی Origin. `GET /csrf` و `X-XSRF-TOKEN` کنار رفته‌اند. سایت هدر `X-Loghmechi-Client: site-web` هم می‌فرستد.
8. **CORS اندروید:** WebView هر سه اپ اندروید از Origin **`https://localhost`** درخواست می‌فرستد؛ این Origin را کنار دامنه‌های وب برای REST و WebSocket بپذیر.

---

## ۲. تغییر بزرگ این هفته: اپیک KAN-249 (روش تحویل، کمیسیون، پشتیبانی)

### ۲-الف. روش تحویل (D-207، D-208، D-213، D-214 · یادداشت ۶۲، ۶۴، ۶۵، ۷۳)

**مدل:**
- هر رستوران دقیقاً یک نوع پیک دارد: `deliveryProvider = RESTAURANT | LOGHMECHI | null`.
- مشتری همیشه دو گزینه می‌بیند: `fulfillmentType = DELIVERY` (با همان پیک رستوران) یا `PICKUP` (مراجعه‌ی حضوری). مشتری بین دو پیک انتخاب نمی‌کند.
- روی **هر سفارش snapshot** ذخیره می‌شود: `fulfillmentType`، `deliveryProvider` (در PICKUP = `null`)، `deliveryFee` (در PICKUP = ۰). تغییر تنظیم رستوران فقط سفارش‌های جدید را عوض می‌کند. همه‌جا (پنل‌ها، اکسل، گزارش‌ها) روش **از خود سفارش** خوانده می‌شود.
- [پیش‌فرض] رستوران‌های موجود ← `LOGHMECHI`. رستوران جدید در ثبت‌نام باید انتخاب کند. `null` ← فقط PICKUP فعال.
- **«ارائه‌دهندگان ارسال» (KAN-231) حذف شد (D-213).** پیک دکون ناوگان خود دکون است؛ شرکت ثالث نداریم.

**پیک رستوران (D-214):** `ownCourierRadiusKm` (شعاع از پین رستوران) + `ownCourierFee` (ثابت)؛ رستوران‌دار تعیین می‌کند، سقفشان `ownCourierLimits` از ادمین. فاصله را سرور می‌سنجد؛ خارج از شعاع ← DELIVERY غیرفعال با پیام «خارج از محدودهٔ ارسال این رستوران»، PICKUP فعال می‌ماند.

**مراحل هر روش (سرور تعیین می‌کند):**

| روش | مراحل | گذرهای رستوران |
|---|---|---|
| پیک دکون | ثبت ← تأیید ← آماده‌سازی ← آماده‌ی تحویل به پیک ← در مسیر ← تحویل | مثل قبل (`ready`، `handover`) |
| پیک رستوران | ثبت ← تأیید ← آماده‌سازی ← در مسیر ← تحویل | **جدید:** `POST /r/orders/{id}/ship` و `POST /r/orders/{id}/deliver` |
| حضوری | ثبت ← تأیید ← آماده‌سازی ← آماده‌ی تحویل ← تحویل مشتری شد | `ready` بعد `deliver` |

**تغییرات قرارداد مشتری** (`contract/dokoon-openapi.yaml`):
- `OrderDraft.fulfillmentType` (نیامد = DELIVERY)، `addressId` فقط در DELIVERY اجباری، `recipient.name + phone` در هر دو، `quoteId`.
- `Quote` ← `fulfillmentOptions` (هر دو گزینه با `available` و دلیل)، `pickup`، `quoteId`.
- `POST /orders` ← `409 FULFILLMENT_CHANGED` (با `details.quote` تازه، وقتی روش/هزینه/دسترس‌پذیری بین پیش‌فاکتور و ثبت عوض شده) · `422 OUT_OF_DELIVERY_RANGE | DELIVERY_UNAVAILABLE | CASH_NOT_ALLOWED`.
- `RestaurantCard` ← `deliveryProvider`، `deliveryAvailable`، `pickupAvailable`.
- `Order` ← `fulfillmentType`، `deliveryProvider`، **`stages[]` (جای `step`؛ `step` منسوخ است)**، `pickup`، `urgentCallUntil`؛ `courier` فقط در LOGHMECHI.
- سفارش مجدد تنظیمات **فعلی** رستوران را می‌خواند.
- اعلان `target.screen = order` («سفارش شما آمادهٔ تحویل است» برای PICKUP) صفحه‌ی پیگیری را باز می‌کند.

**تغییرات قرارداد رستوران** (`restaurant/dokoon-restaurant-openapi.yaml`):
- `RestaurantSettings` و `RegistrationRequest` ← `deliveryProvider` (در ثبت‌نام اجباری)، `ownCourierFee`، `ownCourierRadiusKm`، `ownCourierLimits` (فقط‌خواندنی). `PUT /r/settings` ← `422` برای هزینه/شعاع خالی یا بالای سقف؛ تغییر audit می‌شود.
- سفارش ← `fulfillmentType`، `deliveryProvider`، `deliveryFee`، `allowedActions[]`، `recipient`، `grossTotal`، `finance`، `urgentCallUntil`. فیلتر لیست `fulfillmentType`. دلیل‌های رد با `appliesTo`.
- **شماره‌ی مشتری (D-211):** `Order.recipient {name, phone, phoneFull, address, lat, lng}`. `phoneFull = true` و شماره‌ی کامل **فقط** در DELIVERY + RESTAURANT، از پذیرش تا تحویل/لغو. بقیه‌ی زمان‌ها و روش‌ها ماسک. هرگز شماره‌ی کامل در اکسل نه. `customerPhoneMasked` منسوخ. `call_customer` فقط همان موقع در `allowedActions`؛ `call_courier` فقط در LOGHMECHI.

**تغییرات قرارداد پیک** (`courier/dokoon-courier-openapi.yaml`):
- اپ پیک **فقط** `DELIVERY` + `LOGHMECHI` می‌بیند و **فیلتر سمت سرور است** (اپ هیچ کد فیلتری ندارد): `/c/offers`، `/c/orders/active`، رویدادهای `order.*`/`offer.*`، `/c/orders/history`، و جمع‌های `/c/earnings` و `/c/settlements`.
- `HistoryItem` حالا تایپ دارد: `id, no, rest, toArea, deliveredAt, km, earn, cash, cashCollected`.
- ⚠️ نام‌گذاری: `ActiveOrder.stage = pickup` (پیک غذا را از رستوران می‌گیرد) **ربطی به** `PICKUP` (مشتری خودش می‌آید) ندارد.

### ۲-ب. کمیسیون، نقد و بدهی رستوران (D-209، D-210، D-215 تا D-219 · یادداشت ۶۳)

**فرمول (فقط در سرور، در یک ماژول مالی مشترک):**
```
grossTotal      = itemsTotal − restaurantDiscount + deliveryFee
commission      = floor(grossTotal × commissionRate)        // پیش‌فرض ۱۲٪، روی کل مبلغ شامل ارسال، هر سه روش
customerPays    = grossTotal − loghmechiDiscount
restaurantShare = grossTotal − commission − loghmechiCourierFee
restaurantDue   = restaurantShare − cashReceivedByRestaurant
```
- `commissionRate` و `commission` **روی سفارش هنگام ثبت ذخیره می‌شوند**؛ تغییر نرخ سفارش قدیمی را عوض نمی‌کند. پیش‌فرض سراسری + استثنای هر رستوران فقط توسط ادمین.
- کمیسیون به مبلغ مشتری اضافه نمی‌شود و **هرگز در قرارداد مشتری نمی‌آید**.
- `loghmechiCourierFee` = همان هزینه‌ی ارسالی که از مشتری گرفته شده (همه‌اش مال دکون)؛ کد تخفیف دکون آن را کم نمی‌کند (D-216).
- **ردیف‌های مرجع با عدد دقیق:** `contract/finance-examples.json` (تست: `scripts/finance-examples.test.ts`). خروجی ماژول مالی‌ات باید همین اعداد را بدهد.

**نقد:**
- پیک دکون ← نقد دست پیک دکون است؛ `restaurantDue` مثبت = طلب رستوران.
- پیک رستوران و حضوری ← نقد دست رستوران است؛ کمیسیون (و باقی سهم دکون) **بدهی رستوران** می‌شود، در دفتر تسویه ثبت و از تسویه‌ی بعد کم می‌شود؛ اگر کافی نبود مانده به دوره‌ی بعد. خالص منفی = «بدهکار» بدون دکمه‌ی واریز.
- ثبت مالی idempotent (کلید یکتا روی سفارش + نوع سند)؛ لغو کامل = سند معکوس، بدون حذف.
- این‌ها جای D-26 و D-94 قدیمی را گرفته‌اند. ⚠️ **درآمد و تسویه‌ی نقدی خودِ پیک دکون هنوز تصمیم‌نشده است** — فرمولی برایش نساز؛ اپ پیک فقط عدد سرور را نشان می‌دهد.

**بازگشت وجه:**
- آنلاین: فقط به **همان کارت** با همان مرجع درگاه؛ کامل یا جزئی. هیچ فیلد کارت/شبای دیگر نیست.
- جزئی (D-217): `commission = floor((grossTotal − refunded) × rate)`؛ سند قبلی معکوس + سند تازه. ادمین `payer` را انتخاب می‌کند: `RESTAURANT` یا `LOGHMECHI`. رستوران ردیف «اصلاح بازگشت وجه» (`REFUND_ADJUSTMENT`) می‌بیند.
- سفارش **نقدی** (D-218): بدون کارت/شبا/کیف‌پول؛ مشتری یک **کد تخفیف شخصی یک‌بارمصرف** به همان مبلغ می‌گیرد (۹۰ روز، همه‌ی رستوران‌ها) ← `Promo.kind = personal_refund` (+ `amount`، `refundOrderId`، `ticketId`)، `Order.refundCode`، `totals.refunded`.

**سقف بدهی (D-219):**
- تنظیم ادمین (پیش‌فرض سراسری + استثنای هر رستوران). مقدار اولیه‌ی ۳٬۰۰۰٬۰۰۰ تومان **فقط در داده‌ی سرور**.
- در ۸۰٪ (`debtWarnPercent`) ← هشدار در صفحه‌ی مالی + اعلان درون‌اپ.
- در سقف ← سرور **پرداخت نقدی سفارش‌های جدید** آن رستوران را خاموش می‌کند (`cashEnabled=false` + `cashDisabledReason`) تا بدهی با تهاتر یا پرداخت آنلاین زیر سقف برود. رستوران تعلیق نمی‌شود.

**مسیرها/فیلدهای جدید رستوران:**
- `Order.finance`: `itemsTotal, restaurantDiscount, loghmechiDiscount, deliveryFee, grossTotal, customerPays, commissionRate, commission, loghmechiCourierFee, restaurantShare, cashReceivedByRestaurant, restaurantDue, adjustments[]` (`REFUND_ADJUSTMENT`، `CANCEL_REVERSAL` با `payer`).
- `Settlement` ← `grossTotal, loghmechiCourierFees, cashReceivedByRestaurant, adjustments, debtCarriedIn, debtCarriedOut, net, netKind` (`note` منسوخ).
- `GET /r/debt` (`outstanding, cap, warnAt, level, cashDisabled, cashDisabledReason, lastOffsets`)، `POST /r/debt/payment {amount}` ← redirect درگاه، رویداد زنده‌ی `debt.updated`.
- **callback پرداخت بدهی (یادداشت ۷۶):** وب ← `https://panel.loghmechiapp.ir/reports?debtPay=ok|fail|cancel` · اندروید ← `ir.loghmechiapp.restaurant://reports?debtPay=ok|fail|cancel`. پنل این را فقط اشاره می‌داند و دوباره `GET /r/debt` را می‌خواند.

### ۲-ج. پشتیبانی: تیکت + تماس برای سه نقش (D-212، D-220، D-222 · یادداشت ۶۶، ۷۳، ۷۴، ۷۶)

- تیکت گفت‌وگویی با وضعیت‌های `SUBMITTED` / `IN_REVIEW` / `ANSWERED`. پیام تازه‌ی کاربر بعد از پاسخ ← دوباره `IN_REVIEW`. اولویت `ACTIVE_ORDER | NORMAL` را **سرور** تعیین می‌کند. بستن = بایگانی داخلی. چت زنده در نسخه‌ی ۱ نیست.
- سرور اعمال می‌کند: مالکیت تیکت و عکس (تیکت دیگری = `404`)، نوع/حجم فایل، متن ساده (ضد XSS)، محدودیت نرخ (`429 RATE_LIMITED` + `retryAfterSec`)، `Idempotency-Key` روی نوشتن‌ها. عکس با `POST /uploads` و `purpose=ticket`.
- هر پاسخ اعلان دارد (`target {screen: ticket, id}`) + رویداد زنده‌ی `ticket.answered`.

| نقش | مسیرها |
|---|---|
| مشتری | `GET /support/info` (تنظیمات + FAQ + شبکه‌ها؛ با توکن `activeOrder` هم)، `GET /support/reasons`، `GET|POST /support/tickets`، `GET /support/tickets/{id}`، `POST /support/tickets/{id}/messages` |
| رستوران | `GET /r/support/settings` (+ `restaurantPriorityPhone`)، `/r/support/reasons`، `/r/support/tickets…`، `GET /r/faq` |
| پیک | `/c/support/settings`، `/c/support/reasons`، `/c/support/tickets…`، **جدید:** `GET /c/faq` ← `[{q, a}]` |

- `SupportSettings {phone|null, restaurantPriorityPhone|null, workingHours|null (days, ranges, holidays), isOpenNow, nextOpenAt, activeOrderGraceMinutes, attachments {maxCount, maxBytes, types}}`. شماره خالی ← دکمه‌ی تماس پنهان. [پیش‌فرض‌ها، از تنظیمات ادمین]: مهلت تماس فوری ۱۵ دقیقه، عکس حداکثر ۳ × ۵MB، JPG/PNG/WebP.
- **`urgentCallUntil`** (مشتری، رستوران، پیک؛ `date-time | null`): سفارش باز = آینده‌ی دور (`9999-12-31T23:59:59Z`)، بعد از تحویل/لغو = زمان پایان + `activeOrderGraceMinutes`، `null` = پنهان. پاسخ `deliver` پیک هم همین فیلد را دارد (چون `/c/orders/active` بعد از تحویل `204` می‌دهد).

**🗑️ حذف‌شده‌ها — این مسیرها را پیاده نکن / بردار:**
- `POST /orders/{id}/report` (مشتری) ← جایش تیکت با `orderId`.
- `POST /support/messages` (مشتری و سایت) ← تیکت (دلیل `other` برای بازخورد «امتیاز به دکون»).
- `POST /r/support/messages` (رستوران) ← تیکت.

---

### ۲-د. جدید (۲۲ دسامبر): پیدا نشدن پیک و نجات سفارش پیک رستوران (D-245 تا D-251 · یادداشت ۹۳ تا ۹۷)

> قرارداد YAML چهار فایل به‌روز شده (KAN-273، D-252، یادداشت ۹۸) و فرانت هر پنج اپ را روی آن ساخته (KAN-274 تا KAN-279)؛ منطق همه‌اش سمت سرور است. همه‌ی تصمیم‌های D-245 تا D-251 تأیید مالک را دارند.
>
> **mock مرجع و E2E:** مشتری `localStorage dk-mock-dispatch` = `found` | `not-found` (`src/mocks/handlers.ts`، `e2e/no-courier.spec.ts`)؛ رستوران `src/panel/mocks/handlers.ts` + `db.ts` (سفارش تازه با روش لحظه‌ی خودش) و `e2e-panel/dispatch.spec.ts`؛ ادمین `src/admin/mocks`. هر شکل پاسخ را از همین‌ها و آزمون‌های `dispatch.test.ts` بخوان.

**جست‌وجوی موجی پیک دکون (D-245):**
- شروع جست‌وجو: وقتی رستوران «آماده» را بزند یا `readyAt − ۴ دقیقه` (`readyAt` = پذیرش + `prepMinutes`)، هر کدام زودتر — تا پیک هم‌زمان با آماده شدن غذا برسد.
- موج ۱: پیک‌های آنلاین و آزاد تا ۳ کیلومتر، ۶۰ ثانیه ← موج ۲: تا ۶ کیلومتر، ۶۰ ثانیه ← موج ۳: کل شهر، ۶۰ ثانیه ← بعد هر ۶۰ ثانیه دوباره کل شهر.
- `Offer.expiresAt` = پایان موج. همه‌ی عددها از `GET|PUT /admin/settings/dispatch`. پایان موج ۳ = «پیک پیدا نشد» در سفارش‌های زنده‌ی ادمین.

**مشتری (D-246):** `Order.dispatch {state: SEARCHING|FOUND|NOT_FOUND, startedAt, options}`. بعد از موج ۳ بدون پیک، سه گزینه با `POST /orders/{id}/no-courier-choice {choice}`:
- `WAIT` — جست‌وجو ادامه دارد (ادمین هم می‌تواند دستی پیک بدهد).
- `PICKUP` — سفارش حضوری می‌شود و **هزینه‌ی ارسال برمی‌گردد** (آنلاین به همان کارت؛ نقدی مبلغ کمتر). رستوران `order.updated` می‌گیرد.
- `CANCEL` — بازگشت کامل وجه.
- اگر هم‌زمان پیک پیدا شد ← `409 COURIER_FOUND`.

**رستوران با پیک خودش:**
- کلید موقت «پیک خودم امروز در دسترس نیست» (`PUT /r/courier-availability`)، تا نیمه‌شب تهران. سفارش‌های جدید: اگر `fallbackToLoghmechi` روشن ← پیک دکون با هزینه‌ی دکون؛ وگرنه فقط حضوری.
- نجات سفارش ثبت‌شده: `request_loghmechi_courier` در `allowedActions` (قبل از «در مسیر») ← `POST /r/orders/{id}/loghmechi-courier/quote` ← تأیید رستوران با `POST /r/orders/{id}/loghmechi-courier`. مبلغ مشتری عوض نمی‌شود؛ **تفاوت هزینه‌ی پیک دکون را رستوران می‌دهد** (سند `COURIER_RESCUE_DIFF` در دفتر بدهی). `providerChange` روی سفارش ثبت و audit می‌شود، بعد جست‌وجوی موجی از موج ۱.
- قوانین همکاری (`/content/partner-terms`، با نسخه) را رستوران در ثبت‌نام و با هر نسخه‌ی تازه می‌پذیرد (`POST /r/terms/accept`)؛ زمان و نسخه‌ی پذیرش ثبت شود.
- لغو به تقصیر رستوران (D-251): کارمزد درگاه (`GATEWAY_FEE`) و هزینه‌ی لغو (`FAULT_CANCEL_FEE`) بدهی رستوران می‌شود؛ دلیل‌های رد/لغو ویژگی `fault` می‌گیرند. هزینه‌ی لغو به‌طور پیش‌فرض برابر نرخ کمیسیون است (یعنی کمیسیون لغو به تقصیر رستوران برنمی‌گردد). در سفارش پیک دکون که پیک پیدا نشد (تقصیر رستوران نیست) اگر مشتری لغو کند، رستوران سهمش را می‌گیرد و هزینه با دکون است (D-247). **استثنا (D-269):** لغو بعد از نجات ناموفق دیگر تقصیر رستوران نیست؛ نه `COURIER_RESCUE_DIFF` می‌ماند، نه `GATEWAY_FEE` و `FAULT_CANCEL_FEE` ثبت می‌شود، و کل پول مشتری با هزینه‌ی ارسال برمی‌گردد.

## ۳. پنل مدیریت — قرارداد کاملاً جدید

فایل: `contract/dokoon-admin-openapi.yaml` · قواعد هر مسیر: `docs/contract-notes.md` **۶۷ تا ۹۲** · تصمیم‌ها: D-195..D-199، D-203..D-206، D-223..D-244 · نقشه‌ی راه: `ROADMAP-ADMIN.md`.
⚠️ مسیرهایی که در یادداشت‌ها «proposal» نوشته شده‌اند پیشنهاد فرانت‌اند؛ اگر شکلشان را عوض کردی خبر بده تا کلاینت را هم عوض کنیم. فیلدها مهم‌ترند تا اسم مسیر.

### ۳-الف. نشست و دسترسی
- **فقط کوکی:** `dk_admin_session` (HttpOnly، Secure، SameSite) + `lc_csrf` ← `X-CSRF-Token`. هیچ توکنی در storage نیست. بیکاری ۱۵ دقیقه ← نشست تمام.
- ورود: موبایل (`09…`) یا ایمیل ← رمز ← کد پیامکی. قفل بعد از ۵ خطا (`423`). بدون Authenticator (D-195). «تغییر رمز» ← خروج از دستگاه‌های دیگر.
- ادمین تازه: پنل هرگز رمز نمی‌سازد؛ سرور پیامک «تعیین رمز» می‌فرستد.
- دو نقش: `super` و `city`. **محدودسازی شهر کار سرور است** (سفارش، تیکت، بدهی، اکسل، داشبورد…)؛ بیرون از شهر ← `403/404`. پنل فقط آینه است. مسیرهای `x-city-scoped` و `x-roles` در قرارداد علامت خورده‌اند.

### ۳-ب. اقدام پرخطر (D-223 · یادداشت ۶۸)
هر فرمانی که پول، حساب یا دسترسی را عوض می‌کند:
- بدنه‌ی `RiskConfirm`: `reason` (trim شده، **۱۰ تا ۵۰۰** نویسه) + `password`.
- `Idempotency-Key` (یک UUID برای هر بار باز شدن دیالوگ).
- رمز اشتباه = **`400 CONFIRM_PASSWORD_INVALID`** (جزو ۵ خطای قفل، بعد `423 LOCKED`) — **هرگز ۴۰۱**.
- همروندی: `409 CONFLICT` / `412` وقتی شیء بعد از خواندن عوض شده.
- موفقیت ← سرور `AuditEntry` می‌نویسد (چه کسی، کی، قبل/بعد ماسک‌شده، IP، دلیل).

### ۳-ج. فهرست بخش‌ها و مسیرها

| بخش | تسک / یادداشت | مسیرهای اصلی |
|---|---|---|
| لاگ فعالیت و اکسل | KAN-215 / ۷۰ | `GET /admin/audit` (فقط super)؛ خروجی اکسل: سرور ردیف‌های ماسک‌شده و شهری می‌دهد و **خود export audit می‌شود** |
| داشبورد | KAN-216 / ۷۱ | `GET /admin/dashboard` (کاشی‌های امروز، سفارش در هر ساعت تهران، هشدارها) |
| سفارش‌های زنده | KAN-217 / ۷۲ | `GET /admin/orders/live` (`stageSince`) + `wss://…/admin/orders/live/stream`؛ بدون WS، polling هر ۱۵ ثانیه. سن سفارش با **ساعت سرور** |
| همه‌ی سفارش‌ها | KAN-218 / ۷۵ | `GET /admin/orders` (`q` = شماره سفارش یا موبایل، نرمال‌سازی ارقام در سرور؛ فیلتر روش تحویل) |
| جزئیات سفارش | KAN-219 / ۷۷ | `GET /admin/orders/{id}` (timeline فقط مراحل همان روش، پول، لغو، تعیین پیک فقط LOGHMECHI، لاگ تماس) |
| پرداخت‌ها | KAN-220 / ۸۲ | `GET /admin/payments` (`view`، `mismatch`، `q`)، `GET /admin/payments/{id}`، استعلام درگاه. هفت حالت پرداخت؛ **کارت‌به‌کارت نداریم** |
| بازپرداخت | KAN-221 / ۸۴ | `POST /admin/orders/{id}/refunds` و برای پرداخت بی‌سفارش `POST /admin/payments/{id}/refunds`؛ `409 REFUND_EXCEEDS` |
| مغایرت‌ها | KAN-222 / ۸۶ | همان `GET /admin/payments?mismatch=CHARGED_WITHOUT_ORDER|VERIFIED_WITHOUT_SETTLEMENT|DUPLICATE`؛ دکمه‌ها از `actions` سرور |
| رستوران‌ها/پیک‌ها/مشتری‌ها | KAN-223..227 | پروفایل‌ها، `GET|PUT /admin/restaurants/{id}/delivery` (تغییر نوع پیک = پرخطر، فقط سفارش‌های جدید)، درخواست‌های ثبت‌نام با **URL امضاشده‌ی کوتاه‌مدت** برای مدارک، مسدودسازی مشتری، صف تغییر شبا و صف عکس غذا |
| تسویه‌ها | KAN-228 / ۷۸ | `GET /admin/settlements?kind&status&q`، `POST /admin/settlements/{id}/copy` (`SHEBA|HOLDER|AMOUNT`؛ audit می‌شود و مقدار کامل را برمی‌گرداند)، پرداخت پرخطر |
| مالی | KAN-229 / ۷۹ | `GET|PUT /admin/settings/finance` (+ `courierFeeTiers` فقط LOGHMECHI، `debtWarnPercent`، `ownCourierLimits`)، `GET /admin/finance-overrides`، `PUT /admin/restaurants/{id}/finance-overrides`، `GET /admin/reports/commission`، `GET /admin/restaurant-debts` |
| درگاه‌ها | KAN-230 / ۸۰ | `GET|POST /admin/gateways`، `PUT …/{id}`، `POST …/{id}/test|status|default|archive`. درگاه جدید همیشه TEST؛ فعال‌سازی فقط بعد از تست موفق؛ همیشه یک پیش‌فرض فعال. **`merchantId` و `secret` فقط‌نوشتنی، هرگز در پاسخ** |
| بنرها | KAN-232 / ۸۱ | `GET|POST /admin/banners`، `PUT …/{id}`، `POST …/{id}/status` (`409` برای بنر تمام‌شده)، `POST /admin/uploads/banner-image` (نوع را از بایت‌ها چک کن)، `GET /admin/banner-destinations`. وضعیت بنر ذخیره نمی‌شود؛ از فعال/غیرفعال + بازه (تهران، روز پایان شامل) ساخته می‌شود |
| کدهای تخفیف | KAN-233 / ۸۳ | `GET|POST /admin/discount-codes` (`kind = CAMPAIGN | PERSONAL_REFUND`؛ `409 CODE_TAKEN`)، `POST /admin/discount-codes/preview` (**سرور** سهم‌ها را برای سفارش نمونه حساب می‌کند)، گزارش مصرف |
| صندوق تیکت | KAN-234 / ۸۷ | `GET /admin/support/tickets` (+ `{id}`، `messages`، `notes`، `archive`)، `GET /admin/support/reasons`. مرتب‌سازی (اول `cancel_request` پاسخ‌داده‌نشده، D-269؛ بعد سفارش در جریان)، فیلتر و صفحه‌بندی کار سرور |
| تنظیمات پشتیبانی | KAN-244 / ۸۸ | `GET /admin/support/settings` (هر دو نقش، ادمین شهر فقط شهر خودش)، `PUT` فقط super + `RiskConfirm` |
| شهرها و محدوده‌ها | KAN-235 / ۸۹ | `GET|POST /admin/city-settings`، `PUT …/{id}`. محدوده = دایره ۱ تا ۱۰۰ کیلومتر؛ شهر جدید همیشه غیرفعال؛ فعال‌سازی نیاز به محدوده + حداقل یک روز کاری؛ `409 CITY_EXISTS` |
| ادمین‌ها | KAN-236 / ۹۰ | `GET|POST /admin/admins`، `POST /admin/admins/{id}/status`. هرگز رمز/hash در پاسخ؛ `cityId` فقط برای نقش city |
| تنظیمات عمومی | KAN-237 / ۹۱ | `PUT /admin/settings/order-limits` (۱ تا ۲۴۰ دقیقه)، `GET|PUT /admin/settings/general` (`settlementSheba` فقط‌نوشتنی `^IR[0-9]{24}$`، پاسخ `settlementShebaMasked`)، توقف سفارش هر شهر |

### ۳-د. اعتبارسنجی
قواعد فرم‌ها در OpenAPI (`pattern`، `maxLength`، …) نوشته شده و تست کلاینت (`src/admin/validation/contract.test.ts` و معادلش در سایت) آن‌ها را با zod مقایسه می‌کند. **سرور همه را دوباره چک کند** و کوئری‌ها پارامتریک باشند.

---

## ۴. پرداخت و callbackها

| مورد | آدرس بازگشت |
|---|---|
| سفارش — سایت | `https://loghmechiapp.ir/pay/return?order=<id>` (سایت فقط وضعیت سرور را باور می‌کند) |
| سفارش — اپ اندروید | deep link اپ مشتری (طبق `docs/dokoon-backend-brief.md` بخش ۷) |
| پرداخت بدهی رستوران | وب `https://panel.loghmechiapp.ir/reports?debtPay=ok|fail|cancel` · اندروید `ir.loghmechiapp.restaurant://reports?debtPay=ok|fail|cancel` |

- سرور حتماً verify کند، lock روی سفارش، تطبیق مبلغ، verify یک‌باره.
- `redirectUrl` درگاه از سرور می‌آید و کلاینت فقط میزبان‌های لیست سفید (`VITE_PAYMENT_HOSTS` / `SITE_PAYMENT_HOSTS`) را باز می‌کند.
- انتخاب زیبال یا زرین‌پال هنوز باز است (D-49).

---

## ۵. چیزهایی که هنوز تصمیم‌نشده‌اند (برایشان منطق نساز)

| موضوع | شماره |
|---|---|
| درگاه پرداخت نهایی (زیبال / زرین‌پال) و پشتیبانی بازپرداخت جزئی | D-49 |
| سرویس Push (FCM ممکن است مسدود باشد) | D-50 |
| کلید و شرایط نقشه (نشان / بلد) | D-51 |
| درآمد پیک دکون و تسویه‌ی نقدی پیک | باز |
| کد تخفیف ساخته‌شده از اپ رستوران | باز |
| تأیید دونفره‌ی پرداخت‌های بزرگ | باز |
| کیف پول / اعتبار هدیه | بیرون از دامنه |

تا تصمیم: فقط عدد سرور را برگردان؛ پنل بازپرداخت جزئی را فقط وقتی نشان می‌دهد که قابلیت درگاه بگوید «بله».

---

## ۶. چک‌لیست کار بک‌اند برای انتشار

این‌ها همان ردیف‌های «⛔ بک‌اند» در `docs/release-checklist-*.md` هستند:

- [ ] همه‌ی مسیرهای چهار قرارداد (به‌خصوص تغییرات بخش ۲ و همه‌ی مسیرهای ادمین بخش ۳).
- [ ] ماژول مالی مشترک که دقیقاً اعداد `contract/finance-examples.json` را بدهد.
- [ ] نشست کوکی + CSRF (`lc_csrf` / `X-CSRF-Token`) برای سایت، وب رستوران، وب پیک و ادمین.
- [ ] refresh token چرخشی برای اپ‌های اندروید (توکن‌ها در Android Keystore نگه داشته می‌شوند).
- [ ] CORS برای `https://localhost` (WebView) کنار دامنه‌های وب — REST و WebSocket.
- [ ] WebSocketها: سفارش‌های رستوران (قاب پیام و Idempotency، یادداشت ۲۳)، پیشنهادهای پیک (پذیرش **اتمیک**: اولین پیک برنده، بقیه `409`)، سفارش‌های زنده‌ی ادمین، رویدادهای `debt.updated` و `ticket.answered`.
- [ ] فیلتر سمت سرور اپ پیک (فقط DELIVERY + LOGHMECHI).
- [ ] ماسک در سرور، محدودسازی شهر ادمین، audit برای اقدام‌های پرخطر و export.
- [ ] URL امضاشده‌ی کوتاه‌مدت برای مدارک و عکس‌ها (میزبان باید در CSP `img-src` باشد).
- [ ] `GET /restaurants?q=` (جست‌وجوی متنی، یادداشت ۵۵) و `/content/cookies` (یادداشت ۵۴).
- [ ] حذف سه مسیر منسوخ (بخش ۲-ج).
- [ ] جست‌وجوی موجی پیک، گزینه‌های مشتری، کلید موقت و نجات سفارش پیک رستوران (بخش ۲-د).
- [ ] تأیید مالیاتی: کدام مبلغ‌ها درآمد مشمول مالیات دکون است (با حسابدار دکون؛ D-251).
- [ ] **Staging** با یک حساب آزمایشی و کد پیامکی ثابت برای K6 — اسکریپت‌ها آماده‌اند: `perf/backend/restaurant.js`، `perf/backend/courier.js`، `perf/admin/*`. هرگز روی production اجرا نشوند.
- [ ] آدرس API برای build: `VITE_API_BASE_URL` (اپ‌ها)، `VITE_ADMIN_API_BASE_URL` (ادمین)، `SITE_SITEMAP_API_URL` (نقشه‌ی سایت، یادداشت ۶۱). بیلد فروشگاه بدون این‌ها عمداً شکست می‌خورد.

**mock مرجع:** `perf/backend/mock-server.mjs` و `perf/backend/admin-routes.mjs` و هندلرهای MSW در `src/**/mocks` شکل دقیق پاسخ‌هایی را که کلاینت انتظار دارد نشان می‌دهند. اگر شک داشتی پاسخ باید چه شکلی باشد، آن‌ها را ببین.

---

## ۷. بعد از آماده شدن بک‌اند (کار مشترک)

1. یک staging بده؛ فرانت `VITE_API_BASE_URL` را به آن وصل می‌کند و همه‌ی مسیرها را روی سرور واقعی آزمایش می‌کند (Jira **KAN-48**).
2. اختلاف‌ها را در `docs/contract-notes.md` ثبت می‌کنیم و هر دو طرف درست می‌کنیم.
3. بعد از تصمیم مالک: درگاه واقعی (**KAN-47**)، نقشه‌ی واقعی (**KAN-46**)، Push (**KAN-49**).
4. K6 روی staging و پر کردن جدول ظرفیت در چک‌لیست‌ها.
5. انتشار — به شرط تأیید مجوز تجاری فونت یکان‌بخ.

سؤال درباره‌ی هر فیلد یا رفتاری داشتی، اول شماره‌ی یادداشت یا تصمیم را در `docs/contract-notes.md` / `.cloud/decisions.md` پیدا کن؛ اگر جواب نداد، بپرس.
