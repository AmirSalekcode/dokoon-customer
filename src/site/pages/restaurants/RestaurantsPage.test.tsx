import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
        return {
          data: {
            categories: [{ id: 'kebab', title: 'کبابی' }],
            sections: [{ id: 'near', title: 'نزدیک شما', restaurants: [{ id: 's1', name: 'رستوران ویژه' }] }],
          },
        };
      }
      if (path === '/cities') return { data: [{ id: 'c1', name: 'شهرضا' }] };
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

  // KAN-185 (D-191): the design's search bar with the filter button; the text goes to GET /restaurants?q=.
  it('searches by text from the URL and sends q to the server', async () => {
    start('/restaurants?q=%DA%A9%D8%A8%D8%A7%D8%A8');
    const box = await screen.findByRole('searchbox', { name: 'دنبال چه رستوران یا غذایی؟' });
    expect(box).toHaveValue('کباب');
    await screen.findByText('کبابی نمونه');
    expect(state.restaurantQueries[0]).toEqual({ sort: 'recommended', q: 'کباب' });
  });

  it('writes typed text to the URL after a pause', async () => {
    start('/restaurants?cat=kebab');
    await userEvent.type(
      await screen.findByRole('searchbox', { name: 'دنبال چه رستوران یا غذایی؟' }),
      'پیتزا',
    );
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('q')).toBe('پیتزا'));
    expect(new URLSearchParams(window.location.search).get('cat')).toBe('kebab');
    await waitFor(() =>
      expect(state.restaurantQueries.at(-1)).toEqual({ category: 'kebab', sort: 'recommended', q: 'پیتزا' }),
    );
  });

  it('opens the filters from the button in the search bar, with the count', async () => {
    start('/restaurants?open=1');
    await userEvent.click(await screen.findByRole('button', { name: 'فیلتر و مرتب‌سازی، ۱ فیلتر فعال' }));
    expect(new URLSearchParams(window.location.search).get('filter')).toBe('1');
  });

  it('offers to clear the search when nothing matches', async () => {
    state.empty = true;
    start('/restaurants?q=zzz');
    await userEvent.click(await screen.findByRole('button', { name: 'حذف فیلترها' }));
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('shows the empty state with a reset that clears the URL', async () => {
    state.empty = true;
    start('/restaurants?cat=kebab');
    await userEvent.click(await screen.findByRole('button', { name: 'حذف فیلترها' }));
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  // KAN-193: design v2 of the list.
  it('names the city in the title and counts the whole list', async () => {
    start('/restaurants');
    expect(await screen.findByRole('heading', { level: 1, name: 'رستوران‌های شهرضا' })).toBeTruthy();
    const stats = await screen.findByRole('list', { name: 'آمار رستوران‌ها' });
    expect(stats.textContent).toContain('۱ رستوران');
    expect(stats.textContent).toContain('۰ همین حالا باز');
  });

  it('shows the first home section as the pick of the day only on the plain list', async () => {
    start('/restaurants');
    expect(await screen.findByRole('heading', { name: 'نزدیک شما' })).toBeTruthy();
    expect(screen.getByText('رستوران ویژه')).toBeTruthy();
    cleanup();
    stop();
    start('/restaurants?open=1');
    await screen.findByText('کبابی نمونه');
    expect(screen.queryByRole('heading', { name: 'نزدیک شما' })).toBeNull();
  });

  it('toggles a quick filter and changes the sort through the URL', async () => {
    start('/restaurants');
    const quick = await screen.findByRole('group', { name: 'فیلتر سریع' });
    await userEvent.click(within(quick).getByRole('button', { name: 'تخفیف‌دار', pressed: false }));
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('disc')).toBe('1'));
    await userEvent.click(within(quick).getByRole('button', { name: 'امتیاز ۴ به بالا' }));
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('rating')).toBe('4'));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'مرتب‌سازی' }), 'rating');
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('sort')).toBe('rating'));
    await waitFor(() =>
      expect(state.restaurantQueries.at(-1)).toEqual({ sort: 'rating', hasDiscount: true, minRating: 4 }),
    );
  });
});
