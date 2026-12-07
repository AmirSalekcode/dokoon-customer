import { describe, expect, it } from 'vitest';
import { listStats } from './listStats';

// KAN-193: the hero's live numbers come from the list itself, and only when the whole list is loaded.
describe('listStats', () => {
  const items = [
    { id: 'a', open: true, offer: '۱۰٪ تخفیف' },
    { id: 'b', open: false, offer: '' },
    { id: 'c', open: true, badge: { text: 'تا ۲۰٪ تخفیف', tone: 'red' as const } },
  ];

  it('counts restaurants, open ones and ones with a discount', () => {
    expect(listStats(items, true)).toEqual({ total: 3, open: 2, discount: 2 });
  });

  it('says nothing while more pages exist (a partial count would be wrong)', () => {
    expect(listStats(items, false)).toBeNull();
  });

  it('says nothing for an empty list', () => {
    expect(listStats([], true)).toBeNull();
  });
});
