import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { BRAND } from '@/brand';

/**
 * Orders mock (KAN-217+, mock builds and tests only). Ages are minutes before "now" so a demo screen always
 * shows the same stuck/not-stuck mix. The limits below are the server's initial values and live ONLY here.
 */
type LiveOrder = components['schemas']['LiveOrder'];
export const MOCK_LIMITS: components['schemas']['OrderLimits'] = {
  paymentUnknownMin: 5,
  restaurantMin: 3,
  courierMin: 5,
  customerMin: 10,
};

export interface Seed extends Omit<LiveOrder, 'stageSince'> {
  ageMin: number;
}
const base = {
  restaurant: { id: 'r1', name: 'رستوران سنتی شهرضا' },
  fulfillmentType: 'DELIVERY' as const,
  deliveryProvider: 'LOGHMECHI' as const,
  paymentState: 'PAID' as const,
  attempts: 0,
  total: 550_000,
  courierAssigned: false,
  customerUnreachable: false,
};
export const SEED: Seed[] = [
  { ...base, id: 'o1', number: '1041', status: 'AWAIT_PAY', paymentState: 'UNKNOWN', ageMin: 8, attempts: 1 },
  { ...base, id: 'o2', number: '1042', status: 'NEW', ageMin: 5, attempts: 2 },
  {
    ...base,
    id: 'o3',
    number: '1043',
    status: 'READY',
    ageMin: 9,
    attempts: 3,
    restaurant: { id: 'r2', name: 'پیتزا ناپل' },
    // End of the last wave (D-245): «پیک پیدا نشد»; the customer chose to wait (D-246).
    dispatch: {
      state: 'NOT_FOUND',
      startedAt: new Date(Date.now() - 4 * 60_000).toISOString(),
      customerChoice: 'WAIT',
    },
  },
  {
    ...base,
    id: 'o4',
    number: '1044',
    status: 'READY',
    deliveryProvider: 'RESTAURANT',
    ageMin: 7,
    attempts: 1,
  },
  {
    ...base,
    id: 'o5',
    number: '1045',
    status: 'READY',
    fulfillmentType: 'PICKUP',
    deliveryProvider: null,
    ageMin: 12,
    total: 500_000,
    restaurant: { id: 'r2', name: 'پیتزا ناپل' },
  },
  {
    ...base,
    id: 'o6',
    number: '1046',
    status: 'ON_WAY',
    courierAssigned: true,
    customerUnreachable: true,
    ageMin: 14,
  },
  {
    ...base,
    id: 'o7',
    number: '1047',
    status: 'PREPARING',
    ageMin: 6,
    // The search starts before the food is ready (readyAt - leadMinutes, D-245).
    dispatch: { state: 'SEARCHING', startedAt: new Date(Date.now() - 90_000).toISOString(), wave: 2 },
  },
  {
    ...base,
    id: 'o8',
    number: '1048',
    status: 'ON_WAY',
    courierAssigned: true,
    ageMin: 3,
    paymentState: 'CASH',
  },
];

const signedIn = () => /(?:^|; )dk_mock_admin=[^;]/.test(document.cookie);
const problem = (status: number, code: string, message: string) =>
  HttpResponse.json({ code, message }, { status });

/** The demo live list; a city other than the first has fewer orders so a city change is visible. */
export function liveOrdersFor(cityId: string | null, now = Date.now()): components['schemas']['LiveOrders'] {
  const seeds = cityId && cityId !== 'shahreza' ? SEED.slice(0, 3) : SEED;
  return {
    serverTime: new Date(now).toISOString(),
    items: seeds.map(({ ageMin, ...o }) => ({
      ...o,
      stageSince: new Date(now - ageMin * 60_000).toISOString(),
    })),
  };
}

export const orderHandlers = [
  http.get('*/v1/admin/orders/live', ({ request }) => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(liveOrdersFor(new URL(request.url).searchParams.get('cityId')));
  }),
  http.get('*/v1/admin/settings/order-limits', () =>
    signedIn() ? HttpResponse.json(MOCK_LIMITS) : problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.'),
  ),
];

/* ---- all orders (KAN-218) ---- */
type OrderRow = components['schemas']['OrderRow'];
export type Full = OrderRow & { phoneFull: string };
const RESTS = [
  { id: 'r1', name: 'رستوران سنتی شهرضا' },
  { id: 'r2', name: 'پیتزا ناپل' },
];
const STATUSES: OrderRow['status'][] = ['DELIVERED', 'DELIVERED', 'CANCELLED', 'ON_WAY', 'NEW', 'REFUSED'];
const T0 = Date.parse('2026-12-17T09:00:00Z');
const DAYMS = 86_400_000;
/** 45 demo orders, newest first; full phones stay in this module, only the masked one is sent. */
export const ALL: Full[] = Array.from({ length: 45 }, (_, i) => {
  const kind = i % 3;
  const phoneFull = `0913${String(1000000 + i * 7919).slice(-7)}`;
  return {
    id: `a${i + 1}`,
    number: String(2000 - i),
    createdAt: new Date(T0 - i * 0.4 * DAYMS).toISOString(),
    restaurant: RESTS[i % 2],
    customerPhone: `${phoneFull.slice(0, 4)}***${phoneFull.slice(-4)}`,
    phoneFull,
    status: STATUSES[i % STATUSES.length],
    fulfillmentType: kind === 2 ? 'PICKUP' : 'DELIVERY',
    deliveryProvider: kind === 2 ? null : kind === 1 ? 'RESTAURANT' : 'LOGHMECHI',
    payMethod: i % 4 === 0 ? 'CASH' : 'ONLINE',
    total: 300_000 + i * 10_000,
  };
});
export const mockAllOrders = () => ALL.map(({ phoneFull, ...o }) => (void phoneFull, o));
const digits = (v: string) => v.replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/\D/g, '');
const tehranDay = (iso: string) => new Date(Date.parse(iso) + 3.5 * 3_600_000).toISOString().slice(0, 10);

/** The filters of the list (`get` reads a key), shared by the list and its Excel export. */
function filterOrders(get: (k: string) => string | null, cityId: string | null): Full[] {
  const q = (get('q') ?? '').trim();
  const status = get('status');
  const ft = get('fulfillmentType');
  const dp = get('deliveryProvider');
  const rid = get('restaurantId');
  const from = get('from');
  const to = get('to');
  const city = cityId && cityId !== 'shahreza' ? ALL.slice(0, 12) : ALL;
  return city.filter(
    (o) =>
      (!q || o.number === digits(q) || (digits(q).length >= 7 && o.phoneFull === digits(q))) &&
      (!status || o.status === status) &&
      (!ft || o.fulfillmentType === ft) &&
      (!dp || o.deliveryProvider === dp) &&
      (!rid || o.restaurant.id === rid) &&
      (!from || tehranDay(o.createdAt) >= from) &&
      (!to || tehranDay(o.createdAt) <= to),
  );
}

/** The export table of the all-orders list (called by the shared `/exports/:list` mock). */
export function ordersExport(q: URLSearchParams) {
  const rows = filterOrders((k) => (k === 'q' ? q.get('q') : q.get(`filters[${k}]`)), q.get('cityId'));
  return {
    title: 'همه‌ی سفارش‌ها',
    truncated: false,
    columns: [
      { key: 'number', label: 'سفارش', kind: 'text' },
      { key: 'createdAt', label: 'زمان ثبت', kind: 'datetime' },
      { key: 'restaurant', label: 'رستوران', kind: 'text' },
      { key: 'customerPhone', label: 'شماره‌ی مشتری', kind: 'phone' },
      { key: 'status', label: 'وضعیت', kind: 'text' },
      { key: 'method', label: 'روش تحویل', kind: 'text' },
      { key: 'total', label: 'مبلغ (تومان)', kind: 'number' },
    ],
    rows: rows.map((o) => [
      o.number,
      o.createdAt,
      o.restaurant.name,
      o.customerPhone,
      o.status,
      o.fulfillmentType === 'PICKUP'
        ? 'حضوری'
        : o.deliveryProvider === 'RESTAURANT'
          ? 'پیک رستوران'
          : `پیک ${BRAND.name}`,
      o.total,
    ]),
  };
}

orderHandlers.push(
  http.get('*/v1/admin/orders', ({ request }) => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    const q = new URL(request.url).searchParams;
    const from = q.get('from');
    const to = q.get('to');
    if (from && to && to < from) return problem(400, 'VALIDATION', 'بازه‌ی تاریخ نادرست است.');
    const page = Math.max(1, Number(q.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize')) || 20));
    const all = filterOrders((k) => q.get(k), q.get('cityId'));
    return HttpResponse.json({
      page,
      pageSize,
      total: all.length,
      items: all
        .slice((page - 1) * pageSize, page * pageSize)
        .map(({ phoneFull, ...o }) => (void phoneFull, o)),
    });
  }),
);
