import { http, HttpResponse } from 'msw';
import { CSRF_COOKIE } from '@/api/sessionAdapter';
import type { components } from '../api/schema';
import {
  addCallMock,
  assignCourierMock,
  cancelOrderMock,
  orderDetailFor,
  resetOrderDetails,
} from './orderDetail';
import { commissionExport, makeFinanceHandlers, resetFinanceMock, settlementsExport } from './finance';
import { makeSettingsHandlers, resetSettingsMock } from './settings';
import { makeFleetHandlers } from './fleets';
import { makeContentHandlers, resetContentMock } from './content';
import { makeAdminsHandlers, resetAdminsMock } from './admins';
import { makeCityHandlers, resetCityMock } from './cities';
import { makeMarketingHandlers, resetMarketingMock } from './marketing';
import { makeSupportHandlers, resetSupportMock } from './support';
import { orderHandlers, ordersExport } from './orders';
import { makePaymentHandlers, resetPaymentsMock } from './payments';
import { BRAND } from '@/brand';

/**
 * The admin mock API (mock builds and tests only, ROADMAP-ADMIN §2 «Demo data»). These handlers run in the
 * page, so `dk_mock_admin` in `document.cookie` stands for the server's HttpOnly session cookie.
 * Demo sign-in (prototype): any identifier below, password Dokoon@1405, SMS code 123456.
 */
type Me = components['schemas']['AdminMe'];
type City = components['schemas']['AdminCity'];

export const DEMO_PASSWORD = 'Dokoon@1405';
export const DEMO_CODE = '123456';
/** The 4-digit code of the first password and the password change (D-260). */
export const DEMO_PHONE_CODE = '1234';
const SETUP_TOKEN = 'mock-setup-token';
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
  ORDER_CANCELLED: 'لغو سفارش',
  ORDER_LIMITS_CHANGED: 'تغییر سقف گیرکردن سفارش',
  GENERAL_SETTINGS_CHANGED: 'ویرایش تنظیمات عمومی',
  SETTLEMENT_SHEBA_CHANGED: `تغییر شبای حساب تسویه‌ی ${BRAND.name}`,
  ORDER_PAUSE_CHANGED: 'توقف/ادامه‌ی سفارش‌گیری شهر',
  ADMIN_CREATED: 'ساخت ادمین',
  ADMIN_STATUS_CHANGED: 'تغییر وضعیت ادمین',
  CITY_UPDATED: 'ویرایش شهر',
  CITY_STATUS_CHANGED: 'تغییر وضعیت شهر',
  PAYMENT_INQUIRY: 'استعلام پرداخت از درگاه',
  PAYMENT_REFUND: 'بازپرداخت به همان کارت',
  PASSWORD_CHANGED: 'تغییر رمز عبور',
  RESTAURANT_SUSPENDED: 'تعلیق رستوران',
  RESTAURANT_REACTIVATED: 'رفع تعلیق رستوران',
  REGISTRATION_APPROVED: 'تأیید ثبت‌نام',
  REGISTRATION_REJECTED: 'رد ثبت‌نام',
  DOCUMENT_VIEWED: 'مشاهده‌ی مدرک',
  CUSTOMER_BLOCKED: 'مسدود کردن مشتری',
  CUSTOMER_UNBLOCKED: 'رفع مسدودی مشتری',
  SHEBA_APPROVED: 'تأیید تغییر شبا',
  SHEBA_REJECTED: 'رد تغییر شبا',
  PHOTO_APPROVED: 'تأیید عکس غذا',
  PHOTO_REJECTED: 'رد عکس غذا',
  COURIER_SUSPENDED: 'تعلیق پیک',
  COURIER_REACTIVATED: 'رفع تعلیق پیک',
  RESTAURANT_DELIVERY_CHANGED: 'تغییر نوع پیک رستوران',
  RESTAURANT_COMMISSION_CHANGED: 'تغییر کمیسیون رستوران',
  FINANCE_SETTINGS_CHANGED: 'تغییر تنظیمات مالی',
  CITY_CREATED: 'ساخت شهر',
  GATEWAY_CREATED: 'افزودن درگاه پرداخت',
  GATEWAY_EDITED: 'ویرایش درگاه پرداخت',
  GATEWAY_STATUS: 'تغییر وضعیت درگاه',
  GATEWAY_DEFAULT: 'تغییر درگاه پیش‌فرض',
  GATEWAY_ARCHIVED: 'بایگانی درگاه',
  BANNER_CREATED: 'ساخت بنر',
  BANNER_EDITED: 'ویرایش بنر',
  BANNER_STATUS: 'تغییر وضعیت بنر',
  CODE_CREATED: 'ساخت کد تخفیف',
  CODE_STATUS: 'تغییر وضعیت کد تخفیف',
  TICKET_REPLIED: 'پاسخ به تیکت',
  TICKET_ARCHIVED: 'بایگانی تیکت',
  SUPPORT_SETTINGS_CHANGED: 'تغییر تنظیمات پشتیبانی',
  SETTLEMENT_PAID: 'ثبت واریز تسویه',
  SETTLEMENT_COPY: 'کپی اطلاعات تسویه',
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
  rests = seedRestaurants();
  couriers = seedCouriers();
  shebaRequests = seedSheba();
  dishPhotos = seedPhotos();
  resetOrderDetails();
  customers = seedCustomers();
  customerSearch.last = '';
  resetFinanceMock();
  resetPaymentsMock();
  resetContentMock();
  resetMarketingMock();
  resetSupportMock();
  resetCityMock();
  resetAdminsMock();
  resetSettingsMock();
  requests = seedRequests();
  Object.assign(viewUrlState, { calls: 0, expireFirst: false });
}

/** The demo activity log (tests). */
export const mockAudit = () => audit;

type RestRow = components['schemas']['AdminRestaurantRow'];
type RestProfile = components['schemas']['AdminRestaurantProfile'];
type RestDelivery = components['schemas']['AdminRestaurantDelivery'];
const DEFAULT_COMMISSION = 12;
interface MockRest extends RestProfile {
  delivery: RestDelivery;
}
function seedRestaurants(): MockRest[] {
  const mk = (
    id: string,
    name: string,
    owner: string,
    cityId: string,
    rating: number | null,
    orders30d: number,
    status: 'ACTIVE' | 'SUSPENDED',
    online: boolean,
    commissionRate: number | null = null,
  ): MockRest => ({
    id,
    name,
    owner,
    cityId,
    cityName: CITIES.find((c) => c.id === cityId)?.name ?? '',
    rating,
    orders30d,
    status,
    online,
    phone: '0913***4521',
    shebaMasked: 'IR62**************************12',
    menu: [
      { category: 'کباب', count: 8 },
      { category: 'خوراک', count: 5 },
      { category: 'نوشیدنی', count: 6 },
    ],
    stats: { orders30d, revenue30d: orders30d * 420_000 },
    faultCancels30d: orders30d > 100 ? 2 : 0,
    finance: { commissionRate, debtCap: null },
    defaultCommissionRate: DEFAULT_COMMISSION,
    delivery: { deliveryProvider: 'LOGHMECHI', ownCourierFee: null, ownCourierRadiusKm: null, history: [] },
  });
  return [
    mk('r1', 'رستوران سنتی شهرضا', 'حسین کریمی', 'shahreza', 4.7, 412, 'ACTIVE', true),
    mk('r2', 'پیتزا ناپل', 'مریم احمدی', 'shahreza', 4.4, 268, 'ACTIVE', false, 10),
    mk('r3', 'ساندویچ کاظم', 'کاظم رضایی', 'shahreza', 3.9, 97, 'SUSPENDED', false),
    mk('r4', 'کبابی نائین', 'علی نوری', 'nain', 4.2, 150, 'ACTIVE', true),
    mk('r5', 'فست‌فود جم', 'سارا موسوی', 'jam', null, 0, 'ACTIVE', false),
  ];
}
let rests = seedRestaurants();
/** The demo restaurants (tests). */
export const mockRestaurants = () => rests;
const restRow = (r: MockRest): RestRow => ({
  id: r.id,
  name: r.name,
  owner: r.owner,
  cityId: r.cityId,
  rating: r.rating,
  orders30d: r.orders30d,
  status: r.status,
  online: r.online,
});
const profileOf = (r: MockRest): RestProfile => {
  const { delivery: _d, ...rest } = r;
  void _d;
  return rest;
};
/** A city admin reaches only its own city (the server decides; the mock does the same). */
const restFor = (me: Me, id: string) => {
  const r = rests.find((x) => x.id === id);
  return r && (me.role === 'super' || r.cityId === me.city?.id) ? r : null;
};
const gate = (): { me: Me } | { res: Response } => {
  const me = signedIn();
  return me ? { me } : { res: problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.') };
};
const checkConfirm = (b: { reason?: string; password?: string }) =>
  b.password !== DEMO_PASSWORD
    ? problem(400, 'CONFIRM_PASSWORD_INVALID', 'رمز عبور نادرست است.')
    : (b.reason ?? '').trim().length < 10
      ? problem(400, 'VALIDATION', 'دلیل را کامل‌تر بنویسید.')
      : null;
const logAudit = (
  me: Me,
  action: string,
  target: { id: string; name: string },
  before: unknown,
  after: unknown,
  reason: string,
  kind = 'restaurant',
) => {
  const entry: Audit = {
    id: `L${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    actor: { id: me.id, name: me.name },
    action,
    actionLabel: ACTIONS[action] ?? action,
    target: `${kind}:${target.id}`,
    targetLabel: target.name,
    before,
    after,
    reason,
    ip: '192.168.1.24',
  };
  audit = [entry, ...audit];
  return entry;
};

type CourierProfile = components['schemas']['AdminCourierProfile'];
function seedCouriers(): CourierProfile[] {
  const mk = (
    id: string,
    name: string,
    phone: string,
    cityId: string,
    rating: number | null,
    deliveriesToday: number,
    status: 'ACTIVE' | 'SUSPENDED',
    online: boolean,
    documents: CourierProfile['documents'],
  ): CourierProfile => ({
    id,
    name,
    phone,
    cityId,
    cityName: CITIES.find((c) => c.id === cityId)?.name ?? '',
    rating,
    deliveriesToday,
    status,
    online,
    shebaMasked: 'IR38**************************47',
    earned: deliveriesToday * 38_000 * 12,
    cashInHand: deliveriesToday * 21_000,
    documents,
  });
  return [
    mk('c1', 'رضا کاظمی', '0913***2210', 'shahreza', 4.8, 9, 'ACTIVE', true, [
      { key: 'national-card', label: 'کارت ملی', expiresAt: null },
      { key: 'insurance', label: 'بیمه‌ی موتور', expiresAt: '2027-06-01' },
    ]),
    mk('c2', 'مهدی صالحی', '0936***1123', 'shahreza', 4.1, 0, 'ACTIVE', false, [
      { key: 'national-card', label: 'کارت ملی', expiresAt: null },
      { key: 'insurance', label: 'بیمه‌ی موتور', expiresAt: '2026-12-25' },
      { key: 'license', label: 'گواهینامه', expiresAt: '2026-11-01' },
    ]),
    mk('c3', 'امید توکلی', '0913***9988', 'shahreza', 3.6, 0, 'SUSPENDED', false, []),
    mk('c4', 'پیمان نوری', '0917***3030', 'nain', null, 2, 'ACTIVE', true, []),
  ];
}
let couriers = seedCouriers();
/** The demo couriers (tests). */
export const mockCouriers = () => couriers;
const courierFor = (me: Me, id: string) => {
  const c = couriers.find((x) => x.id === id);
  return c && (me.role === 'super' || c.cityId === me.city?.id) ? c : null;
};

type Req = components['schemas']['RegistrationRequest'];
function seedRequests(): Req[] {
  const doc = (key: string, label: string, description: string): Req['documents'][number] => ({
    key,
    label,
    type: 'IMAGE',
    description,
  });
  const sheba: Req['documents'][number] = {
    key: 'sheba',
    label: 'شماره‌ی شبا',
    type: 'TEXT',
    maskedValue: 'IR••••••••••••••••••••42',
  };
  const mk = (
    id: string,
    kind: Req['kind'],
    name: string,
    applicant: string,
    phone: string,
    area: string,
    submittedAt: string,
    documents: Req['documents'],
    cityId = 'shahreza',
  ): Req => ({ id, kind, name, applicant, phone, area, submittedAt, status: 'PENDING', documents, cityId });
  return [
    mk(
      'q1',
      'RESTAURANT',
      'رستوران گل‌سرخ',
      'علی مهدوی',
      '0913***1818',
      'شهرضا، بلوار امام',
      '2026-12-18T08:00:00Z',
      [
        doc('license', 'پروانه‌ی کسب', 'تصویر · ۱٫۲ مگابایت'),
        doc('owner-id', 'کارت ملی مالک', 'تصویر · ۰٫۸ مگابایت'),
        doc('unit-photo', 'عکس واحد', 'تصویر · ۲٫۱ مگابایت'),
        sheba,
      ],
    ),
    mk(
      'q2',
      'RESTAURANT',
      'سرای پدر',
      'پدرام شیرازی',
      '0917***5050',
      'شهرضا، خیابان شریعتی',
      '2026-12-17T08:00:00Z',
      [doc('license', 'پروانه‌ی کسب', 'تصویر · ۱٫۰ مگابایت'), sheba],
    ),
    mk('q3', 'COURIER', 'کیان صالحی', 'کیان صالحی', '0936***1123', 'شهرضا', '2026-12-19T06:00:00Z', [
      doc('national-card', 'کارت ملی', 'تصویر · ۰٫۹ مگابایت'),
      doc('license', 'گواهینامه', 'تصویر · ۱٫۱ مگابایت'),
      doc('insurance', 'بیمه‌ی موتور', 'تصویر · ۱٫۴ مگابایت'),
    ]),
    mk(
      'q4',
      'COURIER',
      'امید رحیمی',
      'امید رحیمی',
      '0913***9988',
      'نائین',
      '2026-12-18T09:00:00Z',
      [doc('national-card', 'کارت ملی', 'تصویر · ۰٫۸ مگابایت')],
      'nain',
    ),
  ];
}
let requests = seedRequests();
/** The demo registration requests (tests). */
export const mockRequests = () => requests;
/** Tests: the next signed URL is already expired (the viewer must ask again). */
export const viewUrlState = { calls: 0, expireFirst: false };
const requestFor = (me: Me, id: string) => {
  const r = requests.find((x) => x.id === id);
  return r && (me.role === 'super' || r.cityId === me.city?.id) ? r : null;
};

type CustomerProfile = components['schemas']['AdminCustomerProfile'];
/** Full numbers stay in the mock "server" only; the panel never receives them. */
const CUSTOMER_PHONES: Record<string, string> = {
  u1: '09131234567',
  u2: '09361110022',
  u3: '09175550033',
  u4: '09120004444',
};
function seedCustomers(): CustomerProfile[] {
  const order = (n: number, restaurantName: string, statusLabel: string, total: number) => ({
    id: `o${n}`,
    number: String(1000 + n),
    restaurantName,
    statusLabel,
    total,
    createdAt: `2026-12-1${n}T12:00:00Z`,
  });
  const mk = (
    id: string,
    name: string,
    phone: string,
    cityId: string,
    orders: number,
    totalSpent: number,
    status: 'ACTIVE' | 'BLOCKED',
    recentOrders: CustomerProfile['recentOrders'],
  ): CustomerProfile => ({
    id,
    name,
    phone,
    cityId,
    cityName: CITIES.find((c) => c.id === cityId)?.name ?? '',
    orders,
    totalSpent,
    status,
    recentOrders,
  });
  return [
    mk('u1', 'زهرا محمدی', '0913***4567', 'shahreza', 14, 2_840_000, 'ACTIVE', [
      order(8, 'رستوران سنتی شهرضا', 'تحویل شد', 420_000),
      order(7, 'پیتزا ناپل', 'لغو شد', 310_000),
    ]),
    mk('u2', 'حسین رضایی', '0936***0022', 'shahreza', 3, 540_000, 'ACTIVE', []),
    mk('u3', 'مینا کریمی', '0917***0033', 'shahreza', 22, 5_100_000, 'BLOCKED', [
      order(9, 'ساندویچ کاظم', 'تحویل شد', 150_000),
    ]),
    mk('u4', 'سعید نوری', '0912***4444', 'nain', 1, 90_000, 'ACTIVE', []),
  ];
}
let customers = seedCustomers();
/** The demo customers (tests). */
export const mockCustomers = () => customers;
/** The last `q` the customers list received (tests: proves the panel normalized the phone). */
export const customerSearch = { last: '' };
const customerFor = (me: Me, id: string) => {
  const c = customers.find((x) => x.id === id);
  return c && (me.role === 'super' || c.cityId === me.city?.id) ? c : null;
};

type ShebaReq = components['schemas']['ShebaRequest'];
type Photo = components['schemas']['DishPhoto'];
function seedSheba(): ShebaReq[] {
  return [
    {
      id: 'sq1',
      kind: 'RESTAURANT',
      name: 'کافه باغ',
      ownerName: 'ملیحه صادقی',
      holderName: 'ملیحه صادقی',
      bank: 'بانک ملی',
      oldSheba: 'IR06••••••••••••••••••1234',
      newSheba: 'IR64••••••••••••••••••5544',
      holderMatches: true,
      otpVerified: true,
      submittedAt: '2026-12-18T08:00:00Z',
      status: 'PENDING',
    },
    {
      id: 'sq2',
      kind: 'COURIER',
      name: 'مهدی احمدی',
      ownerName: 'مهدی احمدی',
      holderName: 'حامد احمدی',
      bank: 'بانک ملت',
      oldSheba: null,
      newSheba: 'IR55••••••••••••••••••2211',
      holderMatches: false,
      otpVerified: true,
      submittedAt: '2026-12-19T06:00:00Z',
      status: 'PENDING',
    },
  ];
}
function seedPhotos(): Photo[] {
  const mk = (
    id: string,
    dishName: string,
    restaurantId: string,
    restaurantName: string,
    cityId: string,
    at: string,
  ): Photo => ({
    id,
    dishName,
    restaurantId,
    restaurantName,
    cityId,
    photoUrl: `https://files.dokoon.example/doc/photo-${id}.svg`,
    submittedAt: at,
    status: 'PENDING',
    rejectReason: null,
  });
  return [
    mk('f1', 'چلوکباب برگ', 'r1', 'رستوران سنتی شهرضا', 'shahreza', '2026-12-19T06:12:00Z'),
    mk('f2', 'پیتزا مخصوص', 'r2', 'پیتزا ناپل', 'shahreza', '2026-12-19T08:05:00Z'),
    mk('f3', 'لاته', 'r4', 'کافه نائین', 'nain', '2026-12-18T10:00:00Z'),
  ];
}
let shebaRequests = seedSheba();
let dishPhotos = seedPhotos();
/** The demo review queues (tests). */
export const mockSheba = () => shebaRequests;
export const mockPhotos = () => dishPhotos;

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
    const body = (await request.json()) as components['schemas']['FirstPasswordRequest'];
    if (body.setupToken !== SETUP_TOKEN) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
    const me = Object.values(ACCOUNTS)[0];
    setCookie(SID, me.id);
    setCookie(CSRF_COOKIE, crypto.randomUUID());
    return HttpResponse.json(me);
  }),
  http.post(p('/auth/otp/request'), () => HttpResponse.json({ resendAfterSec: 60, codeLength: 4 })),
  http.post(p('/auth/verify'), async ({ request }) => {
    const body = (await request.json()) as components['schemas']['FirstVerifyRequest'];
    if (body.code !== DEMO_PHONE_CODE) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
    return HttpResponse.json({ setupToken: SETUP_TOKEN });
  }),
  http.post(p('/auth/password/change'), async ({ request }) => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    const body = (await request.json()) as components['schemas']['ChangePasswordRequest'];
    if (body.currentPassword !== DEMO_PASSWORD || body.code !== DEMO_PHONE_CODE)
      return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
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
    if (params.list === 'orders') return HttpResponse.json(ordersExport(new URL(request.url).searchParams));
    if (params.list === 'commission') {
      const { _from, ...table } = commissionExport(new URL(request.url).searchParams);
      void _from;
      return HttpResponse.json(table);
    }
    if (params.list === 'settlements-restaurant' || params.list === 'settlements-courier')
      return HttpResponse.json(
        settlementsExport(
          me,
          params.list === 'settlements-restaurant' ? 'RESTAURANT' : 'COURIER',
          new URL(request.url).searchParams,
        ),
      );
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
  http.get(p('/restaurants'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const u = new URL(request.url).searchParams;
    const q = (u.get('q') ?? '').trim();
    const status = u.get('status');
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const city = g.me.role === 'city' ? g.me.city?.id : u.get('cityId');
    const rows = rests
      .filter((r) => !city || r.cityId === city)
      .filter((r) => !q || r.name.includes(q) || r.owner.includes(q))
      .filter(
        (r) =>
          !status ||
          (status === 'suspended'
            ? r.status === 'SUSPENDED'
            : r.status === 'ACTIVE' && (status !== 'online' || r.online)),
      );
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize).map(restRow),
    });
  }),
  http.get(p('/restaurants/:id'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = restFor(g.me, String(params.id));
    return r ? HttpResponse.json(profileOf(r)) : problem(404, 'NOT_FOUND', 'رستوران پیدا نشد.');
  }),
  http.put(p('/restaurants/:id/suspension'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = restFor(g.me, String(params.id));
    if (!r) return problem(404, 'NOT_FOUND', 'رستوران پیدا نشد.');
    const b = (await request.json()) as { suspended: boolean; reason?: string; password?: string };
    const bad = checkConfirm(b);
    if (bad) return bad;
    const next = b.suspended ? 'SUSPENDED' : 'ACTIVE';
    if (r.status === next) return problem(409, 'CONFLICT', 'وضعیت رستوران هم‌زمان تغییر کرد.');
    logAudit(
      g.me,
      b.suspended ? 'RESTAURANT_SUSPENDED' : 'RESTAURANT_REACTIVATED',
      r,
      r.status,
      next,
      b.reason ?? '',
    );
    r.status = next;
    if (b.suspended) r.online = false;
    return HttpResponse.json(profileOf(r));
  }),
  http.get(p('/restaurants/:id/delivery'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = restFor(g.me, String(params.id));
    return r ? HttpResponse.json(r.delivery) : problem(404, 'NOT_FOUND', 'رستوران پیدا نشد.');
  }),
  http.put(p('/restaurants/:id/delivery'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = restFor(g.me, String(params.id));
    if (!r) return problem(404, 'NOT_FOUND', 'رستوران پیدا نشد.');
    const b = (await request.json()) as components['schemas']['DeliverySettingsInput'] & {
      reason?: string;
      password?: string;
    };
    const bad = checkConfirm(b);
    if (bad) return bad;
    if (b.deliveryProvider === 'RESTAURANT' && (b.ownCourierFee == null || !b.ownCourierRadiusKm))
      return problem(400, 'VALIDATION', 'برای پیک رستوران، هزینه‌ی ارسال و محدوده لازم است.');
    const before = r.delivery.deliveryProvider;
    const entry = logAudit(
      g.me,
      'RESTAURANT_DELIVERY_CHANGED',
      r,
      before,
      b.deliveryProvider,
      b.reason ?? '',
    );
    r.delivery = {
      deliveryProvider: b.deliveryProvider,
      ownCourierFee: b.deliveryProvider === 'RESTAURANT' ? (b.ownCourierFee ?? null) : null,
      ownCourierRadiusKm: b.deliveryProvider === 'RESTAURANT' ? (b.ownCourierRadiusKm ?? null) : null,
      history: [entry, ...r.delivery.history],
    };
    return HttpResponse.json(r.delivery);
  }),
  http.put(p('/restaurants/:id/finance-overrides'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    if (g.me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    const r = restFor(g.me, String(params.id));
    if (!r) return problem(404, 'NOT_FOUND', 'رستوران پیدا نشد.');
    const b = (await request.json()) as components['schemas']['FinanceOverrides'] & {
      reason?: string;
      password?: string;
    };
    const bad = checkConfirm(b);
    if (bad) return bad;
    if (b.commissionRate !== null && (b.commissionRate < 0 || b.commissionRate > 100))
      return problem(400, 'VALIDATION', 'درصد کمیسیون باید بین ۰ تا ۱۰۰ باشد.');
    logAudit(
      g.me,
      'RESTAURANT_COMMISSION_CHANGED',
      r,
      r.finance.commissionRate ?? 'پیش‌فرض',
      b.commissionRate ?? 'پیش‌فرض',
      b.reason ?? '',
    );
    r.finance = { commissionRate: b.commissionRate, debtCap: b.debtCap };
    return HttpResponse.json(r.finance);
  }),
  http.get(p('/couriers'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const u = new URL(request.url).searchParams;
    const q = (u.get('q') ?? '').trim();
    const status = u.get('status');
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const city = g.me.role === 'city' ? g.me.city?.id : u.get('cityId');
    const rows = couriers
      .filter((c) => !city || c.cityId === city)
      .filter((c) => !q || c.name.includes(q))
      .filter(
        (c) =>
          !status ||
          (status === 'suspended'
            ? c.status === 'SUSPENDED'
            : c.status === 'ACTIVE' && (status !== 'online' || c.online)),
      );
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize).map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        cityId: c.cityId,
        rating: c.rating,
        deliveriesToday: c.deliveriesToday,
        status: c.status,
        online: c.online,
      })),
    });
  }),
  http.get(p('/couriers/:id'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const c = courierFor(g.me, String(params.id));
    return c ? HttpResponse.json(c) : problem(404, 'NOT_FOUND', 'پیک پیدا نشد.');
  }),
  http.put(p('/couriers/:id/suspension'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const c = courierFor(g.me, String(params.id));
    if (!c) return problem(404, 'NOT_FOUND', 'پیک پیدا نشد.');
    const b = (await request.json()) as { suspended: boolean; reason?: string; password?: string };
    const bad = checkConfirm(b);
    if (bad) return bad;
    const next = b.suspended ? 'SUSPENDED' : 'ACTIVE';
    if (c.status === next) return problem(409, 'CONFLICT', 'وضعیت پیک هم‌زمان تغییر کرد.');
    logAudit(
      g.me,
      b.suspended ? 'COURIER_SUSPENDED' : 'COURIER_REACTIVATED',
      c,
      c.status,
      next,
      b.reason ?? '',
      'courier',
    );
    c.status = next;
    if (b.suspended) c.online = false;
    return HttpResponse.json(c);
  }),
  http.get(p('/registration-requests'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const u = new URL(request.url).searchParams;
    const kind = u.get('kind');
    if (kind !== 'RESTAURANT' && kind !== 'COURIER')
      return problem(400, 'VALIDATION', 'نوع درخواست لازم است.');
    const status = u.get('status') ?? 'PENDING';
    const q = (u.get('q') ?? '').trim();
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const city = g.me.role === 'city' ? g.me.city?.id : u.get('cityId');
    const rows = requests
      .filter((r) => r.kind === kind && r.status === status && (!city || r.cityId === city))
      .filter((r) => !q || r.name.includes(q) || r.applicant.includes(q))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize).map(({ documents: _d, ...row }) => {
        void _d;
        return row;
      }),
    });
  }),
  http.get(p('/registration-requests/:id'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = requestFor(g.me, String(params.id));
    return r ? HttpResponse.json(r) : problem(404, 'NOT_FOUND', 'درخواست پیدا نشد.');
  }),
  http.post(p('/registration-requests/:id/documents/:docKey/view-url'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = requestFor(g.me, String(params.id));
    const d = r?.documents.find((x) => x.key === params.docKey && x.type !== 'TEXT');
    if (!r || !d) return problem(404, 'NOT_FOUND', 'مدرک پیدا نشد.');
    viewUrlState.calls += 1;
    logAudit(
      g.me,
      'DOCUMENT_VIEWED',
      { id: r.id, name: `${r.name} · ${d.label}` },
      null,
      'لینک امضاشده',
      '',
      'request',
    );
    const past = viewUrlState.expireFirst && viewUrlState.calls === 1;
    return HttpResponse.json(
      {
        url: `https://files.dokoon.example/doc/${r.id}-${d.key}.svg?sig=${viewUrlState.calls}`,
        expiresAt: new Date(Date.now() + (past ? -1000 : 120_000)).toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }),
  http.get(
    'https://files.dokoon.example/doc/:name',
    () =>
      new HttpResponse(
        '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#eee"/><text x="160" y="105" text-anchor="middle" font-size="20">sample</text></svg>',
        { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } },
      ),
  ),
  http.post(p('/registration-requests/:id/decision'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const r = requestFor(g.me, String(params.id));
    if (!r) return problem(404, 'NOT_FOUND', 'درخواست پیدا نشد.');
    const b = (await request.json()) as components['schemas']['RegistrationDecision'];
    const reason = (b.reason ?? '').trim();
    if (b.decision === 'REJECT' && reason.length < 5)
      return problem(400, 'VALIDATION', 'دلیل رد را بنویسید.');
    if (r.status !== 'PENDING') return problem(409, 'CONFLICT', 'این درخواست قبلاً بررسی شد.');
    const ok = b.decision === 'APPROVE';
    r.status = ok ? 'APPROVED' : 'REJECTED';
    r.rejectReason = ok ? null : reason;
    logAudit(
      g.me,
      ok ? 'REGISTRATION_APPROVED' : 'REGISTRATION_REJECTED',
      r,
      'PENDING',
      r.status,
      reason,
      'request',
    );
    return HttpResponse.json(r);
  }),
  http.get(p('/customers'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const u = new URL(request.url).searchParams;
    const q = (u.get('q') ?? '').trim();
    customerSearch.last = q;
    const status = u.get('status');
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const city = g.me.role === 'city' ? g.me.city?.id : u.get('cityId');
    const rows = customers
      .filter((c) => !city || c.cityId === city)
      .filter((c) => !q || c.name.includes(q) || CUSTOMER_PHONES[c.id] === q)
      .filter((c) => !status || c.status === status.toUpperCase());
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize).map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        cityId: c.cityId,
        orders: c.orders,
        totalSpent: c.totalSpent,
        status: c.status,
      })),
    });
  }),
  http.get(p('/customers/:id'), ({ params }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const c = customerFor(g.me, String(params.id));
    return c ? HttpResponse.json(c) : problem(404, 'NOT_FOUND', 'مشتری پیدا نشد.');
  }),
  http.put(p('/customers/:id/block'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const c = customerFor(g.me, String(params.id));
    if (!c) return problem(404, 'NOT_FOUND', 'مشتری پیدا نشد.');
    const b = (await request.json()) as { blocked: boolean; reason?: string; password?: string };
    const bad = checkConfirm(b);
    if (bad) return bad;
    const next = b.blocked ? 'BLOCKED' : 'ACTIVE';
    if (c.status === next) return problem(409, 'CONFLICT', 'وضعیت مشتری هم‌زمان تغییر کرد.');
    logAudit(
      g.me,
      b.blocked ? 'CUSTOMER_BLOCKED' : 'CUSTOMER_UNBLOCKED',
      c,
      c.status,
      next,
      b.reason ?? '',
      'customer',
    );
    c.status = next;
    return HttpResponse.json(c);
  }),
  http.get(p('/sheba-requests'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    if (g.me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    const u = new URL(request.url).searchParams;
    const status = u.get('status') ?? 'PENDING';
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const rows = shebaRequests.filter((r) => r.status === status);
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize),
    });
  }),
  http.post(p('/sheba-requests/:id/decision'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    if (g.me.role !== 'super') return problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.');
    const r = shebaRequests.find((x) => x.id === params.id);
    if (!r) return problem(404, 'NOT_FOUND', 'درخواست پیدا نشد.');
    const b = (await request.json()) as {
      decision: 'APPROVE' | 'REJECT';
      reason?: string;
      password?: string;
    };
    const bad = checkConfirm(b);
    if (bad) return bad;
    if (r.status !== 'PENDING') return problem(409, 'CONFLICT', 'این درخواست قبلاً بررسی شد.');
    const ok = b.decision === 'APPROVE';
    r.status = ok ? 'APPROVED' : 'REJECTED';
    logAudit(
      g.me,
      ok ? 'SHEBA_APPROVED' : 'SHEBA_REJECTED',
      r,
      r.oldSheba ?? '—',
      ok ? r.newSheba : 'رد شد',
      b.reason ?? '',
      'sheba',
    );
    return HttpResponse.json(r);
  }),
  http.get(p('/dish-photos'), ({ request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const u = new URL(request.url).searchParams;
    const status = u.get('status') ?? 'PENDING';
    const page = Math.max(1, Number(u.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(u.get('pageSize')) || 20));
    const city = g.me.role === 'city' ? g.me.city?.id : u.get('cityId');
    const rows = dishPhotos.filter((x) => x.status === status && (!city || x.cityId === city));
    return HttpResponse.json({
      page,
      pageSize,
      total: rows.length,
      items: rows.slice((page - 1) * pageSize, page * pageSize),
    });
  }),
  http.post(p('/dish-photos/:id/decision'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const x = dishPhotos.find(
      (d) => d.id === params.id && (g.me.role === 'super' || d.cityId === g.me.city?.id),
    );
    if (!x) return problem(404, 'NOT_FOUND', 'عکس پیدا نشد.');
    const b = (await request.json()) as { decision: 'APPROVE' | 'REJECT'; reason?: string };
    const reason = (b.reason ?? '').trim();
    if (b.decision === 'REJECT' && reason.length < 5)
      return problem(400, 'VALIDATION', 'دلیل رد را بنویسید.');
    if (x.status !== 'PENDING') return problem(409, 'CONFLICT', 'این عکس قبلاً بررسی شد.');
    const ok = b.decision === 'APPROVE';
    x.status = ok ? 'APPROVED' : 'REJECTED';
    x.rejectReason = ok ? null : reason;
    logAudit(
      g.me,
      ok ? 'PHOTO_APPROVED' : 'PHOTO_REJECTED',
      { id: x.id, name: `${x.dishName} · ${x.restaurantName}` },
      'PENDING',
      x.status,
      reason,
      'photo',
    );
    return HttpResponse.json(x);
  }),
  http.get(p('/banner-destinations'), () => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(DESTINATIONS);
  }),
  http.get(p('/orders/:id'), ({ params }) => {
    if (params.id === 'live') return undefined; // the live list has its own handler
    const g = gate();
    if ('res' in g) return g.res;
    const d = orderDetailFor(String(params.id));
    return d ? HttpResponse.json(d) : problem(404, 'NOT_FOUND', 'سفارش پیدا نشد.');
  }),
  http.post(p('/orders/:id/cancel'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const id = String(params.id);
    const d = orderDetailFor(id);
    if (!d) return problem(404, 'NOT_FOUND', 'سفارش پیدا نشد.');
    const b = (await request.json()) as { reason?: string; password?: string };
    const bad = checkConfirm(b);
    if (bad) return bad;
    if (!d.canCancel) return problem(409, 'CONFLICT', 'وضعیت سفارش هم‌زمان تغییر کرد.');
    logAudit(
      g.me,
      'ORDER_CANCELLED',
      { id, name: `سفارش ${d.number}` },
      d.status,
      'CANCELLED',
      b.reason ?? '',
      'order',
    );
    cancelOrderMock(id);
    return HttpResponse.json(orderDetailFor(id));
  }),
  http.put(p('/orders/:id/courier'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const id = String(params.id);
    const d = orderDetailFor(id);
    if (!d) return problem(404, 'NOT_FOUND', 'سفارش پیدا نشد.');
    if (d.deliveryProvider !== 'LOGHMECHI')
      return problem(400, 'NOT_LOGHMECHI_ORDER', `فقط سفارش پیک ${BRAND.name} پیک تعیین می‌شود.`);
    const { courierId } = (await request.json()) as { courierId: string };
    const c = courierFor(g.me, courierId);
    if (!c) return problem(400, 'VALIDATION', 'پیک انتخاب‌شده معتبر نیست.');
    assignCourierMock(id, { id: c.id, name: c.name, phone: c.phone });
    return HttpResponse.json(orderDetailFor(id));
  }),
  http.post(p('/orders/:id/calls'), async ({ params, request }) => {
    const g = gate();
    if ('res' in g) return g.res;
    const id = String(params.id);
    if (!orderDetailFor(id)) return problem(404, 'NOT_FOUND', 'سفارش پیدا نشد.');
    const b = (await request.json()) as {
      party: 'CUSTOMER' | 'RESTAURANT' | 'COURIER';
      outcome: 'ANSWERED' | 'NO_ANSWER' | 'BUSY' | 'WRONG_NUMBER' | 'CALL_LATER';
      note: string;
    };
    if (typeof b.note !== 'string' || b.note.length > 500)
      return problem(400, 'VALIDATION', 'یادداشت بیش از ۵۰۰ نویسه است.');
    return HttpResponse.json(addCallMock(id, g.me.name, b), { status: 201 });
  }),
  ...orderHandlers,
  ...makeFinanceHandlers({ signedIn, problem, checkConfirm, logAudit }),
  // before the payments: `/payments/refunds` is not a payment id
  ...makeContentHandlers({ signedIn, problem, checkConfirm, logAudit }),
  ...makePaymentHandlers({ signedIn, problem, checkConfirm, logAudit }),
  ...makeMarketingHandlers({ signedIn, problem, logAudit }),
  ...makeSupportHandlers({ signedIn, problem, checkConfirm, logAudit }),
  ...makeCityHandlers({ signedIn, problem, checkConfirm, logAudit }),
  ...makeSettingsHandlers({ signedIn, problem, checkConfirm, logAudit, cities: () => CITIES }),
  ...makeFleetHandlers({ signedIn, problem, checkConfirm, logAudit }),
  ...makeAdminsHandlers({ signedIn, problem, checkConfirm, logAudit, cities: () => CITIES }),
];
