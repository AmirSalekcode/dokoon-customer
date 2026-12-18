import { http, HttpResponse } from 'msw';
import { CSRF_COOKIE } from '@/api/sessionAdapter';
import type { components } from '../api/schema';

/**
 * The admin mock API (mock builds and tests only, ROADMAP-ADMIN §2 «Demo data»). These handlers run in the
 * page, so `dk_mock_admin` in `document.cookie` stands for the server's HttpOnly session cookie.
 * Demo sign-in (prototype): any identifier below, password Dokoon@1405, SMS code 123456.
 */
type Me = components['schemas']['AdminMe'];
type City = components['schemas']['AdminCity'];

export const DEMO_PASSWORD = 'Dokoon@1405';
export const DEMO_CODE = '123456';
const CITIES: City[] = [
  { id: 'shahreza', name: 'شهرضا', active: true },
  { id: 'nain', name: 'نائین', active: false },
  { id: 'jam', name: 'جم', active: false },
];
const DESTINATIONS: components['schemas']['BannerDestinations'] = {
  restaurants: [
    { id: 'r1', name: 'رستوران سنتی شهرضا' },
    { id: 'r2', name: 'پیتزا ناپل' },
  ],
  categories: [
    { id: 'kebab', name: 'کباب' },
    { id: 'pizza', name: 'پیتزا' },
  ],
};
const SUPER: Me = { id: 'a1', name: 'امیر (مؤسس)', email: 'founder@dokoon.app', role: 'super', city: null };
const CITY: Me = {
  id: 'a2',
  name: 'نماینده‌ی شهرضا',
  email: 'shahreza@dokoon.app',
  role: 'city',
  city: CITIES[0],
};
const ACCOUNTS: Record<string, Me> = {
  'founder@dokoon.app': SUPER,
  '09130000001': SUPER,
  'shahreza@dokoon.app': CITY,
  '09130000002': CITY,
};

type Audit = components['schemas']['AuditEntry'];
const ACTIONS: Record<string, string> = {
  PASSWORD_CHANGED: 'تغییر رمز عبور',
  RESTAURANT_SUSPENDED: 'تعلیق رستوران',
  FINANCE_SETTINGS_CHANGED: 'تغییر تنظیمات مالی',
  CITY_CREATED: 'ساخت شهر',
  EXPORT: 'خروجی اکسل',
};
const HOUR = 3_600_000;
/** Demo log, newest first; values are masked as the server would send them. */
function seedAudit(): Audit[] {
  const base = Date.parse('2026-12-17T09:30:00Z');
  const rows: Audit[] = [];
  for (let i = 0; i < 26; i++) {
    const who = i % 3 === 2 ? { id: 'a2', name: 'نماینده‌ی شهرضا' } : { id: 'a1', name: 'امیر (مؤسس)' };
    const kind = i % 4;
    const at = new Date(base - i * 7 * HOUR).toISOString();
    const ip = `192.168.1.${20 + (i % 9)}`;
    if (kind === 0)
      rows.push({
        id: `L${i}`,
        at,
        actor: who,
        ip,
        action: 'FINANCE_SETTINGS_CHANGED',
        actionLabel: ACTIONS.FINANCE_SETTINGS_CHANGED,
        target: 'settings:finance',
        targetLabel: 'تنظیمات مالی',
        before: { commissionPercent: 12, debtCap: 2_000_000 },
        after: { commissionPercent: 10, debtCap: 2_000_000 },
        reason: 'هماهنگی با قرارداد جدید رستوران‌ها',
      });
    else if (kind === 1)
      rows.push({
        id: `L${i}`,
        at,
        actor: who,
        ip,
        action: 'RESTAURANT_SUSPENDED',
        actionLabel: ACTIONS.RESTAURANT_SUSPENDED,
        target: 'restaurant:r2',
        targetLabel: 'پیتزا ناپل',
        before: 'فعال',
        after: 'معلق',
        reason: 'شکایت‌های پی‌درپی مشتری',
      });
    else if (kind === 2)
      rows.push({
        id: `L${i}`,
        at,
        actor: who,
        ip,
        action: 'EXPORT',
        actionLabel: ACTIONS.EXPORT,
        target: 'list:restaurants',
        targetLabel: 'رستوران‌ها',
        before: null,
        after: '۴۲ ردیف (شماره‌ها پوشانده)',
      });
    else
      rows.push({
        id: `L${i}`,
        at,
        actor: who,
        ip,
        action: 'PASSWORD_CHANGED',
        actionLabel: ACTIONS.PASSWORD_CHANGED,
        target: `admin:${who.id}`,
        targetLabel: who.name,
      });
  }
  return rows;
}
let audit = seedAudit();
const tehranDay = (iso: string) => new Date(Date.parse(iso) + 3.5 * HOUR).toISOString().slice(0, 10);
function filterAudit(q: URLSearchParams, get: (k: string) => string | null = (k) => q.get(k)) {
  const actor = get('actor');
  const action = get('action');
  const from = get('from');
  const to = get('to');
  return audit.filter(
    (e) =>
      (!actor || e.actor.id === actor) &&
      (!action || e.action === action) &&
      (!from || tehranDay(e.at) >= from) &&
      (!to || tehranDay(e.at) <= to),
  );
}

type Dashboard = components['schemas']['Dashboard'];
/** Demo dashboard; the figures depend on the city so a city change visibly refetches. */
function dashboardFor(me: Me, cityId: string | null): Dashboard {
  const one = me.role === 'city' || cityId !== null;
  const k = one ? 1 : 3;
  const alerts: Dashboard['alerts'] = [
    {
      code: 'PAYMENT_UNCERTAIN',
      title: '۳ پرداخت نامشخص یا کسرشده',
      text: 'نتیجه‌ی پرداخت روشن نیست؛ مشتری ممکن است پول داده باشد',
      tone: 'bad',
      screen: 'pays',
      filter: 'act',
    },
    {
      code: 'STUCK_ORDERS',
      title: '۲ سفارش: رستوران پاسخ نمی‌دهد',
      text: 'مسئول: پشتیبانی',
      tone: 'warn',
      screen: 'live',
      filter: 'restaurant',
    },
    { code: 'OPEN_TICKETS', title: '۵ شکایت جدید', text: 'نیاز به پاسخ', tone: 'info', screen: 'tickets' },
  ];
  if (me.role === 'super')
    alerts.push({
      code: 'SHEBA_PENDING',
      title: '۱ درخواست تغییر شبا',
      text: 'قبل از واریز بعدی بررسی شود',
      tone: 'warn',
      screen: 'shebaq',
    });
  return {
    updatedAt: new Date().toISOString(),
    tiles: {
      ordersToday: 34 * k,
      revenueToday: 4_250_000 * k,
      restaurantsOnline: 6 * k,
      restaurantsTotal: 9 * k,
      couriersOnline: 4 * k,
      couriersTotal: 7 * k,
    },
    hourly: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((hour, i) => ({
      hour,
      orders: [2, 5, 9, 4, 2, 1, 2, 5, 8, 6][i] * k,
    })),
    topRestaurants: [
      { id: 'r1', name: 'رستوران سنتی شهرضا', orders: 12 * k },
      { id: 'r2', name: 'پیتزا ناپل', orders: 9 * k },
    ],
    alerts,
  };
}

const SID = 'dk_mock_admin';
const LOCK_SEC = 15 * 60;
const p = (path: string) => `*/v1/admin${path}`;
const state = { failures: 0, lockedUntil: 0, pending: null as Me | null };

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; Path=/; SameSite=Lax`;
};
const dropCookie = (name: string) => {
  document.cookie = `${name}=; Max-Age=0; Path=/`;
};
const signedIn = (): Me | null => {
  const id = document.cookie.match(/(?:^|; )dk_mock_admin=([^;]*)/)?.[1];
  return id === SUPER.id ? SUPER : id === CITY.id ? CITY : null;
};
const problem = (status: number, code: string, message: string, extra: object = {}) =>
  HttpResponse.json({ code, message, ...extra }, { status });
const locked = () =>
  problem(423, 'LOCKED', 'ورود برای ۱۵ دقیقه قفل شد.', {
    retryAfterSec: Math.ceil((state.lockedUntil - Date.now()) / 1000),
  });
/** One more wrong password or code: 423 after the fifth. */
const fail = (code: string, message: string) => {
  state.failures += 1;
  if (state.failures < 5) return problem(401, code, message, { attemptsLeft: 5 - state.failures });
  state.failures = 0;
  state.lockedUntil = Date.now() + LOCK_SEC * 1000;
  return locked();
};
const challenge = () => ({ challengeId: 'demo-challenge', resendAfterSec: 60, codeLength: 6 as const });

/** Back to a clean state (tests). */
export function resetAdminMock() {
  Object.assign(state, { failures: 0, lockedUntil: 0, pending: null });
  audit = seedAudit();
}

/** The demo activity log (tests). */
export const mockAudit = () => audit;

export const adminHandlers = [
  http.post(p('/auth/login'), async ({ request }) => {
    if (state.lockedUntil > Date.now()) return locked();
    const body = (await request.json()) as components['schemas']['LoginRequest'];
    const me = ACCOUNTS[body.identifier];
    if (!me || body.password !== DEMO_PASSWORD)
      return fail('INVALID_CREDENTIALS', 'شناسه یا رمز عبور نادرست است.');
    state.pending = me;
    return HttpResponse.json({ ...challenge(), phoneMasked: '0913***0001' });
  }),
  http.post(p('/auth/otp/resend'), () =>
    state.pending ? HttpResponse.json(challenge()) : problem(401, 'OTP_EXPIRED', 'دوباره وارد شوید.'),
  ),
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    if (state.lockedUntil > Date.now()) return locked();
    const body = (await request.json()) as components['schemas']['OtpVerifyRequest'];
    const me = state.pending;
    if (!me) return problem(401, 'OTP_EXPIRED', 'دوباره وارد شوید.');
    if (body.code !== DEMO_CODE) return fail('OTP_INVALID', 'کد نادرست است.');
    Object.assign(state, { failures: 0, pending: null });
    setCookie(SID, me.id);
    setCookie(CSRF_COOKIE, crypto.randomUUID());
    return HttpResponse.json(me);
  }),
  http.post(p('/auth/refresh'), () =>
    signedIn()
      ? new HttpResponse(null, { status: 204 })
      : problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.'),
  ),
  http.post(p('/auth/logout'), () => {
    dropCookie(SID);
    dropCookie(CSRF_COOKIE);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(p('/auth/password'), async ({ request }) => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    const body = (await request.json()) as components['schemas']['ChangePasswordRequest'];
    if (body.current !== DEMO_PASSWORD)
      return problem(400, 'PASSWORD_CURRENT_INVALID', 'رمز فعلی نادرست است.');
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/me'), () => {
    const me = signedIn();
    return me ? HttpResponse.json(me) : problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
  }),
  http.get(p('/cities'), () => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(me.role === 'super' ? CITIES : [me.city]);
  }),
  http.get(p('/dashboard'), ({ request }) => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(dashboardFor(me, new URL(request.url).searchParams.get('cityId')));
  }),
  http.get(p('/audit'), ({ request }) => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    if (me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    const q = new URL(request.url).searchParams;
    const from = q.get('from');
    const to = q.get('to');
    if (from && to && to < from) return problem(400, 'VALIDATION', 'بازه‌ی تاریخ نادرست است.');
    const page = Math.max(1, Number(q.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize')) || 20));
    const all = filterAudit(q);
    return HttpResponse.json({
      page,
      pageSize,
      total: all.length,
      items: all.slice((page - 1) * pageSize, page * pageSize),
    });
  }),
  http.get(p('/audit/facets'), () => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    if (me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    return HttpResponse.json({
      actors: [SUPER, CITY].map((a) => ({ id: a.id, name: a.name })),
      actions: Object.entries(ACTIONS).map(([code, label]) => ({ code, label })),
    });
  }),
  http.get(p('/exports/:list'), ({ request, params }) => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    if (params.list !== 'audit') return problem(404, 'NOT_FOUND', 'این فهرست خروجی ندارد.');
    if (me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    const q = new URL(request.url).searchParams;
    const rows = filterAudit(q, (k) => q.get(`filters[${k}]`));
    return HttpResponse.json({
      title: 'گزارش فعالیت',
      truncated: false,
      columns: [
        { key: 'at', label: 'زمان', kind: 'datetime' },
        { key: 'actor', label: 'ادمین', kind: 'text' },
        { key: 'action', label: 'اقدام', kind: 'text' },
        { key: 'target', label: 'مورد', kind: 'text' },
        { key: 'ip', label: 'IP', kind: 'text' },
      ],
      rows: rows.map((e) => [e.at, e.actor.name, e.actionLabel ?? e.action, e.targetLabel ?? e.target, e.ip]),
    });
  }),
  http.post(p('/audit/exports'), async ({ request }) => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    const body = (await request.json()) as components['schemas']['ExportAudit'];
    audit = [
      {
        id: `L${Date.now()}`,
        at: new Date().toISOString(),
        actor: { id: me.id, name: me.name },
        action: 'EXPORT',
        actionLabel: ACTIONS.EXPORT,
        target: `list:${body.list}`,
        targetLabel: body.list === 'audit' ? 'گزارش فعالیت' : body.list,
        before: null,
        after: `${body.rows} ردیف (شماره‌ها پوشانده)`,
        ip: '192.168.1.24',
      },
      ...audit,
    ];
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/banner-destinations'), () => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(DESTINATIONS);
  }),
];
