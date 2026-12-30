import { delay, http, HttpResponse } from 'msw';
import type {
  Address,
  AddressInput,
  ApiErrorBody,
  AuthResult,
  CreateOrderResult,
  Order,
  OrderDispatch,
  NoCourierChoiceInput,
  FulfillmentOption,
  OrderDraft,
  Quote,
  Restaurant,
  User,
} from '@/api/types';
import * as D from './data';
import { createSupportMock, supportSettings } from '@/sharedMocks/support';
import { BRAND } from '@/brand';

/** Matches any origin/base, e.g. http://localhost:5173/api/v1/home or https://api.dokoon.example/v1/home */
const p = (path: string) => `*/v1${path}`;

const err = (status: number, code: string, message: string) =>
  HttpResponse.json<ApiErrorBody>({ code, message }, { status });
/** 422 VALIDATION with a field map (docs/contract-notes.md 51). */
const validation = (fields: Record<string, string>) =>
  HttpResponse.json(
    { code: 'VALIDATION', message: 'اطلاعات سفارش کامل نیست', details: { fields } },
    { status: 422 },
  );

/**
 * Dev-only failure injection: set localStorage `dk-mock-status` to e.g. "503" and every GET
 * returns that status. Lets us exercise ErrorPage kinds without a backend.
 */
function forcedStatus(): number | null {
  try {
    const v = globalThis.localStorage?.getItem('dk-mock-status');
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

/**
 * Dev-only: localStorage `dk-mock-config` (JSON) overrides GET /app/config, e.g.
 * {"maintenance":true} or {"minVersion":"99.0.0"} to see the maintenance / forced-update pages.
 */
function configOverride(): Record<string, unknown> {
  try {
    const v = globalThis.localStorage?.getItem('dk-mock-config');
    return v ? (JSON.parse(v) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const latency = () => delay(import.meta.env.MODE === 'test' ? 0 : 250);

// ---- tiny in-memory "database" for the mock (kept in localStorage in the browser demo) ----
const DB_KEY = 'dk-mock-db';
interface MockOrder {
  order: Order;
  /** ms epoch when the order became PLACED (cash: at creation; online: after payment). */
  placedMs: number | null;
  rated: boolean;
  /** NO_COURIER choice already made (D-246): WAIT keeps searching and finds a courier one step later. */
  waitedAtMs?: number;
}
interface MockDb {
  addresses: Address[];
  orders: MockOrder[];
  seq: number;
  /** Notification ids already read. */
  read: string[];
  /** Favorite restaurant ids (null = the seed data's isFavorite). */
  favs: string[] | null;
  settings: { notifyOrders: boolean; notifyPromos: boolean; notifyNews: boolean };
  /** The user who logged in last (the mock has one user at a time). null = the demo user. */
  me: User | null;
  /** Personal refund codes already used (single use, D-218). */
  usedCodes?: string[];
}
const freshDb = (): MockDb => ({
  addresses: [],
  orders: [],
  seq: 0,
  read: ['nt3'],
  favs: null,
  settings: { notifyOrders: true, notifyPromos: true, notifyNews: false },
  me: null,
});
function loadDb(): MockDb {
  try {
    const raw = globalThis.localStorage?.getItem(DB_KEY);
    return raw ? { ...freshDb(), ...(JSON.parse(raw) as Partial<MockDb>) } : freshDb();
  } catch {
    return freshDb();
  }
}
let db = loadDb();
function saveDb() {
  try {
    globalThis.localStorage?.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* ignore */
  }
}
/** The customer's tickets (D-212); the mock has one signed-in customer. */
export const customerSupport = createSupportMock({
  prefix: '',
  role: 'CUSTOMER',
  reasons: () => D.ticketReasons,
  attachments: () => customerSupportSettings().attachments,
  owner: () => D.CUSTOMER,
  order: (_owner, orderId) => {
    const o = allOrders().find((x) => x.id === orderId);
    return o ? { number: o.number ?? '', active: !FINAL_STATUSES.includes(o.status ?? '') } : null;
  },
  seed: D.seedTickets,
  retryAfterIn: 'details',
});
/** Admin support settings; localStorage `dk-mock-support` (JSON) overrides them, e.g. `{"phone":null}`. */
export const customerSupportSettings = () => supportSettings(D.supportBase, 'dk-mock-support');

/** Tests: start every case from an empty mock database. */
export function resetMockDb() {
  db = freshDb();
  customerSupport.reset();
}

const inZone = (p: { lat: number; lng: number }) => {
  const c = D.cities[0].center!;
  return Math.hypot(p.lat - c.lat, p.lng - c.lng) < 0.05;
};

/**
 * Demo progression: a placed order advances one step every 30s (mock only). Speed tests can shorten
 * it with localStorage `dk-mock-step-ms`.
 */
function stepMs(): number {
  try {
    return Number(globalThis.localStorage?.getItem('dk-mock-step-ms')) || 30_000;
  } catch {
    return 30_000;
  }
}
/**
 * Dispatch demo (D-245/D-246, notes 93/94): localStorage `dk-mock-dispatch` = `off` (default: the order has no
 * searching step, as before) | `found` (searching for one step, then a courier) | `not-found` (searching, then
 * NOT_FOUND with the three options until the customer chooses). Nothing is a client constant: real values come
 * from the server's `Order.dispatch`.
 */
export type DispatchMode = 'off' | 'found' | 'not-found';
export function dispatchMode(): DispatchMode {
  try {
    const v = globalThis.localStorage?.getItem('dk-mock-dispatch');
    return v === 'found' || v === 'not-found' ? v : 'off';
  } catch {
    return 'off';
  }
}
const SEARCH_FEE_REFUND = (o: Order) => o.totals?.fee ?? 0;
const COURIER = { name: 'رضا محمدی', phone: '09130000000' };

/**
 * Live status: one stage of the order's method every step (D-208). LOGHMECHI has six stages, RESTAURANT and
 * PICKUP five; the courier is shown only for LOGHMECHI once on the way. `step` (deprecated) still follows.
 */
function liveOrder(m: MockOrder): Order {
  const o = m.order;
  if (o.status === 'PENDING_PAYMENT' || o.status === 'CANCELED_BY_CUSTOMER' || m.placedMs == null)
    return { ...o, canCancel: false, canRate: false, urgentCallUntil: null };
  const method = D.methodOf(o);
  const mode = dispatchMode();
  const search = method === 'LOGHMECHI' && mode !== 'off';
  const keys = D.stageKeys(method, search);
  const ms = stepMs();
  const searchAt = keys.indexOf('FINDING_COURIER');
  // not-found: the order stays in the searching step until the customer picks (WAIT: one more searching step).
  const frozen = search && mode === 'not-found' && m.waitedAtMs === undefined;
  const elapsed = Math.floor((Date.now() - m.placedMs) / ms);
  const i = Math.min(keys.length - 1, frozen ? Math.min(elapsed, searchAt) : elapsed);
  const key = keys[i];
  let dispatch: OrderDispatch | null = null;
  if (search) {
    const startedAt = new Date(m.placedMs + searchAt * ms).toISOString();
    if (i < searchAt) dispatch = null;
    else if (key === 'FINDING_COURIER' && frozen && elapsed >= searchAt + 1)
      dispatch = {
        state: 'NOT_FOUND',
        startedAt,
        options: ['WAIT', 'PICKUP', 'CANCEL'],
        deliveryFeeRefund: SEARCH_FEE_REFUND(o),
      };
    else if (key === 'FINDING_COURIER') dispatch = { state: 'SEARCHING', startedAt };
    else dispatch = { state: 'FOUND', startedAt };
  }
  const delivered = key === 'DELIVERED';
  const graceMs = customerSupportSettings().activeOrderGraceMinutes * 60_000;
  const end = delivered ? m.placedMs + i * ms : Date.now();
  return {
    ...o,
    step: D.STEP_OF[key],
    status: key === 'FINDING_COURIER' ? 'PREPARING' : key,
    stages: D.stagesFor(method, key, m.placedMs, ms, search),
    dispatch,
    courier: method === 'LOGHMECHI' && (key === 'ON_THE_WAY' || delivered) ? COURIER : null,
    paymentStatus: o.payMethod === 'cash' ? (delivered ? 'cash_collected' : 'cash_due') : o.paymentStatus,
    urgentCallUntil: new Date(end + graceMs).toISOString(),
    canCancel: i === 0,
    canRate: delivered && !m.rated,
  };
}
const findOrder = (id: unknown) => db.orders.find((m) => m.order.id === id);
const favIds = () => db.favs ?? D.restaurantCards.filter((r) => r.isFavorite).map((r) => r.id!);
const unread = () => D.notifications.filter((n) => !db.read.includes(n.id)).length;
/** Every order the mock knows, with live status (newest first). */
const allOrders = (): Order[] => [...db.orders.map(liveOrder).reverse(), ...D.orders];
const FINAL_STATUSES = ['DELIVERED', 'CANCELED_BY_CUSTOMER', 'REJECTED', 'EXPIRED', 'PAYMENT_FAILED'];

/**
 * The restaurant's current delivery settings as the server knows them. Dev/E2E: localStorage
 * `dk-mock-delivery` (JSON per restaurant id, e.g. `{"naghsh":{"deliveryProvider":"RESTAURANT","fee":30000}}`)
 * changes them, so a quote the customer saw can go stale (409 FULFILLMENT_CHANGED).
 */
function deliveryOf(r: Restaurant | undefined) {
  let o: Partial<{
    deliveryProvider: Restaurant['deliveryProvider'];
    fee: number;
    radiusKm: number;
    allowCash: boolean;
  }> = {};
  try {
    o =
      (JSON.parse(globalThis.localStorage?.getItem('dk-mock-delivery') ?? '{}') as Record<string, typeof o>)[
        r?.id ?? ''
      ] ?? {};
  } catch {
    /* ignore */
  }
  return {
    provider: (o.deliveryProvider !== undefined ? o.deliveryProvider : r?.deliveryProvider) ?? null,
    fee: o.fee ?? r?.fee ?? 0,
    radiusKm: o.radiusKm ?? D.OWN_COURIER_RADIUS_KM[r?.id ?? ''] ?? null,
    allowCash: o.allowCash ?? !!r?.allowCash,
  };
}

/** Great-circle distance in km (the server's own-courier range check, D-214). */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const refundUsable = (code: string | undefined) =>
  !!code && code === D.refundPromo.code && !(db.usedCodes ?? []).includes(code);

function quote(draft: OrderDraft): Quote {
  const r = D.restaurants.find((x) => x.id === draft.restaurantId);
  const lines = draft.lines.map((l) => {
    const found = D.foods.find((x) => x.id === l.foodId);
    const f = found && D.liveFood(found);
    const opts = (f?.optionGroups ?? [])
      .flatMap((g) => g.options ?? [])
      .filter((o) => l.optionIds?.includes(o.id!));
    const unit = (f?.price ?? 0) + opts.reduce((s, o) => s + (o.priceDelta ?? 0), 0);
    return {
      foodId: l.foodId,
      title: f?.title,
      qty: l.qty,
      unitPrice: unit,
      total: unit * l.qty,
      available: f?.available ?? false,
    };
  });
  const itemsTotal = lines.reduce((s, l) => s + l.total, 0);
  const refund = refundUsable(draft.promoCode);
  const promoOk = draft.promoCode === 'LOGHME10' || draft.promoCode === 'FIRST20' || refund;
  const discount = refund
    ? Math.min(D.refundPromo.amount ?? 0, itemsTotal)
    : promoOk
      ? Math.min(Math.round(itemsTotal * (draft.promoCode === 'FIRST20' ? 0.2 : 0.1)), 50000)
      : 0;

  // Both options, always (D-207): DELIVERY with the restaurant's provider, PICKUP without a fee.
  const d = deliveryOf(r);
  const address = db.addresses.find((a) => a.id === draft.addressId);
  const outOfRange =
    d.provider === 'RESTAURANT' &&
    !!address?.location &&
    !!r?.location &&
    d.radiusKm !== null &&
    km(address.location, r.location as { lat: number; lng: number }) > d.radiusKm;
  const deliveryOption: FulfillmentOption = {
    fulfillmentType: 'DELIVERY',
    deliveryProvider: d.provider,
    available: d.provider !== null && !outOfRange,
    unavailableCode:
      d.provider === null ? 'DELIVERY_UNAVAILABLE' : outOfRange ? 'OUT_OF_DELIVERY_RANGE' : null,
    unavailableMessage:
      d.provider === null
        ? 'این رستوران فعلاً ارسال ندارد؛ می‌توانید حضوری تحویل بگیرید'
        : outOfRange
          ? 'خارج از محدودهٔ ارسال این رستوران'
          : null,
    deliveryFee: d.fee,
    total: itemsTotal + d.fee - discount,
    etaMin: r?.etaMin,
    etaMax: r?.etaMax,
  };
  const prep = D.PICKUP_ETA[r?.id ?? ''] ?? [r?.etaMin ?? 0, r?.etaMax ?? 0];
  const pickupOption: FulfillmentOption = {
    fulfillmentType: 'PICKUP',
    deliveryProvider: null,
    available: true,
    unavailableCode: null,
    unavailableMessage: null,
    deliveryFee: 0,
    total: itemsTotal - discount,
    etaMin: prep[0],
    etaMax: prep[1],
  };
  const type = draft.fulfillmentType ?? 'DELIVERY';
  const chosen = type === 'PICKUP' ? pickupOption : deliveryOption;
  return {
    lines,
    itemsTotal,
    deliveryFee: chosen.deliveryFee,
    discount,
    total: chosen.total,
    promo: draft.promoCode
      ? promoOk
        ? { status: 'ok', message: 'کد تخفیف اعمال شد' }
        : { status: 'err', message: 'کد تخفیف معتبر نیست' }
      : { status: 'none', message: '' },
    etaMin: chosen.etaMin,
    etaMax: chosen.etaMax,
    payMethods: d.allowCash ? ['online', 'cash'] : ['online'],
    // The fulfillment state the customer saw (POST /orders answers 409 FULFILLMENT_CHANGED when it moved).
    quoteId: `q-${r?.id}-${type}-${d.provider}-${chosen.deliveryFee}-${chosen.available ? 1 : 0}`,
    fulfillmentType: type,
    deliveryProvider: type === 'PICKUP' ? null : d.provider,
    fulfillmentOptions: [deliveryOption, pickupOption],
    pickup:
      type === 'PICKUP' && r
        ? { address: r.address, location: r.location, restaurantPhone: r.phone ?? null }
        : null,
  };
}

export const handlers = [
  // Failure injection runs first for GETs.
  http.get(p('/*'), async () => {
    const s = forcedStatus();
    if (s) {
      await latency();
      return err(s, 'MOCK_FORCED', 'خطای ساختگی');
    }
    return undefined;
  }),

  http.get(p('/app/config'), () => HttpResponse.json({ ...D.appConfig, ...configOverride() })),
  http.get(p('/cities'), () => HttpResponse.json(D.cities)),

  http.post(p('/auth/otp/request'), async ({ request }) => {
    const { phone } = (await request.json()) as { phone: string };
    if (!/^09\d{9}$/.test(phone)) return err(400, 'PHONE_INVALID', 'شماره نامعتبر است');
    return HttpResponse.json({ resendAfterSec: 120, codeLength: 4 });
  }),
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    const { code, phone } = (await request.json()) as { code: string; phone: string };
    await latency();
    if (code !== '1234') return err(400, 'OTP_INVALID', 'کد واردشده درست نیست');
    const isNewUser = phone !== D.user.phone;
    db.me = isNewUser ? { id: 'u-new', phone } : { ...D.user, phone };
    saveDb();
    const body: AuthResult = {
      accessToken: 'mock-access',
      refreshToken: 'mock-refresh',
      expiresInSec: 3600,
      isNewUser,
      // A new account has no name yet (collected on the setup screen).
      user: isNewUser ? { id: 'u-new', phone } : { ...D.user, phone },
    };
    return HttpResponse.json(body);
  }),
  http.post(p('/auth/refresh'), () =>
    HttpResponse.json<AuthResult>({
      accessToken: 'mock-access-2',
      refreshToken: 'mock-refresh-2',
      expiresInSec: 3600,
    }),
  ),
  http.post(p('/auth/logout'), () => new HttpResponse(null, { status: 204 })),

  http.get(p('/me'), () =>
    HttpResponse.json({
      ...(db.me ?? D.user),
      unreadNotifications: unread(),
      activeOrders: allOrders().filter(
        (o) => o.status !== 'PENDING_PAYMENT' && !FINAL_STATUSES.includes(o.status ?? ''),
      ).length,
    }),
  ),
  http.patch(p('/me'), async ({ request }) => {
    const patch = (await request.json()) as { name?: string; referralCode?: string; cityId?: string };
    if (patch.referralCode && !/^[A-Za-z0-9]{6,12}$/.test(patch.referralCode))
      return err(400, 'REF_INVALID', 'کد معرف معتبر نیست.');
    const me = db.me ?? { ...D.user };
    db.me = {
      ...me,
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.cityId ? { cityId: patch.cityId } : {}),
    };
    saveDb();
    return HttpResponse.json(db.me);
  }),
  http.get(p('/addresses'), () => HttpResponse.json({ items: db.addresses, nextCursor: null })),
  http.post(p('/addresses'), async ({ request }) => {
    const input = (await request.json()) as AddressInput;
    if (!input.title || !input.fullText || !input.location || !input.recipientName || !input.recipientPhone)
      return err(400, 'VALIDATION', 'اطلاعات آدرس کامل نیست');
    if (!inZone(input.location))
      return err(422, 'OUT_OF_ZONE', `این محل خارج از محدوده‌ی سرویس ${BRAND.name} است`);
    const a: Address = { ...input, id: `a${++db.seq}`, inZone: true };
    db.addresses = [...db.addresses, a];
    saveDb();
    return HttpResponse.json(a, { status: 201 });
  }),
  http.delete(p('/addresses/:id'), ({ params }) => {
    db.addresses = db.addresses.filter((a) => a.id !== params.id);
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/geo/zone-check'), ({ request }) => {
    const u = new URL(request.url);
    const lat = Number(u.searchParams.get('lat'));
    const lng = Number(u.searchParams.get('lng'));
    const ok = inZone({ lat, lng });
    return HttpResponse.json({ inZone: ok, cityId: ok ? 'shahreza' : undefined });
  }),

  http.get(p('/home'), async () => {
    await latency();
    return HttpResponse.json(D.home);
  }),
  http.get(p('/restaurants'), async ({ request }) => {
    await latency();
    const q = new URL(request.url).searchParams;
    const category = q.get('category');
    const tags = q.getAll('tags');
    const minRating = Number(q.get('minRating') ?? 0);
    // Contract note 55: text in the name, subtitle or a dish of the menu.
    const text = (q.get('q') ?? '').trim();
    const matches = (r: (typeof D.restaurantCards)[number]) =>
      !text ||
      !!r.name?.includes(text) ||
      !!r.sub?.includes(text) ||
      (D.menus[r.id!] ?? []).some((c) => (c.foods ?? []).some((f) => f.title?.includes(text)));
    let items = D.restaurantCards.filter((r) => {
      const meta = D.restaurantMeta[r.id!];
      if (!matches(r)) return false;
      if (category && meta.category !== category) return false;
      if (q.get('openNow') === 'true' && !r.open) return false;
      if (q.get('hasDiscount') === 'true' && !r.offer && !D.maxFoodDiscount(r.id!)) return false;
      if (minRating && (r.rating ?? 0) < minRating) return false;
      if (tags.length && !tags.some((t) => meta.tags.includes(t))) return false;
      return true;
    });
    const sort = q.get('sort');
    const by: Record<string, (r: (typeof items)[number]) => number> = {
      rating: (r) => -(r.rating ?? 0),
      eta: (r) => r.etaMin ?? 0,
      fee: (r) => r.fee ?? 0,
      distance: (r) => r.distanceKm ?? 0,
    };
    if (sort && by[sort]) items = [...items].sort((a, b) => by[sort](a) - by[sort](b));
    // Cursor = offset into the filtered list (opaque to the app).
    const from = Number(q.get('cursor') ?? 0) || 0;
    const limit = Number(q.get('limit') ?? 20) || 20;
    const to = from + limit;
    return HttpResponse.json({
      items: items.slice(from, to),
      nextCursor: to < items.length ? String(to) : null,
    });
  }),
  http.put(p('/favorites/restaurants/:id'), ({ params }) => {
    db.favs = [...new Set([...favIds(), String(params.id)])];
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(p('/favorites/restaurants/:id'), ({ params }) => {
    db.favs = favIds().filter((id) => id !== params.id);
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/favorites/restaurants'), () =>
    HttpResponse.json({
      items: D.restaurantCards
        .filter((r) => favIds().includes(r.id!))
        .map((r) => ({ ...r, isFavorite: true })),
      nextCursor: null,
    }),
  ),
  http.get(p('/restaurants/:id'), ({ params }) => {
    const r = D.restaurants.find((x) => x.id === params.id);
    // The heart reflects the user's favourites (PUT/DELETE /favorites/restaurants/{id}).
    return r
      ? HttpResponse.json({ ...r, isFavorite: favIds().includes(r.id!) })
      : err(404, 'NOT_FOUND', 'رستوران پیدا نشد');
  }),
  http.get(p('/restaurants/:id/menu'), ({ params }) =>
    HttpResponse.json(
      (D.menus[String(params.id)] ?? []).map((c) => ({
        ...c,
        foods: (c.foods ?? []).map((f) => D.liveFood(f)),
      })),
    ),
  ),
  http.get(p('/foods/:id'), ({ params }) => {
    const f = D.foods.find((x) => x.id === params.id);
    return f ? HttpResponse.json(D.liveFood(f)) : err(404, 'NOT_FOUND', 'غذا پیدا نشد');
  }),
  http.get(p('/foods/:id/reviews'), ({ params, request }) => {
    const f = D.foods.find((x) => x.id === params.id);
    if (!f) return err(404, 'NOT_FOUND', 'غذا پیدا نشد');
    if (!f.reviews)
      return HttpResponse.json({
        average: 0,
        count: 0,
        distribution: [0, 0, 0, 0, 0],
        items: [],
        nextCursor: null,
      });
    const from = Number(new URL(request.url).searchParams.get('cursor') ?? 0);
    const all = D.reviewPage.items ?? [];
    const to = from + D.REVIEW_PAGE_SIZE;
    return HttpResponse.json({
      ...D.reviewPage,
      items: all.slice(from, to),
      nextCursor: to < all.length ? String(to) : null,
    });
  }),
  http.post(p('/foods/:id/reviews'), async ({ request }) => {
    const body = (await request.json()) as { stars?: number; text?: string };
    if (!body.stars || body.stars < 1 || body.stars > 5 || (body.text?.length ?? 0) > 500)
      return err(422, 'VALIDATION', 'امتیاز باید بین ۱ تا ۵ باشد');
    return new HttpResponse(null, { status: 201 });
  }),
  http.get(p('/search'), ({ request }) => {
    const q = new URL(request.url).searchParams.get('q') ?? '';
    return HttpResponse.json({
      restaurants: D.restaurantCards.filter((r) => r.name!.includes(q) || r.sub!.includes(q)),
      foods: D.foods
        .filter((f) => f.title!.includes(q))
        .map((f) => ({
          food: D.liveFood(f),
          restaurant: D.restaurantCards.find((r) => r.id === f.restaurantId),
        })),
    });
  }),
  http.get(p('/search/suggestions'), () =>
    HttpResponse.json({ recent: ['کباب'], popular: ['کباب', 'پیتزا', 'برگر'] }),
  ),
  http.get(p('/campaigns'), () => HttpResponse.json(D.campaigns)),
  http.get(p('/campaigns/:id'), ({ params }) => {
    const c = D.campaigns.find((x) => x.id === params.id);
    return c ? HttpResponse.json(c) : err(404, 'NOT_FOUND', 'کمپین پیدا نشد');
  }),
  // Public codes plus the user's own unused refund codes (D-218).
  http.get(p('/promos'), () =>
    HttpResponse.json([...D.promos, ...(refundUsable(D.refundPromo.code) ? [D.refundPromo] : [])]),
  ),

  http.post(p('/checkout/quote'), async ({ request }) => {
    const draft = (await request.json()) as OrderDraft;
    // The server prices a signed-in customer only with an address (delivery) or a name and phone (pickup).
    if (request.headers.get('Authorization')) {
      if (draft.fulfillmentType === 'PICKUP') {
        if (!(draft.recipient?.name && draft.recipient.phone))
          return validation({ recipient: 'نام و شماره‌ی تحویل‌گیرنده را بنویسید' });
      } else if (!draft.addressId) return validation({ addressId: 'آدرس را انتخاب کنید' });
    }
    return HttpResponse.json(quote(draft));
  }),
  http.post(p('/orders'), async ({ request }) => {
    if (!request.headers.get('Idempotency-Key'))
      return err(400, 'IDEMPOTENCY_KEY_REQUIRED', 'کلید یکتایی ارسال نشد');
    const draft = (await request.json()) as OrderDraft;
    const q = quote(draft);
    const type = draft.fulfillmentType ?? 'DELIVERY';
    // Conditional fields (OrderDraft if/then): PICKUP needs name + phone, DELIVERY an address.
    if (type === 'PICKUP' && !(draft.recipient?.name && /^09\d{9}$/.test(draft.recipient.phone ?? '')))
      return validation({ recipient: 'نام و شماره‌ی تحویل‌گیرنده را بنویسید' });
    if (type === 'DELIVERY' && !draft.addressId) return validation({ addressId: 'آدرس را انتخاب کنید' });
    // The restaurant's method, fee or range changed since the quote the customer confirmed (D-207).
    if (draft.quoteId && draft.quoteId !== q.quoteId)
      return HttpResponse.json(
        {
          code: 'FULFILLMENT_CHANGED',
          message: 'روش یا هزینه‌ی ارسال این رستوران تغییر کرده است؛ دوباره بررسی و تأیید کنید',
          details: { quote: q },
        },
        { status: 409 },
      );
    const option = q.fulfillmentOptions!.find((f) => f.fulfillmentType === type)!;
    if (!option.available)
      return err(422, option.unavailableCode ?? 'DELIVERY_UNAVAILABLE', option.unavailableMessage ?? '');
    // Cash off for this restaurant (also at its debt cap, D-219) — the reason is never told to customers.
    if (draft.payMethod === 'cash' && !q.payMethods?.includes('cash'))
      return err(422, 'CASH_NOT_ALLOWED', 'پرداخت نقدی برای این سفارش ممکن نیست');
    if (refundUsable(draft.promoCode)) db.usedCodes = [...(db.usedCodes ?? []), draft.promoCode!];
    const online = draft.payMethod === 'online';
    const number = String(10300 + ++db.seq);
    const order: Order = {
      id: `o${number}`,
      number,
      status: online ? 'PENDING_PAYMENT' : 'PLACED',
      step: 0,
      fulfillmentType: type,
      deliveryProvider: type === 'PICKUP' ? null : q.deliveryProvider,
      pickup: q.pickup,
      urgentCallUntil: null,
      restaurant: D.restaurantCards.find((r) => r.id === draft.restaurantId),
      courier: null,
      lines: q.lines as unknown as Order['lines'],
      address: type === 'PICKUP' ? undefined : db.addresses.find((a) => a.id === draft.addressId),
      recipient: (draft.recipient ?? { mode: 'self' }) as Order['recipient'],
      note: draft.note ?? '',
      payMethod: draft.payMethod,
      paymentStatus: online ? 'pending' : 'cash_due',
      totals: { items: q.itemsTotal, fee: q.deliveryFee, discount: q.discount, total: q.total },
      etaMin: q.etaMin,
      etaMax: q.etaMax,
      placedAt: new Date().toISOString(),
      canCancel: !online,
      canRate: false,
    };
    db.orders = [...db.orders, { order, placedMs: online ? null : Date.now(), rated: false }];
    saveDb();
    const body: CreateOrderResult = {
      order,
      payment: online
        ? {
            provider: 'zibal',
            redirectUrl: `mock-gateway://${order.id}`,
            expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          }
        : null,
    };
    return HttpResponse.json(body, { status: 201 });
  }),
  http.get(p('/orders'), ({ request }) => {
    const tab = new URL(request.url).searchParams.get('tab');
    const items = allOrders().filter((o) => {
      if (o.status === 'PENDING_PAYMENT') return false;
      const final = FINAL_STATUSES.includes(o.status ?? '');
      return tab === 'past' ? final : tab === 'active' ? !final : true;
    });
    return HttpResponse.json({ items, nextCursor: null });
  }),
  http.get(p('/orders/:id/reorder'), ({ params }) => {
    const o = allOrders().find((x) => x.id === params.id);
    if (!o) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    const lines = (o.lines as unknown as { foodId: string; qty: number }[]).map((l) => ({
      foodId: l.foodId,
      qty: l.qty,
    }));
    return HttpResponse.json(
      quote({ restaurantId: o.restaurant?.id ?? '', lines, addressId: '', payMethod: 'online' }),
    );
  }),
  http.get(p('/orders/:id'), ({ params }) => {
    const m = findOrder(params.id);
    if (m) return HttpResponse.json(liveOrder(m));
    const o = D.orders.find((x) => x.id === params.id);
    return o ? HttpResponse.json(o) : err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
  }),
  // Mock of the server side of the gateway return: the real server verifies with the gateway, then
  // redirects the user. The fake gateway screen calls it directly, then re-reads the order.
  http.get(p('/payments/callback/:provider'), ({ request }) => {
    const q = new URL(request.url).searchParams;
    const m = findOrder(q.get('orderId'));
    if (!m) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    if (m.order.status === 'PENDING_PAYMENT') {
      if (q.get('result') === 'ok') {
        m.order = { ...m.order, status: 'PLACED', paymentStatus: 'paid', placedAt: new Date().toISOString() };
        m.placedMs = Date.now();
      } else m.order = { ...m.order, paymentStatus: 'failed' };
      saveDb();
    }
    return HttpResponse.json({ orderId: m.order.id, result: q.get('result') });
  }),
  http.post(p('/orders/:id/payment/retry'), ({ params }) => {
    const m = findOrder(params.id);
    if (!m || m.order.status !== 'PENDING_PAYMENT')
      return err(409, 'NOT_PAYABLE', 'این سفارش قابل پرداخت نیست');
    m.order = { ...m.order, paymentStatus: 'pending' };
    saveDb();
    return HttpResponse.json({
      provider: 'zibal',
      redirectUrl: `mock-gateway://${m.order.id}`,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
  }),
  http.post(p('/orders/:id/cancel'), async ({ params, request }) => {
    const m = findOrder(params.id);
    if (!m) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    const body = (await request.json()) as { reasonId?: string };
    if (!body.reasonId) return err(400, 'VALIDATION', 'دلیل لغو را انتخاب کنید');
    if (!liveOrder(m).canCancel)
      return err(409, 'NOT_CANCELABLE', 'رستوران سفارش را پذیرفته و دیگر قابل لغو نیست');
    m.order = {
      ...m.order,
      status: 'CANCELED_BY_CUSTOMER',
      paymentStatus: m.order.payMethod === 'online' ? 'refunded' : 'none',
    };
    m.placedMs = null;
    saveDb();
    return HttpResponse.json({});
  }),
  http.post(p('/orders/:id/no-courier-choice'), async ({ params, request }) => {
    if (!request.headers.get('Idempotency-Key'))
      return err(400, 'IDEMPOTENCY_KEY_REQUIRED', 'کلید یکتایی ارسال نشد');
    const m = findOrder(params.id);
    if (!m) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    const { choice } = (await request.json()) as NoCourierChoiceInput;
    if (!choice || !['WAIT', 'PICKUP', 'CANCEL'].includes(choice))
      return validation({ choice: 'یکی از گزینه‌ها را انتخاب کنید' });
    const live = liveOrder(m);
    if (live.dispatch?.state === 'FOUND') return err(409, 'COURIER_FOUND', 'پیک پیدا شد');
    if (live.dispatch?.state !== 'NOT_FOUND')
      return err(409, 'INVALID_TRANSITION', 'این گزینه دیگر ممکن نیست');
    if (choice === 'WAIT') {
      m.waitedAtMs = Date.now();
      m.placedMs = Date.now() - D.stageKeys('LOGHMECHI', true).indexOf('FINDING_COURIER') * stepMs();
    } else if (choice === 'PICKUP') {
      const r = D.restaurants.find((x) => x.id === m.order.restaurant?.id);
      const fee = m.order.totals?.fee ?? 0;
      const online = m.order.payMethod === 'online';
      m.order = {
        ...m.order,
        fulfillmentType: 'PICKUP',
        deliveryProvider: null,
        address: undefined,
        pickup: r ? { address: r.address, location: r.location, restaurantPhone: r.phone ?? null } : null,
        totals: {
          ...m.order.totals,
          fee: 0,
          total: (m.order.totals?.total ?? 0) - fee,
          refunded: online ? fee : 0,
        },
      };
      // The order continues as a PICKUP order from «آمادهٔ تحویل».
      m.placedMs = Date.now() - 3 * stepMs();
      m.waitedAtMs = undefined;
    } else {
      const online = m.order.payMethod === 'online';
      m.order = {
        ...m.order,
        status: 'CANCELED_BY_CUSTOMER',
        paymentStatus: online ? 'refunded' : 'none',
        totals: { ...m.order.totals, refunded: online ? (m.order.totals?.total ?? 0) : 0 },
      };
      m.placedMs = null;
    }
    saveDb();
    return HttpResponse.json(liveOrder(m));
  }),
  http.post(p('/orders/:id/rating'), async ({ params, request }) => {
    const m = findOrder(params.id);
    if (!m) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    const body = (await request.json()) as { restaurantStars?: number };
    if (!body.restaurantStars) return err(400, 'VALIDATION', 'امتیاز رستوران الزامی است');
    if (!liveOrder(m).canRate)
      return err(409, 'NOT_RATEABLE', 'این سفارش قبلاً امتیاز گرفته یا هنوز تحویل نشده است');
    m.rated = true;
    saveDb();
    return new HttpResponse(null, { status: 201 });
  }),
  http.get(p('/notifications'), () =>
    HttpResponse.json({
      items: D.notifications.map((n) => ({ ...n, read: db.read.includes(n.id) })),
      nextCursor: null,
    }),
  ),
  http.post(p('/notifications/read'), async ({ request }) => {
    const body = (await request.json()) as { ids?: string[]; all?: boolean };
    const ids = body.all ? D.notifications.map((n) => n.id) : (body.ids ?? []);
    db.read = [...new Set([...db.read, ...ids])];
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/me/settings'), () => HttpResponse.json(db.settings)),
  http.put(p('/me/settings'), async ({ request }) => {
    db.settings = { ...db.settings, ...((await request.json()) as Partial<MockDb['settings']>) };
    saveDb();
    return HttpResponse.json(db.settings);
  }),
  http.delete(p('/me'), () => {
    db = freshDb();
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/support/info'), () => {
    // Signed in: the order the urgent-call card is for (active, or finished within the grace window).
    const now = Date.now();
    const o = allOrders().find(
      (x) =>
        x.status !== 'PENDING_PAYMENT' &&
        !!x.urgentCallUntil &&
        Date.parse(x.urgentCallUntil) > now &&
        x.status !== 'CANCELED_BY_CUSTOMER',
    );
    return HttpResponse.json({
      ...customerSupportSettings(),
      ...D.supportInfo,
      activeOrder: o
        ? {
            id: o.id,
            number: o.number,
            status: o.status,
            fulfillmentType: o.fulfillmentType,
            urgentCallUntil: o.urgentCallUntil,
          }
        : null,
    });
  }),
  ...customerSupport.handlers,
  http.get(p('/content/:key'), ({ params }) => {
    const c = D.content[String(params.key)];
    return c ? HttpResponse.json(c) : err(404, 'NOT_FOUND', 'صفحه پیدا نشد');
  }),
  http.get(p('/me/invite'), () => HttpResponse.json(D.invite)),
  http.post(p('/partner-requests'), async ({ request }) => {
    const b = (await request.json()) as { kind?: string; name?: string; phone?: string; cityId?: string };
    if (!b.kind || !b.name || !b.phone || !b.cityId) return err(400, 'VALIDATION', 'اطلاعات کامل نیست');
    if (!/^09\d{9}$/.test(b.phone)) return err(400, 'PHONE_INVALID', 'شماره موبایل معتبر نیست');
    return new HttpResponse(null, { status: 201 });
  }),
  http.post(p('/uploads'), async ({ request }) => {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof Blob)) return err(400, 'VALIDATION', 'فایلی ارسال نشد');
    if (file.size > 5 * 1024 * 1024) return err(413, 'TOO_LARGE', 'حجم عکس باید کمتر از ۵ مگابایت باشد');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return err(415, 'TYPE', 'فقط عکس jpeg، png یا webp');
    db.seq += 1;
    return HttpResponse.json({ id: `up${db.seq}`, url: `mock-upload://up${db.seq}` }, { status: 201 });
  }),
];
