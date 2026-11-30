import { beforeEach, describe, expect, it } from 'vitest';
import { useCart } from '@/cart/cart';

// KAN-135: the site uses the customer cart store: same storage key, one restaurant at a time.
const line = (foodId: string) => ({ foodId, title: foodId, unitPrice: 1000, options: [] });

beforeEach(() => useCart.getState().clear());

describe('shared cart on the site', () => {
  it('is saved under the same key as the customer app', () => {
    useCart.getState().add({ id: 'r1', name: 'a' }, line('f1'));
    expect(JSON.parse(localStorage.getItem('dk-cart') ?? '{}')).toMatchObject({ restaurant: { id: 'r1' } });
  });

  it('asks before replacing the cart of another restaurant', () => {
    useCart.getState().add({ id: 'r1', name: 'a' }, line('f1'));
    expect(useCart.getState().add({ id: 'r2', name: 'b' }, line('f2'))).toBe('needs-confirm');
    expect(useCart.getState().restaurant?.id).toBe('r1');
  });
});
