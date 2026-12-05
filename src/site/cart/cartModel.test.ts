import { describe, expect, it } from 'vitest';
import { cartBlock, cartTotal } from './cartModel';

// KAN-151: totals and what blocks «ادامه». No minimum order (D-151): only unavailable food blocks.
const lines = [
  { lineId: 'a', foodId: 'f1', unitPrice: 120_000, qty: 2 },
  { lineId: 'b', foodId: 'f2', unitPrice: 45_000, qty: 1 },
];

describe('cart totals', () => {
  it('sums the lines before the server has quoted', () => {
    expect(cartTotal(lines, null)).toBe(285_000);
  });

  it('takes the server total once quoted', () => {
    expect(cartTotal(lines, { total: 300_000 })).toBe(300_000);
  });
});

describe('what blocks checkout', () => {
  it('nothing blocks a normal cart', () => {
    expect(cartBlock({ lines: [{ foodId: 'f1', available: true }] })).toBe('');
  });

  it('a minimum order from the server never blocks (D-151)', () => {
    expect(cartBlock({ minOrder: 500_000, belowMinBy: 215_000, lines: [] })).toBe('');
  });

  it('an unavailable food blocks with a message', () => {
    expect(cartBlock({ lines: [{ foodId: 'f2', available: false }] })).toMatch(/ناموجود/);
  });
});
