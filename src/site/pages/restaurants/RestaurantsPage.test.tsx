import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter } from '../../router/router';
import RestaurantsPage from './RestaurantsPage';

// KAN-146 (S5.1): the list state lives in the URL; same server query as the customer app.
const state = vi.hoisted(() => ({
  restaurantQueries: [] as Record<string, unknown>[],
  empty: false,
}));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async (path: string, opts?: { params?: { query?: Record<string, unknown> } }) => {
      if (path === '/home') {
        return { data: { categories: [{ id: 'kebab', title: 'کبابی' }], sections: [] } };
      }
      state.restaurantQueries.push(opts?.params?.query ?? {});
      return {
        data: {
          items: state.empty ? [] : [{ id: 'r1', name: 'کبابی نمونه', open: false, etaMin: 20, etaMax: 30 }],
          nextCursor: null,
        },
      };
    },
  }),
}));

let stop: () => void;
const start = (url: string) => {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  render(<RestaurantsPage />);
};

beforeEach(() => {
  state.restaurantQueries = [];
  state.empty = false;
  localStorage.clear();
});
afterEach(() => {
  stop?.();
  cleanup();
});

describe('RestaurantsPage', () => {
  it('reads category and filters from the URL and asks the server the same way as the app', async () => {
    start('/restaurants?cat=kebab&open=1&sort=eta');
    expect(await screen.findByText('کبابی نمونه')).toBeTruthy();
    expect(state.restaurantQueries[0]).toEqual({ category: 'kebab', sort: 'eta', openNow: true });
  });

  it('writes a picked category to the URL without leaving the page', async () => {
    start('/restaurants');
    await userEvent.click(await screen.findByRole('button', { name: 'کبابی', pressed: false }));
    await waitFor(() => expect(window.location.search).toBe('?cat=kebab'));
    expect(window.location.pathname).toBe('/restaurants');
  });

  it('shows the empty state with a reset that clears the URL', async () => {
    state.empty = true;
    start('/restaurants?cat=kebab');
    await userEvent.click(await screen.findByRole('button', { name: 'حذف فیلترها' }));
    await waitFor(() => expect(window.location.search).toBe(''));
  });
});
