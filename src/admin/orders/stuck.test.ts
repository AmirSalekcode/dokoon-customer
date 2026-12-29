import { deliveryMethod } from './method';
import { sortLive, stuckState, statusLabel, type LiveOrder, type OrderLimits } from './stuck';

const LIMITS: OrderLimits = { paymentUnknownMin: 5, restaurantMin: 3, courierMin: 5, customerMin: 10 };
const NOW = Date.parse('2026-12-17T10:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const order = (o: Partial<LiveOrder>): LiveOrder => ({
  id: 'o1',
  number: '1001',
  restaurant: { id: 'r1', name: 'رستوران' },
  status: 'NEW',
  fulfillmentType: 'DELIVERY',
  deliveryProvider: 'LOGHMECHI',
  stageSince: ago(0),
  paymentState: 'PAID',
  attempts: 0,
  total: 500_000,
  courierAssigned: false,
  customerUnreachable: false,
  ...o,
});

describe('stuckState (KAN-217)', () => {
  const cases: [string, Partial<LiveOrder>, number, string | null][] = [
    [
      'payment unknown at the limit is not yet stuck',
      { status: 'AWAIT_PAY', paymentState: 'UNKNOWN' },
      5,
      null,
    ],
    ['payment unknown over 5 min → gw', { status: 'AWAIT_PAY', paymentState: 'UNKNOWN' }, 6, 'gw'],
    [
      'waiting for the customer to pay is never stuck',
      { status: 'AWAIT_PAY', paymentState: 'PAID' },
      60,
      null,
    ],
    ['restaurant has not answered over 3 min → rest', { status: 'NEW' }, 4, 'rest'],
    ['restaurant at 3 min is fine', { status: 'NEW' }, 3, null],
    ['preparing is never stuck', { status: 'PREPARING' }, 90, null],
    ['LOGHMECHI ready without courier over 5 min → cour', { status: 'READY' }, 6, 'cour'],
    ['LOGHMECHI ready with a courier is not stuck', { status: 'READY', courierAssigned: true }, 60, null],
    [
      'RESTAURANT ready over 5 min → rdel (restaurant owns it)',
      { status: 'READY', deliveryProvider: 'RESTAURANT' },
      6,
      'rdel',
    ],
    [
      'PICKUP ready over 10 min → cust',
      { status: 'READY', fulfillmentType: 'PICKUP', deliveryProvider: null },
      11,
      'cust',
    ],
    [
      'PICKUP ready at 6 min is fine (no courier limit)',
      { status: 'READY', fulfillmentType: 'PICKUP', deliveryProvider: null },
      6,
      null,
    ],
    [
      'unreachable customer on the way over 10 min → cust',
      { status: 'ON_WAY', customerUnreachable: true },
      11,
      'cust',
    ],
    ['on the way and reachable is not stuck', { status: 'ON_WAY' }, 90, null],
  ];
  it.each(cases)('%s', (_n, o, min, cause) => {
    expect(stuckState(order({ ...o, stageSince: ago(min) }), LIMITS, NOW)?.cause ?? null).toBe(cause);
  });

  it('reports owner, elapsed, limit, attempts and a suggested action per method', () => {
    const dokoon = stuckState(order({ status: 'READY', stageSince: ago(8), attempts: 3 }), LIMITS, NOW);
    expect(dokoon).toEqual({
      cause: 'cour',
      owner: 'OPS',
      elapsedMin: 8,
      limitMin: 5,
      attempts: 3,
      action: 'ASSIGN_COURIER',
    });
    const own = stuckState(
      order({ status: 'READY', deliveryProvider: 'RESTAURANT', stageSince: ago(8) }),
      LIMITS,
      NOW,
    );
    expect(own).toMatchObject({ owner: 'RESTAURANT', action: 'CALL_RESTAURANT' });
    const pickup = stuckState(
      order({ status: 'READY', fulfillmentType: 'PICKUP', deliveryProvider: null, stageSince: ago(20) }),
      LIMITS,
      NOW,
    );
    expect(pickup).toMatchObject({ owner: 'CUSTOMER', action: 'CALL_CUSTOMER' });
  });

  it('never offers «تعیین پیک» / «پیک پیدا نشد» unless the order is LOGHMECHI', () => {
    for (const o of [
      order({ status: 'READY', deliveryProvider: 'RESTAURANT', stageSince: ago(60) }),
      order({ status: 'READY', fulfillmentType: 'PICKUP', deliveryProvider: null, stageSince: ago(60) }),
    ]) {
      const s = stuckState(o, LIMITS, NOW);
      expect(s?.cause).not.toBe('cour');
      expect(s?.action).not.toBe('ASSIGN_COURIER');
    }
  });

  it('uses the limits it is given, not built-in numbers', () => {
    const o = order({ status: 'NEW', stageSince: ago(4) });
    expect(stuckState(o, { ...LIMITS, restaurantMin: 10 }, NOW)).toBeNull();
    expect(stuckState(o, { ...LIMITS, restaurantMin: 2 }, NOW)?.limitMin).toBe(2);
  });
});

describe('delivery method and step names', () => {
  it('reads the method from the order', () => {
    expect(deliveryMethod(order({}))).toBe('LOGHMECHI');
    expect(deliveryMethod(order({ deliveryProvider: 'RESTAURANT' }))).toBe('RESTAURANT');
    expect(deliveryMethod(order({ fulfillmentType: 'PICKUP', deliveryProvider: null }))).toBe('PICKUP');
  });
  it('pickup has no «در مسیر» / courier wording', () => {
    const p = order({ status: 'READY', fulfillmentType: 'PICKUP', deliveryProvider: null });
    expect(statusLabel(p)).toBe('آماده‌ی تحویل به مشتری');
    expect(statusLabel(order({ status: 'READY' }))).toContain('پیک');
  });
});

describe('sortLive', () => {
  it('puts the most overdue first, then the newest', () => {
    const a = order({ id: 'a', status: 'NEW', stageSince: ago(1) });
    const b = order({ id: 'b', status: 'NEW', stageSince: ago(9) });
    const c = order({ id: 'c', status: 'NEW', stageSince: ago(5) });
    expect(sortLive([a, c, b], LIMITS, NOW).map((o) => o.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('wave dispatch decides «پیک پیدا نشد» (D-245)', () => {
  const ready = (o: Partial<LiveOrder>) => order({ status: 'READY', stageSince: ago(1), ...o });
  const dispatch = (state: 'SEARCHING' | 'FOUND' | 'NOT_FOUND') => ({ state, startedAt: ago(1) });
  it('SEARCHING is never stuck, however long the stage lasts (no courierMin)', () => {
    expect(
      stuckState(ready({ stageSince: ago(30), dispatch: dispatch('SEARCHING') }), LIMITS, NOW),
    ).toBeNull();
  });
  it('NOT_FOUND is stuck at once, with the assign-courier action, before courierMin passes', () => {
    expect(stuckState(ready({ dispatch: dispatch('NOT_FOUND') }), LIMITS, NOW)).toMatchObject({
      cause: 'cour',
      owner: 'OPS',
      action: 'ASSIGN_COURIER',
      byDispatch: true,
    });
  });
  it('NOT_FOUND can happen while the food is still being prepared', () => {
    expect(
      stuckState(order({ status: 'PREPARING', dispatch: dispatch('NOT_FOUND') }), LIMITS, NOW)?.cause,
    ).toBe('cour');
  });
  it('an assigned courier ends it; without dispatch the old courierMin rule stays', () => {
    expect(
      stuckState(ready({ courierAssigned: true, dispatch: dispatch('NOT_FOUND') }), LIMITS, NOW),
    ).toBeNull();
    expect(stuckState(ready({ stageSince: ago(6) }), LIMITS, NOW)?.byDispatch).toBeUndefined();
  });
  it('labels the searching state', () => {
    expect(statusLabel(ready({ dispatch: dispatch('SEARCHING') }))).toBe('آماده، در حال جست‌وجوی پیک');
    expect(statusLabel(order({ status: 'PREPARING', dispatch: dispatch('SEARCHING') }))).toBe(
      'در حال آماده‌سازی، در حال جست‌وجوی پیک',
    );
  });
});
