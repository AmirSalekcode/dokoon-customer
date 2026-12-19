import { beforeEach, describe, expect, it } from 'vitest';
import type { Order } from '@/api/types';
import { useCart } from '@/cart/cart';
import { chosenFulfillment, useFulfillmentChoice } from '@/features/fulfillmentChoice';
import { reorder } from '@/features/reorder';
import { useNav } from '@/nav/nav';

// KAN-264: a reorder reads the restaurant's CURRENT settings — it never carries the old order's method.
describe('reorder and the delivery method', () => {
  beforeEach(() => {
    useCart.getState().clear();
    useNav.getState().resetTo('home');
    useFulfillmentChoice.getState().set('burger', 'PICKUP');
  });

  it('forgets an earlier pickup choice for that restaurant, so checkout preselects its current method', async () => {
    const old = {
      id: 'o0',
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      restaurant: { id: 'burger', name: 'برگر لاین' },
    } as Order;
    await reorder(old);
    expect(useNav.getState().stack.at(-1)?.screen).toBe('cart');
    const s = useFulfillmentChoice.getState();
    expect(chosenFulfillment(s, 'burger')).toBe('DELIVERY');
  });

  it('leaves the choice of another restaurant alone', async () => {
    useFulfillmentChoice.getState().set('naghsh', 'PICKUP');
    await reorder({ id: 'o0', restaurant: { id: 'burger', name: 'برگر لاین' } } as Order);
    expect(chosenFulfillment(useFulfillmentChoice.getState(), 'naghsh')).toBe('PICKUP');
  });
});
