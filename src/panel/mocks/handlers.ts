import { delay, http, HttpResponse } from 'msw';
import { isActive, validateDiscount } from '@/lib/discount';
import { createSupportMock, supportSettings } from '@/sharedMocks/support';
import type {
  ApiErrorBody,
  DayHours,
  FoodInput,
  MenuCategory,
  RegistrationStatus,
  RestaurantAuth,
  RestaurantSettings,
} from '../api/types';
import { orderFinance } from '@/sharedMocks/finance';
import * as D from './data';
import {
  db,
  expireDue,
  listOrders,
  present,
  resetPanelMockDb as resetDb,
  setDebt,
  transition,
  type Transition,
} from './db';
import { BRAND } from '@/brand';

/** Tickets of this restaurant (D-212); one restaurant per mock session. */
export const panelSupport = createSupportMock({
  prefix: '/r',
  role: 'RESTAURANT',
  reasons: () => D.ticketReasons,
  attachments: () => panelSupportSettings().attachments,
  owner: () => D.OWNER,
  order: (_owner, orderId) => {
    const o = db.orders.find((x) => x.id === orderId);
    return o ? { number: o.no!, active: ['new', 'prep', 'ready', 'way'].includes(o.status!) } : null;
  },
  seed: D.seedTickets,
  retryAfterIn: 'top',
});
/** Admin support settings; localStorage `dk-mock-support` (JSON) overrides them, e.g. `{"phone":null}`. */
export const panelSupportSettings = () => supportSettings(D.supportBase, 'dk-mock-support');

/** Tests: start every case from the seed data. */
export function resetPanelMockDb() {
  resetDb();
  panelSupport.reset();
}

/**
 * MSW handlers for the restaurant contract (restaurant/dokoon-restaurant-openapi.yaml). Mock/demo builds
 * and tests only. Every operation is covered and checked against the contract in handlers.test.ts.
 */
const p = (path: string) => `*/v1${path}`;
const err = (status: number, code: string, message: string) =>
  HttpResponse.json<ApiErrorBody>({ code, message }, { status });
const noContent = () => new HttpResponse(null, { status: 204 });
const latency = () => delay(import.meta.env.MODE === 'test' ? 0 : 250);

/** D-131: the server ends a discount at `endsAt` by itself. */
function dropEndedDiscounts() {
  for (const f of db.foods) if (f.discount && !isActive(f.discount.endsAt)) f.discount = null;
}
/** Server rules for `discount` (409 DISCOUNT_INVALID); null when valid. */
function discountError(price: number, discount: FoodInput['discount']) {
  if (!discount) return null;
  const bad =
    validateDiscount(price, discount.price).error ?? (!isActive(discount.endsAt) && 'زمان پایان گذشته است');
  return bad ? err(409, 'DISCOUNT_INVALID', bad) : null;
}

function readLocal(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
/** Dev-only: localStorage `dk-mock-status` (e.g. "503") makes every GET fail with that status. */
const forcedStatus = () => Number(readLocal('dk-mock-status')) || null;
/** Dev-only: localStorage `dk-mock-config` (JSON) overrides GET /app/config (maintenance / update pages). */
function configOverride(): Record<string, unknown> {
  try {
    return JSON.parse(readLocal('dk-mock-config') ?? '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}

const RESEND_SEC = 120;
let tokenSeq = 0;
/** Mock tokens carry the phone (`r-access-<seq>-<phone>`) so a reload still knows the demo status. */
const phoneOf = (token: string | null | undefined) => /-(09\d{9})$/.exec(token ?? '')?.[1] ?? null;
const statusOf = (phone: string | null): D.DemoStatus | 'active' =>
  (phone && (db.registrations[phone] ?? D.DEMO_STATUS_PHONES[phone])) || 'active';
function auth(phone: string | null): RestaurantAuth {
  tokenSeq += 1;
  const tail = phone ? `-${phone}` : '';
  return {
    accessToken: `r-access-${tokenSeq}${tail}`,
    refreshToken: `r-refresh-${tokenSeq}${tail}`,
    // 'new' is not in the contract enum yet (contract-notes 26).
    status: statusOf(phone) as RestaurantAuth['status'],
  };
}
const bearerPhone = (request: Request) =>
  phoneOf(request.headers.get('Authorization')?.replace(/^Bearer\s+/i, ''));

const findOrder = (id: string) => db.orders.find((o) => o.id === id);
const orderAction = (action: Transition) =>
  http.post(p(`/r/orders/:id/${action}`), async ({ params, request }) => {
    await latency();
    expireDue();
    const order = findOrder(String(params.id));
    if (!order) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    // Idempotency-Key: a repeated key returns the first result, never a second transition.
    const key = request.headers.get('Idempotency-Key');
    const replayKey = key ? `${action}:${order.id}:${key}` : null;
    if (replayKey && db.transitions[replayKey]) return HttpResponse.json(present(order));
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const arg: { prepMinutes?: number; addMinutes?: number; reason?: string } = {};
    if (action === 'accept') {
      const m = Number(body.prepMinutes);
      if (!Number.isInteger(m) || m < 5 || m > 120)
        return err(400, 'PREP_INVALID', 'زمان آماده‌سازی باید بین ۵ تا ۱۲۰ دقیقه باشد');
      arg.prepMinutes = m;
    }
    if (action === 'extend') {
      const m = Number(body.addMinutes);
      if (!Number.isInteger(m) || m < 1 || m > 30)
        return err(400, 'EXTEND_INVALID', 'زمان اضافه نامعتبر است');
      arg.addMinutes = m;
    }
    if (action === 'reject' || action === 'cancel') {
      const reason = D.rejectReasons.find((r) => r.id === body.reasonId);
      if (!reason) return err(400, 'REASON_INVALID', 'دلیل را انتخاب کنید');
      // A reason must apply to the order's method (D-208): «آدرس خارج از محدوده» never for PICKUP.
      if (!reason.appliesTo.includes(order.fulfillmentType ?? 'DELIVERY'))
        return err(422, 'REASON_INVALID', 'این دلیل برای این سفارش نیست');
      arg.reason = reason.label;
    }
    const result = transition(order, action, arg);
    if (!result.ok)
      return result.code === 'ALREADY_ANSWERED'
        ? err(409, 'ALREADY_ANSWERED', 'این سفارش در دستگاه دیگری پاسخ داده شد')
        : err(409, 'INVALID_TRANSITION', 'وضعیت این سفارش تغییر کرده است؛ صفحه را تازه کنید');
    if (replayKey) db.transitions[replayKey] = order.id!;
    return HttpResponse.json(present(order));
  });

/** Settings rules of the server (422 VALIDATION with a fields map). */
function deliveryErrors(s: Partial<RestaurantSettings>, current: RestaurantSettings | null) {
  const fields: Record<string, string> = {};
  if ('deliveryProvider' in s && s.deliveryProvider === null && current?.deliveryProvider)
    fields.deliveryProvider = 'روش ارسال را انتخاب کنید';
  if (s.deliveryProvider === 'RESTAURANT') {
    const limits = current?.ownCourierLimits ?? D.settings.ownCourierLimits ?? null;
    const fee = s.ownCourierFee;
    const km = s.ownCourierRadiusKm;
    if (typeof fee !== 'number' || !Number.isInteger(fee) || fee < 0)
      fields.ownCourierFee = 'هزینه‌ی ارسال را بنویسید';
    else if (limits && fee > limits.maxFee) fields.ownCourierFee = 'هزینه‌ی ارسال از سقف مجاز بیشتر است';
    if (typeof km !== 'number' || !(km > 0)) fields.ownCourierRadiusKm = 'محدوده‌ی ارسال را بنویسید';
    else if (limits && km > limits.maxRadiusKm)
      fields.ownCourierRadiusKm = 'محدوده‌ی ارسال از سقف مجاز بیشتر است';
  }
  return Object.keys(fields).length
    ? HttpResponse.json<ApiErrorBody>(
        { code: 'VALIDATION', message: 'تنظیمات ارسال کامل نیست', fields },
        { status: 422 },
      )
    : null;
}

export const panelHandlers = [
  // Failure injection first, for GETs only (writes keep working so the demo can recover).
  http.get(p('/*'), async () => {
    const s = forcedStatus();
    if (!s) return undefined;
    await latency();
    return err(s, 'MOCK_FORCED', 'خطای ساختگی');
  }),

  // Shared with the customer contract (D-106); per-app config is contract-notes 22.
  http.get(p('/app/config'), () => HttpResponse.json({ ...D.appConfig, ...configOverride() })),

  // ---- auth ----
  http.post(p('/r/auth/otp/request'), async ({ request }) => {
    const { phone } = (await request.json()) as { phone?: string };
    if (!phone || !/^09\d{9}$/.test(phone)) return err(400, 'PHONE_INVALID', 'شماره‌ی موبایل درست نیست');
    const last = db.otpSentAt[phone];
    if (last && Date.now() - last < RESEND_SEC * 1000)
      return err(429, 'RATE_LIMITED', 'کد قبلاً فرستاده شده؛ کمی بعد دوباره تلاش کنید');
    db.otpSentAt[phone] = Date.now();
    return HttpResponse.json({ resendAfterSec: RESEND_SEC, codeLength: D.OTP_CODE.length });
  }),
  http.post(p('/r/auth/otp/verify'), async ({ request }) => {
    await latency();
    const { phone, code } = (await request.json()) as { phone?: string; code?: string };
    if (code !== D.OTP_CODE) return err(400, 'OTP_INVALID', 'کد واردشده درست نیست');
    return HttpResponse.json(auth(phone ?? null));
  }),
  http.post(p('/r/auth/refresh'), async ({ request }) => {
    const { refreshToken } = (await request.json().catch(() => ({}))) as { refreshToken?: string };
    return HttpResponse.json(auth(phoneOf(refreshToken)));
  }),
  http.post(p('/r/auth/logout'), () => noContent()),
  http.post(p('/r/stream/ticket'), () =>
    HttpResponse.json({ ticket: `t-${Date.now().toString(36)}`, expiresInSec: 30 }),
  ),

  // ---- uploads (customer contract POST /uploads; contract-notes 21) ----
  http.post(p('/uploads'), async ({ request }) => {
    await latency();
    // Raw check (multipart parsers differ between the browser, Node and jsdom): a part named file.
    const isMultipart = (request.headers.get('Content-Type') ?? '').startsWith('multipart/form-data');
    const raw = await request.arrayBuffer();
    const head = new TextDecoder().decode(raw.slice(0, 512));
    if (!isMultipart || !/name="file"/.test(head)) return err(400, 'FILE_REQUIRED', 'فایلی انتخاب نشده است');
    if (raw.byteLength > 10 * 1024 * 1024) return err(413, 'FILE_TOO_LARGE', 'حجم فایل زیاد است');
    db.seq += 1;
    return HttpResponse.json(
      { id: `up${db.seq}`, url: `https://cdn.example/uploads/up${db.seq}` },
      { status: 201 },
    );
  }),

  // ---- registration ----
  http.post(p('/r/registration'), async ({ request }) => {
    await latency();
    const b = (await request.json()) as {
      name?: string;
      address?: string;
      sheba?: string;
    } & Partial<RestaurantSettings>;
    // deliveryProvider is required since KAN-261 (D-207); RESTAURANT also needs fee + radius.
    if (b.deliveryProvider !== 'RESTAURANT' && b.deliveryProvider !== 'LOGHMECHI')
      return HttpResponse.json<ApiErrorBody>(
        {
          code: 'VALIDATION',
          message: 'روش ارسال را انتخاب کنید',
          fields: { deliveryProvider: 'روش ارسال را انتخاب کنید' },
        },
        { status: 422 },
      );
    const bad = deliveryErrors(b, null);
    if (bad) return bad;
    if (
      !b.name ||
      b.name.length < 2 ||
      !b.address ||
      b.address.length < 8 ||
      !/^IR\d{24}$/.test(b.sheba ?? '')
    )
      return err(400, 'VALIDATION', 'اطلاعات ثبت‌نام کامل نیست');
    const phone = bearerPhone(request);
    if (phone) db.registrations[phone] = 'pending';
    return HttpResponse.json({ status: 'pending' as const }, { status: 201 });
  }),
  http.get(p('/cities'), () =>
    HttpResponse.json([{ id: 'shahreza', name: 'شهرضا', center: { lat: 32.0089, lng: 51.8668 } }]),
  ),
  http.get(p('/r/registration/status'), ({ request }) => {
    const status = statusOf(bearerPhone(request));
    // 'new' (nothing submitted yet) is the proposed extra status of contract-notes 26.
    if (status === 'new') return HttpResponse.json({ status, missingDocTypeIds: [] });
    const missing =
      status === 'needs_docs' ? D.DEMO_MISSING_DOCS.filter((id) => !db.docsUploaded.includes(id)) : [];
    return HttpResponse.json<RegistrationStatus>({
      // All asked-for documents uploaded → back in review.
      status: status === 'needs_docs' && !missing.length ? 'pending' : status,
      ...(status === 'rejected' ? { reason: D.DEMO_REJECT_REASON } : {}),
      missingDocTypeIds: missing,
    });
  }),
  http.get(p('/r/doc-types'), () =>
    HttpResponse.json(D.docTypes.map((d) => ({ ...d, uploaded: db.docsUploaded.includes(d.id!) }))),
  ),
  http.post(p('/r/docs'), async ({ request }) => {
    const { docTypeId } = (await request.json()) as { docTypeId: string };
    if (!db.docsUploaded.includes(docTypeId)) db.docsUploaded.push(docTypeId);
    return new HttpResponse(null, { status: 201 });
  }),

  // ---- profile & settings ----
  http.get(p('/r/me'), () => HttpResponse.json(db.profile)),
  http.patch(p('/r/me'), async ({ request }) => {
    const b = (await request.json()) as Partial<{ name: string; address: string; lat: number; lng: number }>;
    if (b.name !== undefined && b.name.trim().length < 2) return err(400, 'VALIDATION', 'نام کوتاه است');
    if (b.address !== undefined && b.address.trim().length < 8)
      return err(400, 'VALIDATION', 'آدرس کوتاه است');
    Object.assign(db.profile, b);
    return HttpResponse.json(db.profile);
  }),
  http.post(p('/r/me/sheba-change'), async ({ request }) => {
    const { sheba, otpCode } = (await request.json()) as { sheba?: string; otpCode?: string };
    if (!/^IR\d{24}$/.test(sheba ?? '')) return err(400, 'SHEBA_INVALID', 'شماره‌ی شبا درست نیست');
    if (otpCode !== D.OTP_CODE) return err(400, 'OTP_INVALID', 'کد واردشده درست نیست');
    db.profile.pendingShebaChange = true;
    return new HttpResponse(null, { status: 202 });
  }),
  http.put(p('/r/open'), async ({ request }) => {
    const { open } = (await request.json()) as { open: boolean };
    db.profile.open = Boolean(open);
    return HttpResponse.json({ open: db.profile.open });
  }),
  http.get(p('/r/hours'), () => HttpResponse.json(db.hours)),
  http.put(p('/r/hours'), async ({ request }) => {
    const days = (await request.json()) as DayHours[];
    if (!Array.isArray(days) || days.length !== 7) return err(400, 'VALIDATION', 'ساعت هر هفت روز لازم است');
    db.hours = days;
    return new HttpResponse(null, { status: 200 });
  }),
  http.get(p('/r/settings'), () => HttpResponse.json(db.settings)),
  http.put(p('/r/settings'), async ({ request }) => {
    // Read-only fields in the body are ignored (the server owns them).
    const {
      acceptTimeoutSec: _t,
      ownCourierLimits: _l,
      commissionPercent: _c,
      cashEnabled: _e,
      cashDisabledReason: _r,
      ownCourierAvailableToday: _a,
      ownCourierUnavailableUntil: _u,
      ...s
    } = (await request.json()) as RestaurantSettings;
    if (s.etaMin !== undefined && s.etaMax !== undefined && s.etaMax < s.etaMin)
      return err(400, 'ETA_INVALID', 'حداکثر زمان باید از حداقل بیشتر باشد');
    const provider = 'deliveryProvider' in s ? s.deliveryProvider : db.settings.deliveryProvider;
    const merged = { ...db.settings, ...s, deliveryProvider: provider };
    const bad = deliveryErrors(merged, db.settings);
    if (bad) return bad;
    // Own-courier fields only exist for RESTAURANT; changes apply to new orders only (orders keep snapshots).
    if (provider !== 'RESTAURANT') Object.assign(merged, { ownCourierFee: null, ownCourierRadiusKm: null });
    db.settings = merged;
    setDebt(db.debt.outstanding);
    return new HttpResponse(null, { status: 200 });
  }),

  // ---- orders ----
  http.get(p('/r/orders'), async ({ request }) => {
    await latency();
    expireDue();
    const q = new URL(request.url).searchParams;
    const page = listOrders({
      tab: q.get('tab') ?? '',
      cursor: q.get('cursor'),
      from: q.get('from'),
      to: q.get('to'),
      fulfillmentType: q.get('fulfillmentType'),
    });
    return page ? HttpResponse.json(page) : err(400, 'TAB_INVALID', 'تب نامعتبر است');
  }),
  http.get(p('/r/orders/:id'), ({ params }) => {
    expireDue();
    const order = findOrder(String(params.id));
    return order ? HttpResponse.json(present(order)) : err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
  }),
  orderAction('accept'),
  orderAction('cancel'),
  orderAction('delivered'),
  orderAction('extend'),
  orderAction('reject'),
  orderAction('ready'),
  orderAction('ship'),
  orderAction('handover'),
  // ---- own courier unavailable today (D-248), rescue with a Dokoon courier (D-249), terms (D-250) ----
  http.put(p('/r/courier-availability'), async ({ request }) => {
    const { available } = (await request.json()) as { available?: boolean };
    if (typeof available !== 'boolean') return err(400, 'VALIDATION', 'مقدار نامعتبر است');
    if (db.settings.deliveryProvider !== 'RESTAURANT')
      return err(409, 'INVALID_TRANSITION', 'این رستوران با پیک خودش ارسال نمی‌کند');
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    db.settings = {
      ...db.settings,
      ownCourierAvailableToday: available,
      ownCourierUnavailableUntil: available ? null : midnight.toISOString(),
    };
    return HttpResponse.json(db.settings);
  }),
  http.get(p('/r/terms'), () => HttpResponse.json(D.partnerTerms(db.profile.termsVersion ?? 'v1'))),
  http.post(p('/r/terms/accept'), async ({ request }) => {
    const { version } = (await request.json()) as { version?: string };
    if (version !== db.profile.termsVersion)
      return err(409, 'TERMS_VERSION_MISMATCH', 'نسخه‌ی قوانین تغییر کرده است؛ دوباره بخوانید');
    db.profile = { ...db.profile, termsAccepted: true };
    return HttpResponse.json(db.profile);
  }),
  http.post(p('/r/orders/:id/loghmechi-courier/quote'), ({ params }) => {
    const order = findOrder(String(params.id));
    if (!order) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    if (!D.allowedActions(order).includes('request_loghmechi_courier'))
      return err(409, 'INVALID_TRANSITION', 'وضعیت این سفارش تغییر کرده است؛ صفحه را تازه کنید');
    const customerPaidFee = order.deliveryFee ?? 0;
    const loghmechiFee = D.SAMPLE_LOGHMECHI_FEE;
    return HttpResponse.json({
      quoteId: `rq-${order.id}`,
      customerPaidFee,
      loghmechiFee,
      difference: Math.max(0, loghmechiFee - customerPaidFee),
      termsVersion: db.profile.termsVersion ?? 'v1',
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
  }),
  http.post(p('/r/orders/:id/loghmechi-courier'), async ({ params, request }) => {
    const order = findOrder(String(params.id));
    if (!order) return err(404, 'NOT_FOUND', 'سفارش پیدا نشد');
    const body = (await request.json()) as { quoteId?: string; acknowledged?: boolean };
    if (body.acknowledged !== true) return err(400, 'VALIDATION', 'باید هشدار را تأیید کنید');
    if (body.quoteId !== `rq-${order.id}`)
      return err(409, 'QUOTE_EXPIRED', 'قیمت منقضی شده است؛ دوباره قیمت بگیرید');
    if (!D.allowedActions(order).includes('request_loghmechi_courier'))
      return err(409, 'INVALID_TRANSITION', 'وضعیت این سفارش تغییر کرده است؛ صفحه را تازه کنید');
    const customerPaidFee = order.deliveryFee ?? 0;
    const difference = Math.max(0, D.SAMPLE_LOGHMECHI_FEE - customerPaidFee);
    order.deliveryProvider = 'LOGHMECHI';
    order.providerChange = {
      from: 'RESTAURANT',
      to: 'LOGHMECHI',
      at: new Date().toISOString(),
      reason: 'RESTAURANT_COURIER_UNAVAILABLE',
    };
    // Active orders carry no finance row yet in the mock: start from the fixture row of the old method.
    order.finance ??= orderFinance(
      order.payment === 'cash' ? 'cash-restaurant-courier' : 'restaurant-courier',
    );
    {
      const adjustments = [
        ...(order.finance.adjustments ?? []),
        {
          kind: 'COURIER_RESCUE_DIFF' as const,
          label: `مابه‌التفاوت پیک ${BRAND.name}`,
          amount: -difference,
          payer: 'RESTAURANT' as const,
          at: new Date().toISOString(),
        },
      ];
      order.finance = {
        ...order.finance,
        loghmechiCourierFee: D.SAMPLE_LOGHMECHI_FEE,
        restaurantDue: (order.finance.restaurantDue ?? 0) - difference,
        adjustments,
      };
    }
    return HttpResponse.json(present(order));
  }),
  http.get(p('/r/reject-reasons'), () => HttpResponse.json(D.rejectReasons)),

  // ---- menu ----
  http.get(p('/r/menu'), () => {
    dropEndedDiscounts();
    return HttpResponse.json({ categories: db.categories, foods: db.foods });
  }),
  http.post(p('/r/categories'), async ({ request }) => {
    const { label } = (await request.json()) as { label?: string };
    if (!label?.trim()) return err(400, 'VALIDATION', 'نام دسته را بنویسید');
    db.seq += 1;
    const cat: MenuCategory = { id: `c${db.seq}`, label: label.trim(), sort: db.categories.length + 1 };
    db.categories.push(cat);
    return HttpResponse.json(cat, { status: 201 });
  }),
  http.patch(p('/r/categories/:id'), async ({ params, request }) => {
    const cat = db.categories.find((c) => c.id === params.id);
    if (!cat) return err(404, 'NOT_FOUND', 'دسته پیدا نشد');
    const { label } = (await request.json()) as { label?: string };
    if (label?.trim()) cat.label = label.trim();
    return new HttpResponse(null, { status: 200 });
  }),
  http.delete(p('/r/categories/:id'), ({ params }) => {
    if (db.foods.some((f) => f.categoryId === params.id))
      return err(409, 'CATEGORY_NOT_EMPTY', 'فقط دسته‌ی خالی را می‌شود حذف کرد');
    db.categories = db.categories.filter((c) => c.id !== params.id);
    return noContent();
  }),
  http.post(p('/r/foods'), async ({ request }) => {
    const input = (await request.json()) as FoodInput;
    if (!input.name || input.name.length < 2 || !(input.price >= 1) || !input.categoryId)
      return err(400, 'VALIDATION', 'نام، قیمت و دسته لازم است');
    const bad = discountError(input.price, input.discount);
    if (bad) return bad;
    db.seq += 1;
    const { oldPrice: _deprecated, ...rest } = input;
    const food = {
      id: `f${db.seq}`,
      discount: null,
      description: '',
      art: 'dk-kebab',
      available: true,
      ...rest,
      groups: db.settings.allowExtras ? (input.groups ?? []) : [],
      photo: { status: 'none' as const },
    };
    db.foods.push(food);
    return HttpResponse.json(food, { status: 201 });
  }),
  http.put(p('/r/foods/:id'), async ({ params, request }) => {
    const food = db.foods.find((f) => f.id === params.id);
    if (!food) return err(404, 'NOT_FOUND', 'غذا پیدا نشد');
    const { oldPrice: _deprecated, ...input } = (await request.json()) as FoodInput;
    const bad = discountError(input.price, input.discount ?? null);
    if (bad) return bad;
    Object.assign(food, input, {
      discount: input.discount ?? null,
      groups: db.settings.allowExtras ? (input.groups ?? []) : food.groups,
    });
    return HttpResponse.json(food);
  }),
  http.patch(p('/r/foods/:id'), async ({ params, request }) => {
    const food = db.foods.find((f) => f.id === params.id);
    if (!food) return err(404, 'NOT_FOUND', 'غذا پیدا نشد');
    const body = (await request.json()) as { available?: boolean; discount?: null };
    if (typeof body.available === 'boolean') food.available = body.available;
    if ('discount' in body && body.discount === null) food.discount = null;
    return new HttpResponse(null, { status: 200 });
  }),
  http.delete(p('/r/foods/:id'), ({ params }) => {
    db.foods = db.foods.filter((f) => f.id !== params.id);
    return noContent();
  }),
  http.put(p('/r/foods/:id/photo'), ({ params }) => {
    const food = db.foods.find((f) => f.id === params.id);
    if (!food) return err(404, 'NOT_FOUND', 'غذا پیدا نشد');
    food.photo = { status: 'pending' };
    return new HttpResponse(null, { status: 202 });
  }),

  // ---- reports & settlements (server numbers only, D-94/D-95) ----
  http.get(p('/r/reports'), ({ request }) => {
    const period = new URL(request.url).searchParams.get('period') as keyof typeof D.reports;
    return D.reports[period]
      ? HttpResponse.json(D.reports[period])
      : err(400, 'PERIOD_INVALID', 'بازه نامعتبر است');
  }),
  http.get(p('/r/settlements'), () => HttpResponse.json(db.settlements)),
  http.get(p('/r/settlements/:id'), ({ params }) => {
    const s = db.settlements.find((x) => x.id === params.id);
    return s ? HttpResponse.json(s) : err(404, 'NOT_FOUND', 'تسویه پیدا نشد');
  }),
  // ---- debt (D-210, D-219) ----
  http.get(p('/r/debt'), () => HttpResponse.json(db.debt)),
  http.post(p('/r/debt/payment'), async ({ request }) => {
    await latency();
    const key = request.headers.get('Idempotency-Key');
    const seen = key ? db.debtPayments[key] : undefined;
    const init = (r: { redirectUrl: string; expiresAt: string }) =>
      HttpResponse.json({ provider: 'zibal' as const, redirectUrl: r.redirectUrl, expiresAt: r.expiresAt });
    if (seen) return init(seen);
    if (db.debt.outstanding <= 0) return err(409, 'NO_DEBT', 'بدهی‌ای برای پرداخت ندارید');
    const { amount } = (await request.json().catch(() => ({}))) as { amount?: unknown };
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > db.debt.outstanding)
      return err(422, 'AMOUNT_INVALID', 'مبلغ پرداخت درست نیست');
    db.seq += 1;
    const r = {
      amount,
      redirectUrl: `mock-gateway://debt-${db.seq}`,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    };
    if (key) db.debtPayments[key] = r;
    // Mock only: the gateway callback succeeds at once and writes the DEBT_PAYMENT entry.
    setDebt(db.debt.outstanding - amount);
    return init(r);
  }),
  http.get(p('/r/settlements/:id/invoice'), ({ params }) =>
    db.settlements.some((x) => x.id === params.id)
      ? new HttpResponse(D.INVOICE_PDF, { headers: { 'Content-Type': 'application/pdf' } })
      : err(404, 'NOT_FOUND', 'تسویه پیدا نشد'),
  ),

  // ---- notifications, support, push ----
  http.get(p('/r/notifications'), () => HttpResponse.json(db.notifications)),
  http.post(p('/r/notifications/read'), async ({ request }) => {
    const { ids } = (await request.json().catch(() => ({}))) as { ids?: string[] };
    for (const n of db.notifications) if (!ids || ids.includes(n.id!)) n.unread = false;
    return noContent();
  }),
  http.get(p('/r/faq'), () => HttpResponse.json(D.faq)),
  http.get(p('/r/support/settings'), () => HttpResponse.json(panelSupportSettings())),
  ...panelSupport.handlers,
  http.post(p('/r/push/subscribe'), () => noContent()),
];
