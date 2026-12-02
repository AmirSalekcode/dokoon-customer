import { describe, expect, it } from 'vitest';
import { activePromos } from './activePromos';

// KAN-150: an expired promo (`expiresAt` in the past) is never shown.
const NOW = Date.parse('2026-12-02T12:00:00Z');
const promo = (code: string, expiresAt?: string) => ({ code, title: code, expiresAt });

describe('activePromos', () => {
  it('keeps promos without an end and promos that end later', () => {
    const list = [promo('A'), promo('B', '2026-12-03T00:00:00Z')];
    expect(activePromos(list, NOW).map((p) => p.code)).toEqual(['A', 'B']);
  });
  it('drops promos whose end has passed', () => {
    const list = [promo('A', '2026-12-02T11:59:59Z'), promo('B', '2026-12-02T12:00:01Z')];
    expect(activePromos(list, NOW).map((p) => p.code)).toEqual(['B']);
  });
  it('hides a promo whose end cannot be read, like the food discounts do', () => {
    expect(activePromos([promo('A', 'garbage')], NOW)).toHaveLength(0);
  });
});
