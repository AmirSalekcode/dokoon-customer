import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { initRouter, openOverlay } from '../../router/router';
import RestaurantPage from './RestaurantPage';

// KAN-149 (S5.4): food sheet with option groups, add to the shared cart, other-restaurant confirmation.
const food = {
  id: 'f1',
  title: 'کوبیده',
  price: 1000,
  available: true,
  restaurantId: 'r1',
  optionGroups: [
    {
      id: 'g1',
      title: 'نوع برنج',
      required: true,
      min: 1,
      max: 1,
      options: [
        { id: 'o1', title: 'ایرانی', priceDelta: 0 },
        { id: 'o2', title: 'اسپشیال', priceDelta: 500 },
      ],
    },
  ],
};
vi.mock('../../auth/session', () => ({
  // A guest: the favourite heart sends to sign-in (KAN-158).
  useSiteSession: (pick: (st: { customer: string }) => unknown) => pick({ customer: 'out' }),
  siteApi: () => ({
    GET: async (path: string) => {
      if (path === '/foods/{id}') return { data: food };
      if (path === '/restaurants/{id}') return { data: { id: 'r1', name: 'کبابی نمونه', open: true } };
      return { data: [{ id: 'c1', title: 'کباب‌ها', foods: [food] }] };
    },
  }),
}));

let stop: () => void;
const start = (url: string) => {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  render(<RestaurantPage />);
};
beforeEach(() => useCart.getState().clear());
afterEach(() => {
  stop?.();
  cleanup();
});

describe('food sheet', () => {
  it('opens from ?food= and cannot add before the required group is chosen', async () => {
    start('/r/r1?food=f1');
    const add = await screen.findByRole('button', { name: /گزینه‌ی الزامی را انتخاب کنید/ });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('ثبت نظر')).toBeNull();
  });

  it('adds with the chosen option; the same choice twice is one line with quantity 2', async () => {
    start('/r/r1?food=f1');
    for (let i = 0; i < 2; i++) {
      await userEvent.click(await screen.findByRole('radio', { name: /اسپشیال/ }));
      await userEvent.click(await screen.findByRole('button', { name: /افزودن به سبد/ }));
      await waitFor(() => expect(useCart.getState().lines[0]?.qty).toBe(i + 1));
      if (i === 0) act(() => openOverlay('food', 'f1'));
    }
    const { lines } = useCart.getState();
    expect(lines).toHaveLength(1);
    expect(lines[0].unitPrice).toBe(1500);
    expect(lines[0].options.map((o) => o.id)).toEqual(['o2']);
  });

  it('another restaurant: asks first, and a yes starts a new cart', async () => {
    useCart.getState().add({ id: 'other', name: 'رستوران دیگر' }, {
      foodId: 'x',
      title: 'x',
      unitPrice: 10,
      options: [],
    });
    start('/r/r1?food=f1');
    await userEvent.click(await screen.findByRole('radio', { name: /ایرانی/ }));
    await userEvent.click(await screen.findByRole('button', { name: /افزودن به سبد/ }));
    expect(await screen.findByText('سبد خرید قبلی خالی شود؟')).toBeTruthy();
    expect(useCart.getState().restaurant?.id).toBe('other');
    await userEvent.click(screen.getByRole('button', { name: /خالی کردن سبد و ادامه/ }));
    await waitFor(() => expect(useCart.getState().restaurant?.id).toBe('r1'));
    expect(useCart.getState().lines.map((l) => l.foodId)).toEqual(['f1']);
  });
});
