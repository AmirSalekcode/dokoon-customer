import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/errors';
import { useCart } from '@/cart/cart';
import { initRouter } from '../../router/router';
import RestaurantPage from './RestaurantPage';

// KAN-148 (S5.3): closed restaurant cannot be ordered from; unknown restaurant is a 404.
const state = vi.hoisted(() => ({ open: true, missing: false }));
vi.mock('../../auth/session', () => ({
  // A guest: the favourite heart sends to sign-in (KAN-158).
  useSiteSession: (pick: (st: { customer: string }) => unknown) => pick({ customer: 'out' }),
  siteApi: () => ({
    GET: async (path: string) => {
      if (state.missing) return { error: new ApiError({ status: 404, kind: 'e404' }) };
      if (path === '/restaurants/{id}') {
        return {
          data: {
            id: 'r1',
            name: 'کبابی نمونه',
            open: state.open,
            opensNext: 'فردا ساعت ۹',
            etaMin: 20,
            etaMax: 30,
          },
        };
      }
      return {
        data: [
          { id: 'c1', title: 'کباب‌ها', foods: [{ id: 'f1', title: 'کوبیده', price: 1000, available: true }] },
          { id: 'c2', title: 'نوشیدنی', foods: [{ id: 'f2', title: 'دوغ', price: 200, available: true }] },
        ],
      };
    },
  }),
}));

let stop: () => void;
beforeEach(() => {
  state.open = true;
  state.missing = false;
  useCart.getState().clear();
  window.history.replaceState(null, '', '/r/r1');
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('RestaurantPage', () => {
  it('lists the categories as chips and adds a plain food to the cart', async () => {
    render(<RestaurantPage />);
    expect(await screen.findByRole('button', { name: 'نوشیدنی' })).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: 'افزودن کوبیده به سبد' }));
    expect(useCart.getState().lines.map((l) => l.foodId)).toEqual(['f1']);
    // KAN-179: the tab and search results carry the restaurant's own name.
    expect(document.title).toBe('کبابی نمونه | دکون');
  });

  it('closed restaurant: says so and offers no add buttons', async () => {
    state.open = false;
    render(<RestaurantPage />);
    expect(await screen.findByText(/بازشدن بعدی/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /به سبد/ })).toBeNull();
  });

  it('unknown restaurant shows the 404 page', async () => {
    state.missing = true;
    render(<RestaurantPage />);
    expect((await screen.findAllByText(/پیدا نشد|۴۰۴/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "نوشیدنی" })).toBeNull();
  });
});
