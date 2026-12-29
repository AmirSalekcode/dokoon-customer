import { describe, expect, it } from 'vitest';
import type { Order } from '../api/types';
import {
  actionsOf,
  agoText,
  canReject,
  clockText,
  extraText,
  methodLabel,
  payText,
  phoneView,
  primaryAction,
  secondsLeft,
  sortLive,
  statusLabel,
  tileView,
} from './present';
import { doneText } from './actions';
import { BRAND } from '@/brand';

const NOW = Date.parse('2026-11-20T12:00:00Z');
const at = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();
const order = (p: Partial<Order>): Order => ({
  id: 'o1',
  no: '1248',
  status: 'new',
  placedAt: at(0),
  customerName: 'زهرا نوری',
  items: [
    { qty: 2, name: 'کوبیده', price: 500000 },
    { qty: 1, name: 'دوغ', price: 25000 },
  ],
  foodsTotal: 525000,
  payment: 'cash',
  ...p,
});

describe('order presentation', () => {
  it('labels, tones and the main action follow the step', () => {
    expect(primaryAction(order({ status: 'new', allowedActions: ['accept', 'reject'] }))).toMatchObject({
      kind: 'accept',
      tone: 'new',
    });
    expect(primaryAction(order({ status: 'prep', allowedActions: ['ready'] }))).toMatchObject({
      kind: 'ready',
      label: 'سفارش آماده است',
    });
    expect(primaryAction(order({ status: 'ready', allowedActions: ['handover'] }))).toMatchObject({
      kind: 'handover',
      tone: 'dark',
    });
    expect(primaryAction(order({ status: 'way' }))).toBeNull();
    expect(primaryAction(order({ status: 'done' }))).toBeNull();
    expect(statusLabel(order({ status: 'expired' }))).toBe('بی‌پاسخ لغو شد');
  });

  it('tile texts are Persian (digits, money, payment)', () => {
    const v = tileView(order({}), NOW);
    expect(v.no).toBe('#۱۲۴۸');
    expect(v.itemsText).toBe('۲× کوبیده، ۱× دوغ');
    expect(v.total).toBe('۵۲۵٬۰۰۰ تومان');
    expect(v.payLabel).toBe('نقدی هنگام تحویل');
    expect(v.pay).toBe('cash');
    expect(v.timeText).toBe('همین الان');
  });

  it('relative time: minutes within the hour, then the clock', () => {
    expect(agoText(at(5), NOW)).toBe('۵ دقیقه پیش');
    expect(agoText(at(90), NOW)).toMatch(/^ساعت [۰-۹]{2}:[۰-۹]{2}$/);
    expect(agoText(at(60 * 30), NOW)).toContain('،');
    expect(agoText(undefined, NOW)).toBe('');
  });

  it('new orders count down to the answer deadline', () => {
    const o = order({ acceptDeadline: new Date(NOW + 125_000).toISOString() });
    expect(secondsLeft(o, NOW)).toBe(125);
    expect(clockText(125)).toBe('۲:۰۵');
    expect(extraText(o, NOW)).toBe('مهلت پاسخ: ۲:۰۵');
    expect(secondsLeft(o, NOW + 200_000)).toBe(0);
    expect(extraText(order({ status: 'prep', prepMinutes: 20 }), NOW)).toBe('زمان آماده‌سازی: ۲۰ دقیقه');
    // The server's stage code is put into words.
    expect(extraText(order({ status: 'way', courier: { name: 'حسین', statusText: 'toCust' } }), NOW)).toBe(
      'پیک: حسین · در مسیر مشتری',
    );
    expect(extraText(order({ status: 'rejected', rejectReason: 'شلوغ' }), NOW)).toBe('دلیل: شلوغ');
    expect(
      extraText(order({ status: 'ready', courier: { name: 'حسین', statusText: 'در راه · 3 دقیقه' } }), NOW),
    ).toBe('پیک: حسین · در راه · ۳ دقیقه');
  });

  it('live lists: ready before way, oldest first', () => {
    const list = sortLive([
      order({ id: 'w', status: 'way', placedAt: at(40) }),
      order({ id: 'r2', status: 'ready', placedAt: at(5) }),
      order({ id: 'r1', status: 'ready', placedAt: at(20) }),
    ]);
    expect(list.map((o) => o.id)).toEqual(['r1', 'r2', 'w']);
  });
});

// KAN-262: delivery method — label, buttons from `allowedActions` only, phone reveal, per-method texts.
describe('delivery method', () => {
  const own = (p: Partial<Order>) =>
    order({ fulfillmentType: 'DELIVERY', deliveryProvider: 'RESTAURANT', allowedActions: [], ...p });
  const dokoon = (p: Partial<Order>) =>
    order({ fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI', allowedActions: [], ...p });
  const pickup = (p: Partial<Order>) =>
    order({ fulfillmentType: 'PICKUP', deliveryProvider: null, allowedActions: [], ...p });

  it('method label comes from the order snapshot', () => {
    expect(methodLabel(own({}))).toBe('پیک رستوران');
    expect(methodLabel(dokoon({}))).toBe(`پیک ${BRAND.name}`);
    expect(methodLabel(pickup({}))).toBe('مراجعهٔ حضوری');
    expect(tileView(own({}), NOW).methodLabel).toBe('پیک رستوران');
    // Legacy orders without a snapshot are Dokoon deliveries.
    expect(methodLabel(order({}))).toBe(`پیک ${BRAND.name}`);
  });

  it('own courier: «سفارش آماده است», «تحویل به پیک شد», then «تحویل داده شد»', () => {
    expect(
      primaryAction(own({ status: 'prep', allowedActions: ['ready', 'extend', 'reject'] })),
    ).toMatchObject({
      kind: 'ready',
      label: 'سفارش آماده است',
    });
    // The newer server sends the own courier off with one step, from «prep» or «ready» (D-261).
    for (const status of ['prep', 'ready'] as const)
      expect(primaryAction(own({ status, allowedActions: ['extend', 'reject', 'ship'] }))).toMatchObject({
        kind: 'ship',
        label: 'تحویل به پیک شد',
      });
    expect(primaryAction(own({ status: 'ready', allowedActions: ['handover'] }))).toMatchObject({
      kind: 'handover',
      label: 'تحویل به پیک شد',
    });
    expect(primaryAction(own({ status: 'way', allowedActions: ['deliver', 'call_customer'] }))).toMatchObject(
      {
        kind: 'deliver',
        label: 'تحویل داده شد',
      },
    );
  });

  it('pickup: «آمادهٔ تحویل» then «تحویل مشتری شد»', () => {
    expect(
      primaryAction(pickup({ status: 'prep', allowedActions: ['ready', 'extend', 'reject'] })),
    ).toMatchObject({
      kind: 'ready',
      label: 'آمادهٔ تحویل',
    });
    expect(primaryAction(pickup({ status: 'ready', allowedActions: ['handover'] }))).toMatchObject({
      kind: 'handover',
      label: 'تحویل مشتری شد',
    });
    expect(statusLabel(pickup({ status: 'ready' }))).toBe('آمادهٔ تحویل');
  });

  it('Dokoon courier flow is unchanged', () => {
    expect(
      primaryAction(dokoon({ status: 'prep', allowedActions: ['ready', 'extend', 'reject'] })),
    ).toMatchObject({
      kind: 'ready',
      label: 'سفارش آماده است',
    });
    expect(primaryAction(dokoon({ status: 'ready', allowedActions: ['handover'] }))).toMatchObject({
      kind: 'handover',
      label: 'تحویل به پیک شد',
    });
    expect(statusLabel(dokoon({ status: 'ready' }))).toBe('آماده تحویل به پیک');
  });

  it('allowedActions decide when the server sends them, whatever the status', () => {
    expect(primaryAction(dokoon({ status: 'prep', allowedActions: [] }))).toBeNull();
    expect(canReject(dokoon({ status: 'prep', allowedActions: ['ready'] }))).toBe(false);
    expect(canReject(dokoon({ status: 'new', allowedActions: ['accept', 'reject'] }))).toBe(true);
  });

  // D-256: the backend sends no allowedActions; its state machine is applied on the order's own fields.
  it('without allowedActions the backend rules apply per method and status', () => {
    const none = { allowedActions: undefined };
    const courier = { name: 'حسین', statusText: 'toRest', canCall: true };
    expect(actionsOf(dokoon({ ...none, status: 'new' }))).toEqual(['accept', 'reject']);
    expect(actionsOf(own({ ...none, status: 'prep' }))).toEqual(['ready', 'extend', 'reject']);
    expect(actionsOf(own({ ...none, status: 'ready' }))).toEqual(['handover']);
    expect(actionsOf(own({ ...none, status: 'way' }))).toEqual(['deliver']);
    expect(actionsOf(pickup({ ...none, status: 'ready' }))).toEqual(['handover']);
    // A Dokoon delivery waits for its courier, and the courier delivers it.
    expect(actionsOf(dokoon({ ...none, status: 'ready' }))).toEqual([]);
    expect(actionsOf(dokoon({ ...none, status: 'ready', courier }))).toEqual(['handover']);
    expect(actionsOf(dokoon({ ...none, status: 'way', courier }))).toEqual([]);
    expect(actionsOf(own({ ...none, status: 'done' }))).toEqual([]);
  });

  it('payment text names who collects the cash', () => {
    expect(payText(dokoon({ payment: 'cash' }))).toBe('نقدی هنگام تحویل؛ پیک از مشتری می‌گیرد');
    expect(payText(own({ payment: 'cash' }))).toBe('نقدی هنگام تحویل؛ پیک رستوران از مشتری می‌گیرد');
    expect(payText(pickup({ payment: 'cash' }))).toBe('نقدی؛ پرداخت در رستوران');
    expect(payText(pickup({ payment: 'online' }))).toBe('پرداخت آنلاین انجام شده است');
  });

  it('customer phone is shown in full only when the server says so', () => {
    const masked = own({
      customerPhoneMasked: '0913•••4410',
      recipient: { name: 'ا', phone: '0913***4410', phoneFull: false },
    });
    expect(phoneView(masked)).toEqual({ text: '۰۹۱۳***۴۴۱۰', full: false });
    const full = own({ recipient: { name: 'ا', phone: '09131234410', phoneFull: true } });
    expect(phoneView(full)).toEqual({ text: '۰۹۱۳۱۲۳۴۴۱۰', full: true, tel: 'tel:09131234410' });
    // The flag, not the shape of the number, decides.
    expect(phoneView(own({ recipient: { name: 'ا', phone: '09131234410', phoneFull: false } }))?.full).toBe(
      false,
    );
  });

  it('done toasts follow the method', () => {
    expect(doneText('ready', pickup({}), {})).toBe('سفارش آماده شد؛ مشتری مطلع می‌شود');
    expect(doneText('ready', dokoon({}), {})).toBe('سفارش آماده شد؛ پیک مطلع می‌شود');
    expect(doneText('ready', own({}), {})).toBe('سفارش آماده شد');
    expect(doneText('handover', own({}), {})).toBe('تحویل به پیک ثبت شد');
    expect(doneText('handover', pickup({}), {})).toBe('تحویل سفارش ثبت شد');
    expect(doneText('deliver', own({}), {})).toBe('تحویل سفارش ثبت شد');
  });

  it('live ordering stays: earlier step first, then oldest', () => {
    const a = own({ id: 'a', status: 'way', placedAt: at(40) });
    const b = pickup({ id: 'b', status: 'ready', placedAt: at(5) });
    const c = dokoon({ id: 'c', status: 'ready', placedAt: at(30) });
    expect(sortLive([a, b, c]).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
});
