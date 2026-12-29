import { formatMoney } from '@/lib/format';
import type { components } from '../api/schema';
import { ALL, SEED } from './orders';

/**
 * Order detail mock (KAN-219, mock builds and tests only). The five `m1`..`m5` orders are the §6.B table of
 * ROADMAP-ADMIN (thousand toman: food 500, delivery 50, 12 %). The money numbers are written out here the way the
 * server would store them; the panel never computes them.
 */
type Detail = components['schemas']['OrderDetail'];
type Money = components['schemas']['OrderMoney'];
type Step = components['schemas']['OrderStep'];
type Status = components['schemas']['OrderStatus'];
type CallEntry = components['schemas']['CallLogEntry'];

const K = 1000;
const money = (
  m: Omit<Money, 'restaurantDue' | 'customerPays' | 'restaurantShare' | 'grossTotal' | 'commission'> &
    Partial<Money>,
): Money => {
  const grossTotal = m.itemsTotal - m.restaurantDiscount + m.deliveryFee;
  const commission = Math.floor((grossTotal * m.commissionRate) / 100);
  const customerPays = grossTotal - m.loghmechiDiscount;
  const restaurantShare = grossTotal - commission - m.loghmechiCourierFee;
  return {
    ...m,
    grossTotal,
    commission,
    customerPays,
    restaurantShare,
    restaurantDue: restaurantShare - m.cashHeldByRestaurant,
  };
};
const flat = {
  itemsTotal: 500 * K,
  restaurantDiscount: 0,
  deliveryFee: 50 * K,
  commissionRate: 12,
  loghmechiDiscount: 0,
  loghmechiCourierFee: 0,
  cashHeldByRestaurant: 0,
};

interface Fixture {
  id: string;
  number: string;
  method: 'LOGHMECHI' | 'RESTAURANT' | 'PICKUP';
  money: Money;
}
export const FIXTURES: Fixture[] = [
  { id: 'm1', number: '3001', method: 'LOGHMECHI', money: money({ ...flat, loghmechiCourierFee: 50 * K }) },
  {
    id: 'm2',
    number: '3002',
    method: 'RESTAURANT',
    money: money({ ...flat, cashHeldByRestaurant: 550 * K }),
  },
  {
    id: 'm3',
    number: '3003',
    method: 'PICKUP',
    money: money({ ...flat, deliveryFee: 0, cashHeldByRestaurant: 500 * K }),
  },
  {
    id: 'm4',
    number: '3004',
    method: 'RESTAURANT',
    money: money({ ...flat, loghmechiDiscount: 50 * K, cashHeldByRestaurant: 500 * K }),
  },
  {
    id: 'm5',
    number: '3005',
    method: 'RESTAURANT',
    money: money({ ...flat, restaurantDiscount: 50 * K, cashHeldByRestaurant: 500 * K }),
  },
];

const T = Date.parse('2026-12-17T09:00:00Z');
const REST = { id: 'r1', name: 'رستوران سنتی شهرضا' };

type Base = Pick<
  Detail,
  | 'id'
  | 'number'
  | 'createdAt'
  | 'restaurant'
  | 'customerPhone'
  | 'fulfillmentType'
  | 'deliveryProvider'
  | 'payMethod'
  | 'money'
> & {
  status: Status;
};
const mask = (p: string) => `${p.slice(0, 4)}***${p.slice(-4)}`;

function baseFor(id: string): Base | null {
  const f = FIXTURES.find((x) => x.id === id);
  if (f)
    return {
      id: f.id,
      number: f.number,
      createdAt: new Date(T).toISOString(),
      restaurant: REST,
      customerPhone: '0912***4567',
      status: f.method === 'PICKUP' ? 'READY' : 'ON_WAY',
      fulfillmentType: f.method === 'PICKUP' ? 'PICKUP' : 'DELIVERY',
      deliveryProvider: f.method === 'PICKUP' ? null : f.method,
      payMethod: 'CASH',
      money: f.money,
    };
  const row = ALL.find((o) => o.id === id);
  if (row)
    return {
      ...row,
      customerPhone: mask(row.phoneFull),
      money: generic(row.total, row.fulfillmentType, row.deliveryProvider, row.payMethod),
    };
  const live = SEED.find((o) => o.id === id);
  if (live) {
    const { ageMin, ...o } = live;
    return {
      ...o,
      createdAt: new Date(T - ageMin * 60_000).toISOString(),
      customerPhone: '0913***1234',
      payMethod: o.paymentState === 'CASH' ? 'CASH' : 'ONLINE',
      money: generic(
        o.total,
        o.fulfillmentType,
        o.deliveryProvider,
        o.paymentState === 'CASH' ? 'CASH' : 'ONLINE',
      ),
    };
  }
  return null;
}

function generic(total: number, ft: string, dp: string | null, pay: string): Money {
  const fee = ft === 'PICKUP' ? 0 : 50 * K;
  const dokoon = dp === 'LOGHMECHI';
  return money({
    itemsTotal: total - fee,
    restaurantDiscount: 0,
    deliveryFee: fee,
    commissionRate: 12,
    loghmechiDiscount: 0,
    loghmechiCourierFee: dokoon ? 50 * K : 0,
    cashHeldByRestaurant: pay === 'CASH' && !dokoon ? total : 0,
  });
}

interface Extra {
  status?: Status;
  courier?: Detail['courier'];
  cancelledAt?: string;
  calls: CallEntry[];
}
let extras = new Map<string, Extra>();
export const resetOrderDetails = () => {
  extras = new Map();
};
const extra = (id: string) => {
  let e = extras.get(id);
  if (!e) extras.set(id, (e = { calls: [] }));
  return e;
};

const ORDER: Step[] = ['CREATED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY', 'ON_WAY', 'DELIVERED'];
const reached: Record<Status, Step> = {
  AWAIT_PAY: 'CREATED',
  NEW: 'PAID',
  PREPARING: 'PREPARING',
  READY: 'READY',
  ON_WAY: 'ON_WAY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'PAID',
  REFUSED: 'PAID',
};
const ACTOR: Record<
  Step,
  { kind: 'CUSTOMER' | 'RESTAURANT' | 'COURIER' | 'ADMIN' | 'SYSTEM'; name: string }
> = {
  CREATED: { kind: 'CUSTOMER', name: 'مشتری' },
  PAID: { kind: 'SYSTEM', name: 'درگاه' },
  ACCEPTED: { kind: 'RESTAURANT', name: REST.name },
  PREPARING: { kind: 'RESTAURANT', name: REST.name },
  READY: { kind: 'RESTAURANT', name: REST.name },
  ON_WAY: { kind: 'COURIER', name: 'پیک' },
  DELIVERED: { kind: 'COURIER', name: 'پیک' },
  CANCELLED: { kind: 'ADMIN', name: 'ادمین' },
  REFUSED: { kind: 'RESTAURANT', name: REST.name },
};

export function orderDetailFor(id: string): Detail | null {
  const b = baseFor(id);
  if (!b) return null;
  const e = extra(id);
  const status = e.status ?? b.status;
  const pickup = b.fulfillmentType === 'PICKUP';
  const upTo = ORDER.indexOf(reached[status]);
  const steps = ORDER.slice(0, upTo + 1).filter((s) => !(pickup && s === 'ON_WAY'));
  const created = Date.parse(b.createdAt);
  const timeline = steps.map((step, i) => ({
    step,
    at: new Date(created + i * 4 * 60_000).toISOString(),
    actor: ACTOR[step],
  }));
  if (status === 'CANCELLED' || status === 'REFUSED')
    timeline.push({
      step: status,
      at: e.cancelledAt ?? new Date(created + 30 * 60_000).toISOString(),
      actor: ACTOR[status],
    });
  const live = !['DELIVERED', 'CANCELLED', 'REFUSED'].includes(status);
  const dokoon = b.deliveryProvider === 'LOGHMECHI';
  const assigned =
    e.courier !== undefined
      ? e.courier
      : dokoon && ['READY', 'ON_WAY'].includes(status) && b.id !== 'o3'
        ? { id: 'c-demo', name: 'پیک نمونه', phone: '0935***2211' }
        : null;
  const { money: m, ...rest } = b;
  return {
    ...rest,
    status,
    money: m,
    payment: {
      state: b.payMethod === 'CASH' ? 'CASH' : b.id === 'o1' ? 'UNKNOWN' : 'PAID',
      paymentId: b.payMethod === 'CASH' ? null : `P-${b.number}`,
    },
    courier: pickup ? null : assigned,
    timeline,
    callLog: e.calls,
    canCancel: live,
    cancelConsequence: live
      ? b.payMethod === 'ONLINE'
        ? `مبلغ ${formatMoney(m.customerPays)} به کارت مشتری برگردانده می‌شود و کمیسیون سفارش برمی‌گردد.`
        : 'سفارش نقدی است؛ پولی برگردانده نمی‌شود و کمیسیون سفارش برمی‌گردد.'
      : null,
    canAssignCourier: live && dokoon && status !== 'AWAIT_PAY' && status !== 'NEW',
  };
}

export const cancelOrderMock = (id: string) => {
  const e = extra(id);
  e.status = 'CANCELLED';
  e.cancelledAt = new Date().toISOString();
};
export const assignCourierMock = (id: string, courier: { id: string; name: string; phone: string }) => {
  extra(id).courier = courier;
};
export function addCallMock(
  id: string,
  admin: string,
  input: Pick<CallEntry, 'party' | 'outcome' | 'note'>,
): CallEntry {
  const e = extra(id);
  const entry: CallEntry = { id: `call${e.calls.length + 1}`, at: new Date().toISOString(), admin, ...input };
  e.calls = [entry, ...e.calls];
  return entry;
}
