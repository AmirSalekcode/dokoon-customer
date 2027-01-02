# Contract notes from the frontend (phase 1)

Proposed changes to `contract/dokoon-openapi.yaml`, found while generating the TypeScript client.
Nothing here is implemented as an invented endpoint; the frontend works around each gap for now.

1. **Almost no `required` fields.** `RestaurantCard`, `Food`, `Order`, `User`, `City`… mark every property
   optional, so the generated types are `id?: string` everywhere and the app needs `!`/fallbacks.
   Proposal: mark ids, names, prices, `etaMin/etaMax`, `fee`, `minOrder`, `open`, `status` as required.
2. **`Order.lines` items are untyped** (`{type: object}` → `Record<string, never>`).
   Proposal: `OrderLine {foodId, title, qty, unitPrice, total, options: [{id, title, priceDelta}]}`.
   Same for `Order.recipient` and `Support.contacts`.
3. **No illustration field.** The prototype uses art ids (`dk-burger`…); the contract only has
   `imageUrl`/`coverUrl`. Mocks pass `art:dk-*` inside `imageUrl`; the `Art` component renders either.
   Proposal: keep only real image URLs in production (no change needed) — confirm with the owner.
4. **`Error.details`** is `{type: object}` without properties (typed as `Record<string, never>`).
   Proposal: `additionalProperties: true`.
5. **Guest browsing (decision D-59, approved).** Users browse without logging in; login is required only
   at checkout, orders, favorites and account. The contract's global `security: bearer` must be
   overridden with `security: [{}, {bearer: []}]` (token optional) on: `/home`, `/restaurants`,
   `/restaurants/{id}`, `/restaurants/{id}/menu`, `/foods/{id}`, `GET /foods/{id}/reviews`, `/search`,
   `/search/suggestions`, `/campaigns`, `/campaigns/{id}`, `/geo/zone-check`, `/promos` (public promos;
   personal ones when a token is sent), and `POST /checkout/quote` (price check before login).
   When a token is present the server may personalize (e.g. `isFavorite`).
6. **Payment return**: `/payments/callback/{provider}` redirects to the app with `?orderId=&result=`.
   The Android deep-link scheme / PWA return URL must be agreed (current Android scheme placeholder:
   `ir.loghmechiapp.customer://`).
7. **Shared restaurant links**: the app shares `https://<app-origin>/?restaurant=<id>` (ids must match
   `^[\w-]{1,64}$`). If the backend later serves link previews (Open Graph) or Android App Links for
   `loghmechiapp.ir`, it should use the same format.
8. **Order cancel / report lists.** `POST /orders/{id}/cancel` takes `reasonId` and `/report` takes
   `typeId`, but there is no endpoint listing them. The app uses fixed ids for now:
   cancel `mistake | too_slow | change | other`, report `missing | wrong | late | quality | other`.
   Proposal: `GET /orders/cancel-reasons` and `GET /orders/report-types` (id + Persian title), or
   enums in the contract. (The report photo uses the existing `POST /uploads` → `photoUploadIds`.)
9. **Payment callback query.** `/payments/callback/{provider}` declares no query parameters, while its
   summary says the server reads the gateway result and redirects with `?orderId=&result=`.
   Proposal: document the gateway's query params there (they differ per provider).
10. **Reorder lines.** `GET /orders/{id}/reorder` returns a `Quote`, whose lines have no option ids, so
    a reorder cannot restore chosen options (fries size, extras). Proposal: add `optionIds` to
    `Quote.lines` (and to `Order.lines`, see #2).
11. **Editing the mobile number** needs an OTP flow for the new number (e.g. `POST /me/phone/request`
    + `/verify`). Until then the app shows the number read-only.
12. **`/partner-requests` `extra` and `/uploads` body.** `extra` is declared as a bare `{type: object}`, which
    the generator turns into `Record<string, never>`; the app sends string fields there (restaurant:
    `business`, `address`; courier: `vehicle`, `area`). Proposal: `additionalProperties: {type: string}`
    or named optional fields. `POST /uploads` has no `requestBody`; the app sends `multipart/form-data`
    with one `file` field. Proposal: declare it (`multipart/form-data`, `file: string, format: binary`).
13. **Search filters and recent searches.** `GET /search` takes only `q`/`lat`/`lng`, so the shared
    FilterSheet cannot narrow search results on the server. The app filters the returned cards on the
    client (`openNow`, `hasDiscount`, `minRating`, `sort`); food-type `tags` cannot be applied because
    `RestaurantCard` has no tags, and the app tells the user. Proposal: accept the same filter params as
    `GET /restaurants` (`sort`, `openNow`, `hasDiscount`, `tags`, `minRating`) on `/search`. Also: no
    endpoint to save or clear the per-user `recent` list of `/search/suggestions`; the app keeps its own
    list per device (D-81). Proposal: `DELETE /search/recent` (and the server records `q` on `/search`
    for logged-in users). `/search` has no paging (`nextCursor`); fine for now, needed for big cities.
14. **Campaign restaurants and list totals.** `Campaign` has only `restaurantIds`, and there is no way to
    fetch several `RestaurantCard`s by id, so the campaign screen calls `GET /restaurants/{id}` once per
    participant (full `Restaurant` objects; ids that fail are skipped). Proposal: either embed
    `restaurants: RestaurantCard[]` in `GET /campaigns/{id}`, or accept `ids` on `GET /restaurants`.
    Also, `RestaurantPage` has no `total`, so the FilterSheet's «نمایش N رستوران» counts only the first
    page (≤ `limit`). Proposal: add `total: integer` to `RestaurantPage`.
15. **No minimum order (owner decision D-89, 2026-11-20).** The owner removed the minimum order: any
    amount, even a single item, can be ordered from any restaurant. The app no longer reads
    `RestaurantCard.minOrder`, `Quote.minOrder` or `Quote.belowMinBy`, and never shows a minimum.
    Proposal: remove those three fields and the `MIN_ORDER` error code from the contract, and make sure
    `POST /checkout/quote` and `POST /orders` never reject an order for being below a minimum.


## Restaurant contract (`restaurant/dokoon-restaurant-openapi.yaml`)

16. **Domains (D-90).** `servers` and the WebSocket URL still use `api.dokoon.example`; the approved
    domain is `loghmechiapp.ir` (D-52, D-255) → `https://api.loghmechiapp.ir/v1` and `wss://api.loghmechiapp.ir/v1/r/stream`.
    CORS: `https://loghmechiapp.ir`, `https://panel.loghmechiapp.ir` (admin on `admin.loghmechiapp.ir` separately).
17. **Courier call (D-100).** `Order.courier.canCall` exists but there is no way to get a number.
    Proposal: `POST /r/orders/{id}/courier-call` → `{ phone: string, expiresAt: date-time }` returning a
    short-lived Dokoon proxy number (never the courier's real number). Until it exists the panel hides
    the call button.
18. **ETA (D-93).** The server computes the customer ETA: `etaMin = prepMinutes + route minutes`,
    `etaMax = etaMin + 10`. No restaurant-side field is needed; `Order` could expose `customerEtaText`
    for the order detail if wanted.
19. **Cash settlement (D-94).** The courier hands cash to Dokoon; restaurants never hold cash.
    `netPayable = onlineSales + cashSales − commissionAmount`, commission on the whole food total.
    `Settlement.note` can then be removed or kept as free text.
20. **Multiple devices (D-96).** One manager account may be signed in on several devices at once.
    `order.created` must reach every connected device; accept/reject on an order already answered must
    return `409` with code `ALREADY_ANSWERED` so the other devices can close their alert.
21. **Uploads.** Registration documents and dish photos use the customer contract's `POST /uploads`
    (presigned). The restaurant contract should reference it (or define `/r/uploads`) so the generated
    panel client has it; dish photo limit jpeg/png/webp ≤ 5 MB (D-99).
22. **App config per app (D-106).** `GET /app/config` has one `minVersion` and one `maintenance`, but
    customer and restaurant apps ship separate versions. Proposal: `GET /app/config?app=customer|restaurant`
    (or `minVersion: {customer, restaurant}`), and let `maintenance` be per app too. Until then both apps
    read the same fields.
23. **Realtime frame and idempotency (KAN-56).** `x-realtime` names the events and payloads but not the
    frame. The panel expects one JSON text frame per event: `{"event": "order.created", "data": {…}}`.
    Order actions (`accept`, `reject`, `ready`, `handover`, `extend`) send an `Idempotency-Key` header
    (UUID v4, reused when the same action is retried after a timeout/5xx); the contract should declare it
    and the server should return the first result for a repeated key.
24. **Reject vs cancel from another device (D-96).** `POST /r/orders/{id}/reject` both rejects a `new`
    order and cancels a `prep` one. If device A accepts and device B (still showing the alert) taps
    reject, the server would *cancel* the just-accepted order. Proposal: a separate
    `POST /r/orders/{id}/cancel` for prep orders, so `reject` on an order that is no longer `new` returns
    `409 ALREADY_ANSWERED`. The mock already treats a second accept as `ALREADY_ANSWERED`.
25. **Undeclared error responses.** The mock (like a real server) returns `400` for invalid
    `prepMinutes`/`addMinutes`/`reasonId`, `PUT /r/settings` with `etaMax < etaMin`, `PATCH /r/me` with a
    short name/address, and `400`/`429` on OTP verify; these statuses should be added to the contract.
    Stream: a connection without a valid ticket is closed with code `4401`.
26. **Login for a phone without a restaurant (KAN-59).** `RestaurantAuth.status` and
    `RegistrationStatus.status` have no value for "this phone has no restaurant yet", so after the OTP the
    panel cannot tell a new manager from an approved one. Proposal: add `new` to both enums; the panel
    sends `new` (and a missing `status`) to the registration wizard, `pending`/`needs_docs`/`rejected`
    to the status page and `active` to the shift screen. Registration then runs with the token of the
    verified phone (so `POST /r/registration` and the document uploads are authenticated and bound to
    that phone) instead of `security: []`. Declare `429` on `/r/auth/otp/verify` too.
27. **Report trends (KAN-68).** `Report.deltas` are free texts («۱۲٪ بیشتر از دیروز»), so the panel cannot
    colour a stat card as better/worse without parsing words (and must not compute it, D-94/D-95).
    Proposal: `Report.trends: {revenue|orders|avgOrder|avgPrepMinutes: 'up' | 'down' | 'flat'}` where
    `up` means better for the restaurant (for prep time: faster). Until then the cards show the text
    without colour. Also declare `400 PERIOD_INVALID` on `GET /r/reports`.
28. **Sheba-change code (KAN-70).** `POST /r/me/sheba-change` needs a fresh `otpCode`, but the only way to
    get one is `POST /r/auth/otp/request {phone}`, and the panel never holds the full phone
    (`phoneMasked`). Today the manager types the mobile again. Proposal:
    `POST /r/me/sheba-change/otp` (no body, bearer auth) → `{resendAfterSec, codeLength}`, sent to the
    account's own phone; the server must reject a code that was sent to any other number.

29. **Settlement lines for accounting (KAN-75).** Restaurants download each settlement as PDF (server
    invoice) and Excel; the Excel is built in the panel from `Settlement` totals only, because the contract
    has no per-order breakdown and the panel must not compute money (D-94). Proposal:
    `GET /r/settlements/{id}/lines` → `[{orderId, no, placedAt, payment: online|cash, foodTotal,
    commissionAmount, netAmount}]` (server-computed), or `GET /r/settlements/{id}/invoice?format=xlsx`
    returning the same as a spreadsheet. The panel adds the lines as a second sheet when available.


## Courier contract (`courier/dokoon-courier-openapi.yaml`, KAN-86)

30. **Session: cookie on the web, token in the app.** The courier security checklist says «HttpOnly cookie
    on the web, Keystore on Android, never localStorage», but `/c/auth/verify` returns only `Me` and the
    contract declares bearer auth only. The client sends `X-Loghmechi-Client: courier-web | courier-android`
    on every request. Proposal: for `courier-web`, verify answers with
    `Set-Cookie: dkc_session=…; HttpOnly; Secure; SameSite=Strict; Path=/` and no token in the body (the
    server accepts the cookie on every `/c/*` call, the web client sends `credentials: 'include'`); for
    `courier-android`, the body is `Me & {accessToken}` and the app keeps it in the Keystore. Declare the
    cookie as a second security scheme (`cookieAuth`) and the header as a parameter. CSRF: SameSite=Strict
    plus the required custom header (a cross-site write then always needs a CORS preflight); CORS for
    `https://courier.loghmechiapp.ir` with credentials. Offer and order actions (`/c/offers/{id}/accept|reject`,
    `/c/orders/{id}/stage|withdraw|issue|unreachable|deliver`) send an `Idempotency-Key` (UUID v4, kept for
    a retry after a timeout/5xx, as in note 23); the server should return the first result for a repeated
    key — especially for `deliver`, so cash is never booked twice.
31. **Phone without a courier account.** `Me.status` has `pending | approved | suspended` but no value for
    "not registered" or "rejected", so after the OTP the app cannot tell whether to open registration or the
    waiting page. Proposal: add `new` (the mock returns it for demo phone `09120000001`) and `rejected` with
    a `rejectReason` (then the app shows the reason and lets the courier fix and resubmit). Also state that `POST /c/registration`,
    `GET /c/doc-types` and `POST /c/documents/{type}` run with the session of the verified phone.
32. **Refresh and logout.** There is no refresh or logout endpoint. Today the client treats any `401` on a
    signed-in call as the end of the session (e401 page → login) and «خروج» only forgets the app token —
    on the web the HttpOnly cookie cannot be removed by the page. Proposal: `POST /c/auth/refresh`
    (rotating; cookie on the web, `{refreshToken}` in the app) and `POST /c/auth/logout` (clears the
    cookie / revokes the token). The client does not call either until they are in the contract.
33. **Live offers (WebSocket).** The screen-specs say «WS offers» but the contract has no `x-realtime`.
    Proposal (same frame as note 23, one JSON text frame per event `{"event", "data"}`):
    `wss://api.loghmechiapp.ir/v1/c/stream`, authenticated by the cookie on the web and by a one-time ticket
    in the app (`POST /c/stream/ticket` → `{ticket, expiresInSec}`, as `/r/stream/ticket`). Events:
    `offer.created` (`Offer`, only to online and free couriers near the restaurant), `offer.gone`
    (`{offerId, reason: taken | expired | cancelled}`, to every courier who saw it), `order.updated`
    (`ActiveOrder`, e.g. the restaurant marked it ready) and `order.cancelled` (`{orderId, reason}`).
    The mock stream (`src/courier/mocks/stream.ts`) implements exactly these.
34. **Untyped responses.** `GET /c/orders/history`, `GET /c/earnings`, `GET /c/settlements` and
    `PUT /c/status` declare no body. The app and the mock use (see `src/courier/api/types.ts`):
    history `{items: [{id, no, rest, toArea, deliveredAt, km, earn, cash, cashCollected?}], nextCursor?}`;
    earnings `{period, total, trips, hours, avg, balance, cashHeld, loghmechiOwes?, chart: [{label, amount}]}` (all
    server-computed integers; the cash rule is undecided, so the app never computes money);
    settlements `[{id, periodStart, periodEnd, amount, status: paid | pending, paidAt?, shebaMasked}]`;
    `PUT /c/status` → `{online}`. A history detail screen also needs the items and the restaurant
    address of a past trip (`GET /c/orders/history/{id}`, or the same fields in the list); until then the
    app shows the list row's fields (KAN-99). Settlement details likewise come from the list row.
35. **Sheba change body.** `POST /c/sheba-change` has no request body. It needs `{sheba, otpCode}` and a
    way to send the fresh code to the account's own phone (same proposal as note 28:
    `POST /c/sheba-change/otp`). `Me` should also carry `nationalIdMasked`, `plate`, `shebaMasked`, `city` and
    `shebaChangePending` for «اطلاعات من» (the app must never receive the full Sheba; KAN-100 shows only
    the fields that are present). The app sends the fresh code with `POST /c/auth/otp` to the courier's own
    `Me.phone` and then `POST /c/sheba-change {sheba, otpCode}`.
36. **Support and map data.** The support page needs the city manager's call number and the FAQ, and
    calling the customer/restaurant should go through a proxy number (open decision «safe-call number»),
    but the contract has neither: proposal `GET /c/support` → `{cityManagerPhone, supportPhone, faqs:
    [{q, a}]}` and `POST /c/orders/{id}/call` → `{phone, expiresAt}` (like note 17). `ActiveOrder` has
    addresses but no coordinates, so the Neshan/Balad deep links can only search by text: add
    `restLat/restLng/custLat/custLng`. Also note `withdraw` and `issue` take a free-text `reason`; the app
    shows fixed reason lists from the prototype until a `GET /c/reasons` exists.
37. **Error body and undeclared statuses.** The courier contract has no error schema. The client and mock
    use the restaurant `ApiError` shape `{code, message, fields?}`. Codes the app reacts to: `OTP_INVALID`
    (verify `401` — the app keeps it on the login screen; a `400` would be more consistent with the other
    apps), `RATE_LIMITED` (`429`), `OFFER_TAKEN` / `OFFER_EXPIRED` (accept `409`, first courier wins),
    `ACTIVE_ORDER` (`PUT /c/status` offline `409`, and accept while busy), `WITHDRAW_CLOSED` (`409`),
    `VALIDATION` with `fields` (registration `422`). Undeclared statuses the mock returns like a real server:
    `401` on every signed-in path without a session, `403 NOT_APPROVED` (status/offers/orders for a
    pending or suspended courier), `400` for a bad phone, missing reason, bad location, unchecked items
    (`ITEMS_UNCHECKED`, leaving pickup), missing cash amount (`CASH_REQUIRED`), bad cursor/period,
    `404` for an unknown offer/order/document type, `409 INVALID_STAGE` (skipping a stage) and
    `409 NOT_TRACKING` (location while offline with no active order, courier rule 3), `413` for a large
    document. Also: `servers` is `/api`; the other contracts use `/v1` (`https://api.loghmechiapp.ir/v1`),
    which the client uses too.

38. **Document rules and registration resume.** Courier `DocType` is `{id, label, sub, required}` with no
    type/size rule (the restaurant one has `accept` and `maxMb`, D-99). The app allows JPG/PNG/WebP/PDF up to
    10 MB (photos are shrunk to 1600 px first) until the server sends `accept`/`maxMb`. The registration
    documents are sent one by one with `POST /c/documents/{type}` before `POST /c/registration`, which has no
    `docs` field; please state that the server links the documents of the session's phone to the request.
    `Me.docs` of a `new` courier should list what was already sent, so a courier who leaves the wizard can
    resume. The mock answers `422 VALIDATION` with `fields.nationalId` for a national code that already
    belongs to another courier (demo `1234567891`).

## Food discounts / festival (D-131, Epic KAN-107)

39. **Per-food discount.** Restaurants set a discounted price per food; customers see the old price struck
    through and a «X٪ تخفیف» / «جشنواره X٪» badge.
    - **Restaurant contract** (our draft, updated in KAN-108): `Food` and `FoodInput` get
      `discount: {price: integer, label: 'special' | 'festival', endsAt: date-time | null} | null`.
      `price` is the base price. `oldPrice` is deprecated: the panel stops sending it.
      Server rules: `1 ≤ discount.price < price`, percent between 1 and 90, and `endsAt` in the future or
      null. At `endsAt` the server removes the discount itself. Changing `price` revalidates the discount
      (409 `DISCOUNT_INVALID` if it is no longer below the price).
      Percent is always `floor((price − discount.price) × 100 / price)` (۳۲۰٬۰۰۰ → ۲۸۵٬۰۰۰ is ۱۰٪), and the
      1..90 range is checked on that same rounded percent, so the server, the panel form and the customer
      badge agree. «پایان تخفیف» from the menu list is `PATCH /r/foods/{id}` with `{discount: null}`.
      Done in KAN-108: `FoodDiscount` schema, 409 responses, `oldPrice` marked deprecated; shared logic in
      `src/lib/discount.ts`.
    - **Customer contract** (agreed; in the contract since backend PR 82): `Food.price` = the price the customer pays now,
      `Food.oldPrice` = the base price while a discount is active (null otherwise), and a new
      `Food.discount: {percent: integer, label: 'special' | 'festival', endsAt: date-time | null} | null`.
      `GET /restaurants?hasDiscount=true` and `RestaurantCard.badge` («تا ۲۵٪ تخفیف») should include
      restaurants with an active food discount. `POST /checkout/quote` always uses the discount that is
      valid at quote time and reports `PRICE_CHANGED` when one ended since the cart was filled.
    - Commission is computed on the price after the discount; the restaurant pays for the discount.

## Courier app — online and offers (Epic KAN-78)

40. **Online state after a restart.** `PUT /c/status` sets online/offline, but nothing returns the current
    state (`Me` has no `online`), so after a reload or app restart the client cannot tell whether the server
    still lists the courier as online. The app (KAN-93) starts every session as offline in the UI and does not
    track. Proposal: add `online: boolean` to `Me`, and let the server set a courier offline by itself when no
    `POST /c/location` arrives for a while (the client reports at least once a minute while online or with an
    active order, more often while moving: ≥10 s apart and ≥30 m moved). `POST /c/location` while neither
    online nor on an order should be refused (`409 NOT_TRACKING` in the mock). Sign-out sends
    `PUT /c/status {online:false}` when the courier is online without an order.
41. **Delivery steps (KAN-96).** `ActiveOrder` has no distance or time per leg, so the map chip only shows
    the accepted offer's distances (`kmToRest`, `km`), kept in memory and gone after a restart, and no time:
    `Offer.minutes` is for the whole trip. Proposal: `ActiveOrder.legs: {toRest: {km, minutes}, toCust: {km,
    minutes}}`, updated by `order.updated`, plus the coordinates of note 36. `POST /c/orders/{id}/stage`
    answers `200` with no schema; please return the updated `ActiveOrder` (the mock does) and declare the codes
    the app handles: `409 INVALID_STAGE` (the order is no longer at that step → the app re-reads it) and
    `400 ITEMS_UNCHECKED` (leaving pickup without every item in `checkedItems`). Neshan/Balad navigation links
    are not verified with the providers yet (`src/courier/maps/navLinks.ts`).
42. **Handover and customer data (KAN-97).** The app always sends `cashCollected` for cash orders and keeps
    the summary from the `deliver` response (`{earn, cashMismatch}`). Please declare `400 CASH_REQUIRED` (cash
    order without an amount) and `409 INVALID_STAGE` for `deliver` and `unreachable`, and send
    `Cache-Control: no-store` on `GET /c/orders/active` and on every response that holds the customer's name,
    address or phone (the client already asks with `cache: 'no-store'`, and the service worker caches no API
    response). After `/unreachable` the order stays open; how the city manager's guidance reaches the courier
    is not defined. Proposal: an `order.updated` with `guidance: string`, or the order cancelled
    (`order.cancelled`).

## Public site (KAN-111..124)

43. **Web session via cookie + CSRF (D-150, KAN-135).** The site never receives or stores a token it can read.
    Proposal for web clients on both contracts (customer `/auth/*`, restaurant `/r/auth/*`):
    - `verify` answers with `Set-Cookie` for the session (and refresh) cookie:
      `HttpOnly; Secure; SameSite=Lax; Path=/`, plus a readable `lc_csrf` cookie (`Secure; SameSite=Lax;
      Path=/`, `Domain` covering the site if the API is on a subdomain). Tokens in the body are not needed;
      the site ignores them.
    - Every call is sent with `credentials: 'include'`; CORS allows the site origin with credentials.
    - Every `POST/PUT/PATCH/DELETE` from a signed-in browser carries `X-CSRF-Token` equal to `lc_csrf`; the
      server compares them, checks `Origin`, and answers `403 CSRF` on mismatch.
    - `POST /auth/refresh` and `/r/auth/refresh` accept an empty body and read the refresh cookie (today the
      body `{refreshToken}` is required); `401` when it is no longer valid.
    - `POST /auth/logout` and `/r/auth/logout` clear all three cookies.
    - Declare a `cookieAuth` security scheme and the `X-CSRF-Token` header in both OpenAPI files.
    Until the backend does this the site works only against mocks (release gate, D-161).

44. **Home figures (KAN-140, D-154).** The landing page shows a strip of figures (active cities, partner
    restaurants, average delivery time, support hours). The `Home` schema has no such field, so the strip
    is hidden in production and shows sample figures in dev/mock builds only. Proposal: add
    `stats: [{value: integer, suffix: string, label: string}]` to `Home`. Also declare `/home`,
    `/cities` and `/restaurants` as `security: []` if guests may read them (the site assumes they may).

45. **`/partner-requests` limits (KAN-142).** The site validates: `name` 2–60, `phone` `^09\d{9}$`, `cityId`
    required; `extra` for restaurants `{business: 2–60, address: 5–300}`, for couriers
    `{vehicle: موتورسیکلت|خودرو|دوچرخه, area: 2–120}` (all trimmed). Proposal: declare these
    (`minLength`, `maxLength`, `pattern`, the two `extra` shapes) and a `429` answer in the contract, and
    enforce them with rate limiting on the server. Mirrored in the contract and tested by KAN-173 (note 52).

46. **Owner sign-in on the web (KAN-143).** The site signs a restaurant owner in with `/r/auth/otp/request` and `/r/auth/otp/verify`; the panel opens only when `RestaurantAuth.status` is `active`. Any other status, or `403`/`404` from `verify` for a number with no restaurant, sends the visitor to «no restaurant registered». Proposal: state in the restaurant OpenAPI that `verify` answers `403` (not `400`) for a number without a restaurant, add `429` to both `verify` endpoints (too many wrong codes) and declare `/r/auth/otp/*` rate limits. The customer `User` has no flag saying that the number also owns a restaurant; KAN-144 needs `hasRestaurant: boolean` on `User` (optional) for the «this number has a restaurant» page.

47. **Custom report range (KAN-167, D-178).** `GET /r/reports` accepts only `period=today|week|month`, so the
    site's owner panel offers those three periods (in the URL as `/panel/reports?period=…`) and no custom
    from/to range yet. Proposal: optional `from` and `to` (`format: date`, Tehran calendar day, inclusive,
    at most 92 days) on `GET /r/reports`, with `period=custom`; the answer keeps the `Report` shape and its
    `chart` labels are chosen by the server. The panel shows «دلخواه» with a Jalali date picker only once
    the contract has it.

48. **Menu category order (KAN-163).** `MenuCategory.sort` is read-only today: `PATCH /r/categories/{id}`
    accepts only `label`, so neither the restaurant app nor the site offers reordering (not rendered). Proposal:
    `PUT /r/categories/order {ids: string[]}` (whole order in one call, `409` if the set of ids changed); the
    panel will then add move up/down buttons on the category screen.

49. **Orders of a report period (KAN-169, D-158, D-182).** The site's Excel report (four sheets: خلاصه، تفکیک،
    پرفروش‌ها، سفارش‌ها) is built in the browser from `GET /r/reports?period=`. That answer has no order list,
    so the «سفارش‌ها» sheet is header-only (شماره‌ی سفارش، تاریخ، تاریخ میلادی، مبلغ، روش پرداخت، وضعیت).
    Proposal: `GET /r/reports/orders?period=today|week|month` (later also `from`/`to`, note 47), paged
    `{items: [{id, createdAt, total, payMethod: online|cash, status}], nextCursor}`, amounts integer toman,
    server-filtered to delivered/cancelled orders of the period. No export endpoint and no server-built file.

50. **Several opening ranges a day (KAN-165).** `DayHours` has one `from`/`to`, so a restaurant open at noon
    and again in the evening cannot say so. The site's panel builds it in dev/mock builds only (production
    keeps one range a day): proposal `DayHours.ranges: [{from, to}]` (1–3 items, sorted, no overlap, `to` may
    be after midnight up to 02:00), with `from`/`to` kept equal to the first range for old clients; `PUT
    /r/hours` answers `422` with a Persian message for overlapping ranges. Holidays stay out (D-101).

51. **Customer profile on the web (KAN-158).** `PATCH /me` accepts `name`, `referralCode`, `cityId`; the site
    edits the name only. The task asked for e-mail too, but `User` has no `email`, so it is not rendered.
    Proposal: optional `email` on `User` and `PATCH /me` (format checked by the server). Changing the mobile
    number has no flow in the contract (it would need an OTP to the new number); the site, like the app, shows
    it read-only and points to support. `PATCH /me` declares no error answer: the site reads a
    `422 VALIDATION` with field messages in `Error.details.fields` (`{name: "…"}`) and shows them beside the
    field; please declare it. The site's mock answers that way for a name with digits.

52. **Validation rules in the contract; the server enforces them (KAN-173).** The site's form rules
    (`src/site/validation/*`) are now written in both OpenAPI files, and `src/site/validation/contract.test.ts`
    checks boundary values with zod and with the contract (ajv): any difference fails CI. Added:
    `/auth/otp/verify` and `/r/auth/otp/verify` `phone` pattern, `code` digits only (≤ 8), `deviceId` ≤ 100;
    `PATCH /me` `name` 2–60, `referralCode` `^LOGHMECHI-[A-Z0-9]+$`; `AddressInput` `title` 1–30, `fullText`
    5–200, `plaque` 1–5 digits, `unit` 1–4 digits, `recipientName` 2–60, `recipientPhone` `^09\d{9}$`;
    cancel `reasonId` enum (`mistake|too_slow|change|other`), `text` ≤ 300; report `typeId` enum
    (`missing|wrong|late|quality|other`), `text` 3–500, ≤ 3 photos; rating stars 1–5, `text` ≤ 500;
    `/partner-requests` limits and the two `extra` shapes of note 45 (`oneOf` on `kind`). The customer app's
    apply form uses the same lengths. **Backend (its own repository, not done here):** validate every body
    against these schemas server-side (the browser is never the only check); trim text before length checks;
    parameterised queries only; rate limiting with `429` on `/auth/otp/*`, `/r/auth/otp/*`,
    `/partner-requests` and `POST /orders`; error answers carry a generic Persian `message` and a machine
    `code`, never stack traces, SQL or which field of a credential was wrong.

53. **Support message limits (KAN-177, D-186).** The site now has the customer app's «ارسال پیام» form on
    `/support`. `POST /support/messages` `text` is now `minLength: 1`, `maxLength: 1000`, `pattern: '\S'` (not
    blank), the limit the customer app already used; `contract.test.ts` checks it. **Backend:** enforce the same
    limits after trimming, rate-limit the endpoint per user (`429` with a generic Persian message), and keep
    the `401` for guests (the site sends guests to sign in before it posts).

54. **Cookie policy content key (KAN-183, D-189).** The design has a «سیاست کوکی» page (`/cookies` on the
    site, linked from the cookie banner and the footer). `GET /content/{key}` now also accepts `cookies`, with
    the same `{title, body, version}` answer as `terms` and `privacy`; the mock serves the design's draft text.
    **Backend:** add the `cookies` key; the final text is the owner's (release checklist). The visitor's
    cookie choice (`all` / `necessary`) stays in the browser only and is never sent to the server.

55. **Restaurant list text search (KAN-185, D-191, owner-approved).** The design filters the restaurant list
    by text, and the site header search lands there. `GET /restaurants` now takes an optional
    `q` (`string`, `maxLength: 80`) next to the existing filters: it matches the restaurant name, its subtitle
    and the dish names of its menu, and combines with `category`, `sort`, `openNow`, `hasDiscount`,
    `minRating`, `tags` and `cursor` paging. The site trims it and sends nothing for an empty text; the mock
    matches by substring. **Backend:** implement `q` (normalise Persian/Arabic letters and digits, as the
    apps do, before matching), reject longer values with `400`, and keep the same paging.


56. **Birthday on the profile (KAN-187, proposal).** The design's «ویرایش پروفایل» has an optional
    «تاریخ تولد (اختیاری، برای کد تخفیف تولد)» field. `User` and `PATCH /me` have no such field, so the site
    does not show it. **Proposal:** optional `birthDate` (`string`, `format: date`, Gregorian, stored as a
    date without time) on `User` and the `PATCH /me` body; the client converts from and to the Persian
    calendar. Backend decides whether a birthday code exists at all; until this is in the contract the field
    stays out.

57. **Adding a promo code (KAN-187, proposal).** The design's «کدهای تخفیف» page has «ثبت کد جدید» with a
    code input that adds a code to «کدهای من». The contract only lists codes (`GET /promos`) and checks a code
    inside the checkout quote, so the site keeps applying codes in the cart and checkout. **Proposal:**
    `POST /promos` `{code}` (`string`, 3–32 characters) → `201` with the `Promo`, `404` for an unknown code,
    `409` when it is already in the list, `422` when it is expired, each with a Persian `message`;
    rate-limited (`429`).

58. **Rating the app (KAN-187, proposal).** The design's «امتیاز دادن به دکون» page has a star picker, a text
    and «ثبت امتیاز». There is no endpoint, so the site keeps sending customers to the app stores.
    **Proposal:** `POST /feedback/app` `{stars: 1–5, text?: ≤ 500}` → `204`, one rating per user (a second
    one replaces the first), signed-in customers only.

59. **Cookie clients, CSRF and referral format (backend review 2026-12-07, D-193, owner-decided).**
    - **CSRF, one scheme for every cookie-session client** (the site's customer and owner pages and courier
      web): double-submit. The server sets a readable `lc_csrf` cookie and checks that every write
      (not GET/HEAD/OPTIONS) echoes it in `X-CSRF-Token`. This replaces `GET /csrf` + `X-XSRF-TOKEN` on the
      backend (Spring: cookie name `lc_csrf`, header name `X-CSRF-Token`). Courier web now sends the header
      too; before, it sent none and got `403`. Android apps use bearer tokens and send no CSRF header.
    - **Client header:** the site sends `X-Loghmechi-Client: site-web` on every request (the session refresh
      included), next to courier's `courier-web | courier-android` (note 30). The server uses it to set
      HttpOnly session cookies instead of returning tokens in the body. CORS must allow the
      `X-Loghmechi-Client` and `X-CSRF-Token` request headers.
    - **Referral codes follow the contract** (`^LOGHMECHI-[A-Z0-9]+$`): the server issues `LOGHMECHI-` + its
      8-character code. The apps and the site add the prefix when a user types the code without it, and
      normalize digits and case.

60. **Restaurant cover photo (KAN-197, D-194, owner-approved direction).** Customers see the restaurant's
    `coverUrl` on the list cards, the «پیشنهاد امروز» cards and the restaurant page. Today it can only be set
    on the server, and a restaurant without one falls back to a single default picture. **Proposal**, the same
    flow as dish photos (D-99):
    - `PUT /r/me/cover` `{uploadId}` → `202`, status `pending`, like `PUT /r/foods/{id}/photo`. The file goes
      through the same upload the dish photo uses (`POST /uploads`), with the D-99 rules and a landscape
      shape (16:9, no text or logo overlay).
    - `RestaurantProfile` (`GET /r/me`) gains `cover {status: none|pending|approved|rejected, url?,
      rejectReason?}`.
    - An admin approves or rejects it, and can also set or replace the cover.
    - The customer `coverUrl` is the approved photo. Without one, the server sends the default art of the
      restaurant's main category (`art:dk-kebab`, `art:dk-cafe`, …) instead of the same picture for everyone.

    Until this is in the contract, the panel shows no cover upload and the site keeps rendering whatever
    `coverUrl` says.


61. **Restaurant sitemap from the server (KAN-241, proposal).** The site's build writes
    `sitemap-restaurants.xml` from `GET /restaurants` (paged) when `SITE_SITEMAP_API_URL` is set. A build-time
    list goes stale as restaurants join or leave, and `Restaurant` has no change date for `<lastmod>`.
    **Proposal**:
    - `GET /sitemap/restaurants` (public, cacheable) → `{items: [{id, updatedAt}]}` with every listed (not
      suspended) restaurant, so the site can serve a fresh sitemap; or the backend serves
      `/sitemap-restaurants.xml` itself behind the same domain.
    - `updatedAt` (date-time of the last menu or profile change) on `RestaurantCard`, used as `<lastmod>`.

    Until then the production build lists the restaurants of build time, without `lastmod`; nothing calls the
    proposed endpoint.

62. **Delivery method (KAN-259, D-207, D-208, D-213, D-214).** All four contracts.
    - Restaurant: `RestaurantSettings.deliveryProvider` (`RESTAURANT | LOGHMECHI | null`), `ownCourierFee`,
      `ownCourierRadiusKm`, read-only `ownCourierLimits`; `RegistrationRequest` gets the same fields (the server
      requires `deliveryProvider`; in the schema's `required` since KAN-261 added the step).
      `PUT /r/settings` → 422 for a missing fee/radius or values above the limits; the change is audited and
      affects new orders only.
    - Customer: `OrderDraft.fulfillmentType` (`DELIVERY | PICKUP`, omitted = DELIVERY), conditional `addressId`
      (DELIVERY) / `recipient.name + phone` (PICKUP), `quoteId`. `Quote` returns `fulfillmentOptions` (both, with
      `available` and the reason), `pickup`, `quoteId`. `POST /orders` → 409 `FULFILLMENT_CHANGED` with
      `details.quote`; 422 `OUT_OF_DELIVERY_RANGE | DELIVERY_UNAVAILABLE | CASH_NOT_ALLOWED`. `RestaurantCard`
      gains `deliveryProvider`, `deliveryAvailable`, `pickupAvailable`. `Order` gains `fulfillmentType`,
      `deliveryProvider`, `stages[]` (replaces `step`), `pickup`, `urgentCallUntil`; `courier` only for LOGHMECHI.
      Reorder reads the restaurant's current settings.
    - Restaurant orders: `fulfillmentType`, `deliveryProvider`, `deliveryFee`, `allowedActions[]`,
      `recipient`, `grossTotal`, `finance`; new `POST /r/orders/{id}/ship` and `/deliver`; `ready` and
      `handover` limited per method; 409 `INVALID_TRANSITION`; `Idempotency-Key` on every transition;
      reject reasons with `appliesTo`; list filter `fulfillmentType`.
    - Naming: courier code's stage `pickup` (collecting at the restaurant) is not `PICKUP` (customer collects).

63. **Commission, cash and settlement (KAN-259, D-209, D-210, D-215..D-219).** Server-only numbers.
    - `Order.finance` (restaurant): `itemsTotal, restaurantDiscount, loghmechiDiscount, deliveryFee, grossTotal,
      customerPays, commissionRate, commission, loghmechiCourierFee, restaurantShare, cashReceivedByRestaurant,
      restaurantDue, adjustments[]` (`REFUND_ADJUSTMENT` «اصلاح بازگشت وجه», `CANCEL_REVERSAL`, with `payer`).
    - `Settlement` gains `grossTotal, loghmechiCourierFees, cashReceivedByRestaurant, adjustments, debtCarriedIn,
      debtCarriedOut, net, netKind`; `note` is deprecated.
    - Debt: `RestaurantProfile.debtLimit`, `RestaurantSettings.cashEnabled/cashDisabledReason`,
      `GET /r/debt` (`outstanding, cap, warnAt, level, cashDisabled, cashDisabledReason, lastOffsets`),
      `POST /r/debt/payment {amount}` → gateway redirect; realtime `debt.updated`.
    - Customer: `Promo.kind = personal_refund` (+ `amount`, `refundOrderId`, `ticketId`), `Order.refundCode`,
      `totals.refunded`. Commission never appears in the customer contract.
    - Reference rows: `contract/finance-examples.json`, tested by `scripts/finance-examples.test.ts`.

64. **Customer phone for restaurants (KAN-259, D-211).** `Order.recipient {name, phone, phoneFull, address,
    lat, lng}`; `phoneFull = true` only for DELIVERY + RESTAURANT from acceptance until done/cancelled, decided
    by the server. `customerPhoneMasked` is deprecated. `call_customer` in `allowedActions` only then;
    `call_courier` only for LOGHMECHI.

65. **Courier sees only Dokoon deliveries (KAN-259, D-208).** The courier API filters on the server;
    `Offer`, `ActiveOrder` and the new `HistoryItem` (now typed: `id, no, rest, toArea, deliveredAt, km, earn,
    cash, cashCollected`) carry `fulfillmentType: DELIVERY` and `deliveryProvider: LOGHMECHI`.

66. **Support tickets (KAN-259, D-212, D-220, D-222).**
    - Customer: `GET /support/info` = `SupportInfo` (`SupportSettings` + FAQs + socials; with a token also
      `activeOrder`), `GET /support/reasons`, `GET|POST /support/tickets`, `GET /support/tickets/{id}`,
      `POST /support/tickets/{id}/messages`. `POST /support/messages` deprecated until KAN-268.
    - Restaurant: `GET /r/support/settings` (adds `restaurantPriorityPhone`), `/r/support/reasons`,
      `/r/support/tickets…`, `GET /r/faq`; `POST /r/support/messages` deprecated until KAN-269.
    - Courier: `/c/support/settings`, `/c/support/reasons`, `/c/support/tickets…`.
    - `SupportSettings {phone|null, restaurantPriorityPhone|null, workingHours|null (days, ranges, holidays),
      isOpenNow, nextOpenAt, activeOrderGraceMinutes, attachments {maxCount, maxBytes, types}}`. Ticket:
      `status SUBMITTED | IN_REVIEW | ANSWERED`, server-set `priority ACTIVE_ORDER | NORMAL`, 404 for someone
      else's ticket, 429 `RATE_LIMITED` with `retryAfterSec`, `Idempotency-Key` on writes. Photos via
      `POST /uploads` with `purpose=ticket`. Notification `target {screen: ticket, id}`; realtime
      `ticket.answered`.
    - Until KAN-260 the panel and courier mock tests list the new operations in `PENDING_KAN_260`.

67. **Admin contract for this model (KAN-259 → KAN-218/223/228/229/234/244).** `GET|PUT
    /admin/restaurants/{id}/delivery` (audited history), `PUT /admin/restaurants/{id}/finance-overrides`
    (commission rate, debt cap), `GET|PUT /admin/settings/finance` (defaults, `debtWarnPercent`,
    `ownCourierLimits`), `GET /admin/reports/commission` (by delivery method), `GET /admin/restaurant-debts`,
    `POST /admin/orders/{id}/refunds` (`payer`, card or personal code), `GET /admin/support/tickets` (+ `{id}`,
    `messages`, `notes`, `archive`), `GET|PUT /admin/support/settings` (phones, hours, grace, attachments,
    reasons per role, reject reasons with `appliesTo`, restaurant FAQ). Filter parameters
    `FulfillmentTypeFilter` / `DeliveryProviderFilter` for the order list of KAN-218. The admin epics may
    rename or split these paths in their own PRs; the fields stay.

68. **High-risk confirm (KAN-213, D-223).** Every command that changes money, accounts or permissions takes
    `Idempotency-Key` (one UUID per open confirm dialog; a repeated key gets the first result) and a
    `RiskConfirm` body part: `reason` (trimmed, 10–500 characters, was 3) and `password`. A wrong confirm password
    is **400 `CONFIRM_PASSWORD_INVALID`** (counts toward the 5-failure lock, then 423 `LOCKED`), never 401 — 401
    means the session is over and makes the panel sign in again. 409 `CONFLICT` / 412 when the object changed
    since it was read (optimistic concurrency); the panel shows «این مورد هم‌زمان تغییر کرد» and reloads. On
    success the server writes the `AuditEntry` (who, when, before/after masked, IP, reason).

69. **Admin pickers (KAN-214).** `GET /admin/banner-destinations` (city-scoped) gives the restaurants and food
    categories a banner may lead to; a banner stores a destination kind (`rest`, `cat`, `offers`, `none`) and
    an id, never a free URL. Banner images: the panel checks type from the file bytes (JPG/PNG/WebP), size
    ≤ 2 MB and ratio 3:1 (±2%, e.g. 1200×400) before upload; the upload endpoint (KAN-232) must check the same
    again, store under a random name and re-encode. Date-range filters send Tehran days `from`/`to`
    (`YYYY-MM-DD`, `to ≥ from`).

70. **Activity log and Excel export (KAN-215).** `GET /admin/audit` (super only; filters `actor`, `action`,
    `from`/`to` Tehran days) and `GET /admin/audit/facets` (admins and action codes with Persian labels);
    `AuditEntry` gets optional `actionLabel`/`targetLabel` so the panel shows Persian names. Export:
    `GET /admin/exports/{list}` gives the masked, city-scoped rows of a list's current filters
    (`filters[key]=value`), then the panel calls `POST /admin/audit/exports` once and only after it succeeds
    builds the file with `src/lib/xlsx.ts` (no log entry, no file). The server should also log on its side
    when it serves `/admin/exports/*`; phone columns (`kind: phone`) are masked again by the panel as a guard.

71. **Dashboard (KAN-216).** `GET /admin/dashboard` (city-scoped) returns today's tiles, orders per Tehran hour,
    the top restaurants and operational alerts in one call; the panel refreshes it every 60 s while the page is
    visible and when the city changes. Every number and every comparison is the server's (the prototype's
    «۱۲٪ بیشتر از دیروز» lines are not shown until the server sends them). An alert names the screen by its menu
    key (`screen`) and one filter code (`filter`); the panel links only to screens that exist and that the role
    may open, and leaves out nothing itself: alerts a role cannot act on (Sheba for a city admin) are omitted by
    the server.


72. **Live orders (KAN-217).** `GET /admin/orders/live` (city-scoped) lists orders in progress with the stage start (`stageSince`),
    `fulfillmentType` + `deliveryProvider` stored on the order, payment state, attempts and `serverTime`; the same items arrive as
    `LiveOrderEvent` frames on `wss://…/admin/orders/live/stream?cityId=` (session cookie; `order` upserts, `removed` drops). While the
    socket is down the panel polls the list every 15 s. `GET /admin/settings/order-limits` gives the stuck limits in minutes (payment
    unknown / restaurant / courier / customer; initial 5 / 3 / 5 / 10, server only). The panel decides «stuck» (elapsed > limit of the
    owner) and the suggested action; «پیک پیدا نشد» and «تعیین پیک» only for LOGHMECHI, «تماس با رستوران» for RESTAURANT, PICKUP waits for the customer.
73. **Courier: only LOGHMECHI deliveries, urgent call grace, admin FAQ (KAN-265, D-227).** (a) The filter is the server's:
    `/c/offers`, `/c/orders/active`, the `order.*`/`offer.*` stream events, `/c/orders/history` and the aggregates of
    `/c/earnings` and `/c/settlements` cover only `fulfillmentType=DELIVERY` + `deliveryProvider=LOGHMECHI`; the app has
    no filter code (tests prove the mock pool, offers, active order, stream seeds and history). The stage name
    `pickup` of `ActiveOrder.stage` (collecting food at the restaurant) is **not** `PICKUP` fulfillment (customer
    collects at the restaurant); it is a different word for a different thing. (b) `ActiveOrder.urgentCallUntil`
    (date-time or null) is the end of the direct support call, decided by the server: an open order sends a far-future
    instant (`9999-12-31T23:59:59Z`), after delivery it is `deliveredAt + activeOrderGraceMinutes` (D-222). The
    `deliver` response carries the same field, because `/c/orders/active` answers `204` after delivery and the app
    keeps no customer data; the app only compares it with the clock (`null` or past → ticket only). (c) `GET /c/faq`
    returns `[{q, a}]` like `/r/faq`, written in the admin panel (D-221); the cash answer must not state a courier
    settlement rule (still undecided).

74. **Customer contract cleanup (KAN-264, D-228).** `POST /orders/{id}/report` and `POST /support/messages` are removed from `contract/dokoon-openapi.yaml` (both were deprecated; nothing in the customer app or site uses them any more): «مشکل این سفارش» and the free-text feedback of «امتیاز به دکون» are tickets (`POST /support/tickets`, reason `other` for the latter; `orderId` for a problem with an order). Backend: drop the two routes for customers. `Order.step` stays deprecated (the clients render `stages`). Notification `target.screen = order` («سفارش شما آمادهٔ تحویل است», PICKUP) opens that order's tracking, like `track`. The restaurant partner's own `POST /r/support/messages` is unaffected (KAN-269).

75. **All orders (KAN-218).** `GET /admin/orders` (city-scoped) searches by `q` (order number or the customer's phone — the server normalizes
    digits and compares the whole number) and filters by `status`, `fulfillmentType` + `deliveryProvider` («روش تحویل» of the order: LOGHMECHI =
    DELIVERY+LOGHMECHI, RESTAURANT = DELIVERY+RESTAURANT, PICKUP = PICKUP), `restaurantId` and Tehran days `from`/`to`. Rows carry the masked phone
    only. Excel uses `GET /admin/exports/orders` with the same `q` and `filters[...]` names as the list.

76. **Restaurant contract leftovers (KAN-271, D-229).** (a) `Order.urgentCallUntil` (`date-time | null`) is added to `restaurant/dokoon-restaurant-openapi.yaml`, same meaning as the customer and courier fields: open order = far future, after delivery or cancel = end + `activeOrderGraceMinutes`, `null` = hidden. (b) `POST /r/support/messages` is removed (tickets replace it). (c) `POST /r/debt/payment`: the gateway callback must redirect to `https://panel.loghmechiapp.ir/reports?debtPay=ok|fail|cancel` (web) or, for the Android app, `ir.loghmechiapp.restaurant://reports?debtPay=ok|fail|cancel`; the value is only a hint, the panel re-reads `GET /r/debt`. Backend: implement all three.
77. **Order detail (KAN-219).** `GET /admin/orders/{id}` returns the timeline (only steps the method has; PICKUP has no courier step and no
    ON_WAY), the payment (state + id), the courier (masked phone), the call log and `OrderMoney` — every number stored on the order at
    placement (`grossTotal`, the order's own `commissionRate` and `commission` = floor(12 % of the whole order incl. delivery fee),
    `customerPays`, `loghmechiCourierFee`, `restaurantShare`, `cashHeldByRestaurant`, signed `restaurantDue`); the panel only displays them.
    `canCancel` + `cancelConsequence` (Persian refund text) and `canAssignCourier` (LOGHMECHI orders in progress) are the server's.
    `POST /admin/orders/{id}/cancel` is risky (RiskConfirm + Idempotency-Key, audited). `PUT /admin/orders/{id}/courier` picks from
    `GET /admin/couriers?status=online`; 400 `NOT_LOGHMECHI_ORDER` for other methods, 409 `COURIER_TAKEN` when another courier accepted.
    `POST /admin/orders/{id}/calls` stores `party`, `outcome` (fixed list) and a plain-text note (≤ 500).

78. **Settlements (KAN-228, D-230).** New admin paths (proposal for the backend): `GET /admin/settlements?kind=RESTAURANT|COURIER&status=PENDING|DEBTOR|PAID&q&page&pageSize` (city-scoped; all money fields computed by the server, Sheba masked), `POST /admin/settlements/{id}/copy` (`field` SHEBA|HOLDER|AMOUNT; audited, returns the value once for the clipboard), `POST /admin/settlements/{id}/payout` (RiskConfirm + Idempotency-Key; 409 `ALREADY_RECORDED`, 409 `NOT_PAYABLE` for a DEBTOR row). Excel lists: `settlements-restaurant`, `settlements-courier` in `GET /admin/exports/{list}`. Backend: implement all three paths.

79. **Finance settings (KAN-229, D-231).** `FinanceSettings.courierFeeTiers` (optional array of `{upToKm | null, fee}`, sorted, last tier open, LOGHMECHI method only) is added to `GET|PUT /admin/settings/finance`; new `GET /admin/finance-overrides` lists restaurants with their own commission rate or debt cap (super only, paged, `q`); Excel list key `commission` for `GET /admin/reports/commission`. Backend: implement all three.

80. **Payment gateways (KAN-230, D-232).** New super-only admin paths (proposal): `GET|POST /admin/gateways` (list also returns the provider choices; create is always TEST), `PUT /admin/gateways/{id}`, `POST /admin/gateways/{id}/test|status|default|archive`. Secrets (`merchantId`, `secret`) are write-only and never returned (only `merchantMasked`); new credentials reset `tested`. 409 codes: `NOT_TESTED`, `LAST_DEFAULT`, `NOT_ACTIVE`, `IN_FLIGHT` (message carries the count). Backend: implement all of them.

82. **Payments (KAN-220, D-234).** New admin paths (proposal for the backend): `GET /admin/payments` (city-scoped; `view` = NEEDS_ACTION|REFUNDS|SUCCESS|FAILED|CASH, `mismatch` = ANY|<type>, `q` = order number or gateway reference), `GET /admin/payments/{id}` (gateway trail, refunds, `verifiedAt`, `orderSentAt` — set only after the gateway verified), `POST /admin/payments/{id}/inquiry` (idempotent via `Idempotency-Key`; returns `{answered, message, payment}`). Seven states: SUCCESS, PENDING, FAILED, CHARGED_UNVERIFIED, REFUND_PENDING, REFUNDED, CASH. `Payment` has **no** full-card field: `bank` + `cardMasked` only (the schema pattern requires a mask character). `actions` (INQUIRY, REFUND) and `canPartialRefund` (gateway capability) are the server's. Backend: implement all three.
81. **Banners (KAN-232, D-233).** New admin paths (proposal): `GET|POST /admin/banners` (list city-scoped, no paging), `PUT /admin/banners/{id}`, `POST /admin/banners/{id}/status` `{enabled}` (409 for an ended banner), `POST /admin/uploads/banner-image` (multipart `file` → `{imageId,url}`; the server checks type from the bytes, ≤ 2 MB, 3:1 ±2 %, and re-encodes). `Banner.destination` is `{kind: rest|cat|offers|none, id?, name?}` (name is response-only); `startDay`/`endDay` are Tehran days, the end day inclusive. The status shown in the list is derived from `enabled` + the days, never stored. Create/edit are not «risky» in the prototype (no reason/password); the server still audits them.

84. **Payment refunds (KAN-221, D-236).** `POST /admin/orders/{id}/refunds` (note 67) is used when the payment has an order. New proposal: `POST /admin/payments/{id}/refunds` for a payment without an order (charged without order, duplicate) — same `RefundRequest` + `RiskConfirm` + `Idempotency-Key`, same 409 `REFUND_EXCEEDS` / `GATEWAY_NO_PARTIAL`, payer LOGHMECHI. The destination is always the payment's own card and gateway reference; neither path has a field for another card or account. `canPartialRefund` on `Payment` is the gateway capability. Backend: implement the new path.

86. **Payment mismatches (KAN-222, D-238).** No new path: `GET /admin/payments?mismatch=ANY|CHARGED_WITHOUT_ORDER|VERIFIED_WITHOUT_SETTLEMENT|DUPLICATE` (note 82) returns the reconciliation list; each row's `mismatch.type/status` and `actions` (INQUIRY, REFUND) are the server's, and the panel offers exactly those buttons. Backend: a resolved mismatch stays listable (`status` RESOLVED) so the audit trail is kept.
83. **Discount codes (KAN-233, D-235).** New admin paths (proposal): `GET|POST /admin/discount-codes` (list is paged, `kind` = CAMPAIGN | PERSONAL_REFUND and `q` filters; create is CAMPAIGN only, 409 CODE_TAKEN), `POST /admin/discount-codes/preview` (server-computed split of a sample order, floored commission), `POST /admin/discount-codes/{id}/status` (409 for a personal refund code), `GET /admin/discount-codes/{id}/usage`. Personal refund codes (D-218) carry `personal {customerName, orderId, orderNumber, createdBy, createdAt}` and are read-only; the customer name is whatever the server masks.
87. **Support inbox (KAN-234, D-239).** Ticket paths already exist (`/admin/support/tickets*`). New proposal: `GET /admin/support/reasons` (both roles; per-role reasons including disabled ones) so a city admin can fill the reason filter — `/admin/support/settings` is super-only. The detail's `order` summary has no id: the panel links through `ticket.orderId`.
88. **Support settings (KAN-244, D-240).** `GET /admin/support/settings` is now readable by both roles (`x-city-scoped`; a city admin gets only its own city in `cityPhones`), `PUT` stays super-only and takes `AdminSupportSettingsUpdate` = settings + `RiskConfirm` (reason + password, audited, `Idempotency-Key`). New read-only `cityPhones[{cityId,cityName,phone}]` (the city screen edits it). `workingHours.days[].day`: 0 = Saturday … 6 = Friday; one range per day in the panel. Reason/reject-reason codes are immutable once created.
89. **Cities & zones (KAN-235, D-241).** New admin proposal (super only, x-roles): `GET /admin/city-settings` (`{items: AdminCityConfig[]}`), `POST /admin/city-settings` (always inactive; 409 `CITY_EXISTS`), `PUT /admin/city-settings/{id}` (edit + `active`; activating needs a zone and at least one working day). Bodies carry `RiskConfirm` and `Idempotency-Key`; audited (`CITY_CREATED`, `CITY_UPDATED`, `CITY_STATUS_CHANGED`). `center` = lat/lng inside Iran, `radiusKm` 1..100, `hours.days[].day` 0 = Saturday … 6 = Friday, up to two non-overlapping ranges. `supportPhone` is the city override read by `/admin/support/settings.cityPhones`. The picker `GET /admin/cities` stays as it is.
90. **Admin accounts (KAN-236, D-242).** New admin proposal (super only): `GET /admin/admins` (`AdminAccount`: masked mobile, role, city, `active`, `lastLoginAt`; never a password/hash), `POST /admin/admins` (`AdminAccountCreate` = name, mobile `09…`, email, role, `cityId` required iff role = city, + `RiskConfirm`; 409 `ADMIN_EXISTS`; the server SMSes the new admin a set-password link/code), `POST /admin/admins/{id}/status` (`{active}` + `RiskConfirm`; 409 when disabling yourself or the last active super admin; a disabled admin's sessions end). Audit actions `ADMIN_CREATED`, `ADMIN_STATUS_CHANGED`.
91. **Platform settings (KAN-237, D-243).** New proposals: `PUT /admin/settings/order-limits` (limits 1..240 + `RiskConfirm`; the existing GET stays readable by both roles), `GET|PUT /admin/settings/general` (super; `settlementSheba` write-only `^IR[0-9]{24}$`, response has `settlementShebaMasked`; no card number), `GET /admin/settings/order-pauses` (both roles, `x-city-scoped`; header banner) and `PUT /admin/settings/order-pauses/{cityId}` (super; `{paused, message}`, message required 5..200 when pausing; running orders continue). All writes audited with `Idempotency-Key`. Also fixed: the KAN-236 `AdminAccountInput.email` pattern had doubled backslashes (`\\s`), now `\s` like the login pattern.
92. **Load testing the admin API (KAN-238, D-244).** No new path. `perf/backend/admin-routes.mjs` is a contract-shaped stand-in for the CI smoke run only. For a real run staging needs one test super admin with a fixed SMS code (`K6_ADMIN_IDENTIFIER`, `K6_ADMIN_PASSWORD`, `K6_ADMIN_OTP_CODE`) that is exempt from the 5-failure lock, and must accept ~200 concurrent sessions of it. Paths used: `POST /admin/auth/login`, `POST /admin/auth/otp/verify`, `GET /admin/orders/live`, `/admin/settings/order-limits`, `/admin/payments`, `/admin/orders`, `/admin/customers`, `/admin/audit`, `/admin/exports/{list}`.

## Courier dispatch and own-courier rescue (D-245..D-251, 2026-12-22)

All values are admin settings (D-221); none is a client constant. All rows D-245..D-251 are approved by the owner (2026-12-22).

93. **Wave dispatch (D-245).** Server only. Offers go to online, free couriers by waves: `waves = [{radiusKm: 3, seconds: 60}, {radiusKm: 6, seconds: 60}, {radiusKm: null /* whole city */, seconds: 60}]`, then the whole city again every `repeatSeconds = 60` until accepted or cancelled. Search starts at the restaurant's `ready` or at `readyAt − leadMinutes` (4), whichever is first (`readyAt = acceptedAt + prepMinutes`, moved by `extend`). `Offer.expiresAt` = end of the wave; courier events stay `offer.created` / `offer.gone {reason: expired}`; optional `Offer.wave` (integer) for logs. Admin proposal: `GET|PUT /admin/settings/dispatch {leadMinutes 0..30, waves[1..5] {radiusKm 1..100 | null, seconds 15..600}, repeatSeconds 15..600}` (super, `RiskConfirm`). End of the last wave = «پیک پیدا نشد» on admin live orders.
94. **Customer: searching and no-courier choice (D-246, D-247).** `Order.dispatch {state: SEARCHING | FOUND | NOT_FOUND, startedAt, options?: [WAIT, PICKUP, CANCEL], deliveryFeeRefund?}` (only DELIVERY + LOGHMECHI, `null` otherwise); `Order.stages` gets the server stage «در حال پیدا کردن پیک». `POST /orders/{id}/no-courier-choice {choice}` with `Idempotency-Key`: `WAIT` keeps searching; `PICKUP` turns the order into `fulfillmentType PICKUP` (pickup info filled, delivery fee refunded to the same card or removed from the cash amount, `totals` updated, restaurant gets `order.updated` with new `allowedActions`); `CANCEL` = full refund. 409 `COURIER_FOUND` if a courier accepted meanwhile; 409 `INVALID_TRANSITION` after pickup by the courier. Notification at `NOT_FOUND` (`target {screen: track, id}`). Refund payer for the LOGHMECHI case: `LOGHMECHI` (D-247).
95. **Restaurant: own courier unavailable today (D-248).** `RestaurantSettings.fallbackToLoghmechi` (boolean, default true for RESTAURANT); `PUT /r/courier-availability {available: boolean}` → `RestaurantSettings.ownCourierAvailableToday` + `ownCourierUnavailableUntil` (next Tehran midnight, server resets). While unavailable, the quote for new orders uses LOGHMECHI (Dokoon fee tiers) when `fallbackToLoghmechi`, else DELIVERY is unavailable with reason «پیک رستوران امروز در دسترس نیست» and PICKUP stays. Audited; realtime `settings.updated`.
96. **Restaurant: rescue with a Dokoon courier (D-249, D-251).** `allowedActions` gains `request_loghmechi_courier` (DELIVERY + RESTAURANT, before `ship`). `POST /r/orders/{id}/loghmechi-courier/quote` → `{quoteId, customerPaidFee, loghmechiFee, difference, termsVersion}`; `POST /r/orders/{id}/loghmechi-courier {quoteId, acknowledged: true}` (`Idempotency-Key`; 409 `QUOTE_EXPIRED`, `INVALID_TRANSITION`) → order now `deliveryProvider LOGHMECHI` with `providerChange {from, to, at, reason: RESTAURANT_COURIER_UNAVAILABLE}`, wave dispatch from wave 1, customer notified, `phoneFull` ends (D-211 no longer applies). Customer price unchanged. `Order.finance.adjustments` gains `COURIER_RESCUE_DIFF` (restaurant pays `max(0, loghmechiFee − customerPaidFee)`), `GATEWAY_FEE`, `FAULT_CANCEL_FEE` (D-251); `Settlement.adjustments` the same. Reject/cancel reasons get `fault: RESTAURANT | LOGHMECHI | CUSTOMER | NONE` (admin support settings). Admin restaurant profile: `faultCancels30d`.
97. **Partner terms (D-250).** `/content/partner-terms` (`{title, body, version}`), written in `/admin/settings/general` (`partnerTerms`, maxLength 20000; a save raises `version`). `RegistrationRequest.acceptedTermsVersion` (required); `GET /r/me` → `termsAccepted: boolean`, `termsVersion`; `POST /r/terms/accept {version}` (409 when not the current version). Until accepted, the panel shows the terms before any other screen. The server stores who/when/version.
98. **Dispatch contract details (KAN-273, D-252).** All four YAMLs now carry notes 93–97: customer `Order.dispatch` (`OrderDispatch`: `state`, `startedAt`, `options`, `deliveryFeeRefund`, `restaurantFault`), `OrderStage.key = FINDING_COURIER` (LOGHMECHI delivery only, `status` stays `PREPARING`), `POST /orders/{id}/no-courier-choice`, content key `partner-terms`; restaurant `PUT /r/courier-availability`, `GET /r/terms`, `POST /r/terms/accept`, `POST /r/orders/{id}/loghmechi-courier/quote` and `…/dokoon-courier`, `RestaurantSettings.fallbackToLoghmechi|ownCourierAvailableToday|ownCourierUnavailableUntil`, `RestaurantProfile.termsAccepted|termsVersion`, `Order.providerChange`, `OrderAction request_loghmechi_courier`, `FinanceAdjustment.kind` `COURIER_RESCUE_DIFF|GATEWAY_FEE|FAULT_CANCEL_FEE`, `Settlement.adjustmentItems`, `RejectReason.fault`, realtime `settings.updated`, `RegistrationRequest.acceptedTermsVersion` (required, 422 `TERMS_NOT_ACCEPTED`); courier `Offer.wave`; admin `GET|PUT /admin/settings/dispatch`, `GET|PUT /admin/settings/fault-costs`, `LiveOrder.dispatch` (`OrderDispatchInfo`), `GeneralSettings.partnerTerms|partnerTermsVersion`, `AdminRestaurantProfile.faultCancels30d`, reject-reason `fault`, `Settlement.rescueDiff|faultFees`, `RegistrationRequest.acceptedTermsVersion`. Generated types are rebuilt with `npm run api:gen:*`; the MSW mocks serve every state (customer `dk-mock-dispatch`).

## Real backend (2026-12-29, D-256..D-259)

99. **Client names and CSRF.** `X-Loghmechi-Client` is `customer-web` / `restaurant-web` / `fleet-web` / `admin-web`; a write refused with 403 asks `…/auth/csrf` once and is sent again.
100. **Paged lists.** `GET /addresses` and `GET /favorites/restaurants` answer `{items, nextCursor}`.
101. **Fleets.** `/f/*` (courier contract) and `/admin/fleets` (admin contract) as the backend implements them.
102. **Missing in the backend at `debafaa`:** `/r/orders/{id}/loghmechi-courier` + `/quote`, `GET /r/debt`, `POST /r/debt/payment`, `GET /r/faq`, `GET /c/faq`; the courier API has no bearer token, so the Android courier app cannot keep a session.
103. **Note 102 is resolved** by backend PRs 70–73: all contract operations exist (rescue courier, debt and its payment, both FAQs) and the courier app gets `accessToken` + one-time `refreshToken` (`courier-android`).
104. **Loghme Chi names (backend PR 71, D-261).** Renamed without aliases: `X-Dokoon-Client` → `X-Loghmechi-Client`, `dk_csrf` → `lc_csrf`, enum `DOKOON` → `LOGHMECHI`, `fallbackToLoghmechi`, `loghmechiCourierFee(s)/Discount/Cost/Owes`, `NOT_LOGHMECHI_ORDER`, `/r/orders/{id}/loghmechi-courier`. Release both sides together.
105. **Order actions.** `ship` (own courier, prep or ready → way) posts to `/r/orders/{id}/ship`; `deliver` on a ready pickup order posts to `/handover`. The rescue courier needs published partner terms (otherwise 503 `PARTNER_TERMS_UNAVAILABLE`) and an `Idempotency-Key`.
106. **Invite codes** are 6–12 letters/digits without a prefix (backend rule).
107. **Admin operations added from the backend (D-262).** Closing statements (`/admin/settlements/{restaurants|couriers}/{id}/finalize`), hand-paid refunds (`/admin/payments/refunds`), food reviews and their moderation rule, public texts with versioned partner terms, customer FAQs. Backend operations without a screen yet: app config, notification broadcasts, customer order reports, courier document review and expirations, forced restaurant closure/archive.
108. **Cancel requests (D-269).** Customer ticket reason `cancel_request` is always `orderRequired`; admins may rename or disable it. Unanswered ones lead `GET /admin/support/tickets` on every page (still `page`/`pageSize`); an answered one returns to the normal order and a customer follow-up lifts it again. A cancel after a failed courier rescue leaves no `COURIER_RESCUE_DIFF`, `GATEWAY_FEE` or `FAULT_CANCEL_FEE` on the restaurant and refunds the full payment including delivery.
109. **Settlement periods (D-265, D-270, backend PR 78).** Periods end on days 10, 20 and 30 of the Persian month (Tehran days; day 29 in a 29-day month; day 31 opens the next period). `periodStart` of `/admin/settlements/couriers/{id}/finalize` is the Gregorian first day of a finished period, otherwise 400 `STATEMENT_INVALID`; the restaurant close takes only orders of finished periods. The client rule is `src/lib/settlementPeriods.ts`.
110. **Gaps seen with the real server (D-273).** Backend PR 82 closed (a)–(f) and the Latin comma, settlement title and ticket reasons of (k); `courier.statusText` stays a code on purpose. The client keeps its fallbacks for an older server. Original list: (a) `Restaurant`/`RestaurantCard` never carry `deliveryProvider`, `deliveryAvailable` or `pickupAvailable`; unknown is shown as a neutral courier line. (b) `/home` sections come with an empty `title`; the client names them from `id`. (c) `GET /restaurants` ignores `q` (note 55); `/search` works. (d) No «تا X٪ تخفیف» badge on restaurants with discounted foods (note 39) and no `discount` object on `Food`, only `oldPrice`. (e) `/content/cookies` is refused with 422. (f) Food ratings are not rounded. (g) `/r/reports` `deltas` are bare signed differences; the panel puts them into words. (h) An order quote of a signed-in customer needs `addressId` (delivery) or the recipient's name and phone (pickup), else 422; the client asks only when it has them. (i) `/home`, `/restaurants` and `/search` refuse a point outside every city (422) or an unknown city (400); the client then asks again without it. (j) `PUT /r/settings` refuses its own older `defaultCourier` sent back; the panel sends only the editable fields. (k) The courier's stage in `Order.courier.statusText` is a code (`toRest`…), joined options use a Latin comma, the running settlement is titled «Open settlement» and the default ticket reasons are English. (l) `POST /c/auth/verify` has no `name`.
111. **Courier stream ticket (note 33) is in the contract now.** The server already had `POST /c/stream/ticket` and accepts nothing else on `GET /c/stream`; the app opened the socket without it and always fell back to reading offers every 10 s.
