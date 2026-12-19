import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';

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

interface Seed extends Omit<LiveOrder, 'stageSince'> {
  ageMin: number;
}
const base = {
  restaurant: { id: 'r1', name: 'رستوران سنتی شهرضا' },
  fulfillmentType: 'DELIVERY' as const,
  deliveryProvider: 'DOKOON' as const,
  paymentState: 'PAID' as const,
  attempts: 0,
  total: 550_000,
  courierAssigned: false,
  customerUnreachable: false,
};
const SEED: Seed[] = [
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
  { ...base, id: 'o7', number: '1047', status: 'PREPARING', ageMin: 6 },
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
