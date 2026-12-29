import { settlement, stepsFor, timelineRows, type OrderDetail } from './detail';

const at = '2026-12-17T10:00:00Z';
const actor = { kind: 'SYSTEM' as const, name: 'سیستم' };
const base = (o: Partial<OrderDetail>) =>
  ({
    fulfillmentType: 'DELIVERY',
    deliveryProvider: 'LOGHMECHI',
    timeline: [
      { step: 'CREATED', at, actor },
      { step: 'ON_WAY', at, actor },
    ],
    ...o,
  }) as OrderDetail;

describe('order steps per delivery method (D-203)', () => {
  it('pickup has no «در مسیر» step', () => {
    expect(stepsFor('PICKUP')).not.toContain('ON_WAY');
    expect(stepsFor('LOGHMECHI')).toContain('ON_WAY');
    expect(stepsFor('RESTAURANT')).toContain('ON_WAY');
  });
  it('drops timeline entries the method does not have', () => {
    const pickup = timelineRows(base({ fulfillmentType: 'PICKUP', deliveryProvider: null }));
    expect(pickup.map((r) => r.step)).not.toContain('ON_WAY');
    expect(timelineRows(base({})).find((r) => r.step === 'ON_WAY')?.entry).not.toBeNull();
  });
  it('keeps a cancellation at the end', () => {
    const rows = timelineRows(base({ timeline: [{ step: 'CANCELLED', at, actor }] }));
    expect(rows[rows.length - 1].step).toBe('CANCELLED');
  });
});

describe('settlement text from the server value', () => {
  it('positive = due to the restaurant, negative = owed by it', () => {
    expect(settlement({ restaurantDue: 434_000 })).toEqual({ kind: 'due', amount: 434_000 });
    expect(settlement({ restaurantDue: -66_000 })).toEqual({ kind: 'owed', amount: 66_000 });
    expect(settlement({ restaurantDue: 0 })).toEqual({ kind: 'even' });
  });
});
