import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter } from '../../router/router';
import SearchPage from './SearchPage';

// KAN-147 (S5.2): `q` lives in the URL, typing is debounced, user text is never rendered as HTML.
const state = vi.hoisted(() => ({ searches: [] as string[] }));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async (path: string, opts?: { params?: { query?: { q?: string } } }) => {
      if (path === '/search/suggestions') return { data: { recent: [], popular: ['پیتزا'] } };
      const q = opts?.params?.query?.q ?? '';
      state.searches.push(q);
      return {
        data: {
          restaurants: [{ id: 'r1', name: 'کبابی نمونه', open: true }],
          foods: [
            {
              food: { id: 'f1', title: 'کباب کوبیده', price: 1000, restaurantId: 'r1' },
              restaurant: { id: 'r1', name: 'کبابی نمونه' },
            },
          ],
        },
      };
    },
  }),
}));

let stop: () => void;
const start = (url: string) => {
  window.history.replaceState(null, '', url);
  stop = initRouter();
  render(<SearchPage />);
};

beforeEach(() => {
  state.searches = [];
  localStorage.clear();
});
afterEach(() => {
  stop?.();
  cleanup();
  vi.useRealTimers();
});

describe('SearchPage', () => {
  it('searches the q of the URL and shows restaurants and foods in two groups', async () => {
    start('/search?q=کباب');
    expect(await screen.findByRole('heading', { name: 'رستوران‌ها' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'غذاها' })).toBeTruthy();
    expect(state.searches).toEqual(['کباب']);
  });

  it('sends one request for fast typing and writes the normalized q to the URL', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    start('/search');
    const input = await screen.findByRole('searchbox');
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.type(input, 'كباب ۱');
    expect(state.searches).toEqual([]);
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(state.searches).toEqual(['کباب 1']));
    expect(new URLSearchParams(window.location.search).get('q')).toBe('کباب 1');
  });

  it('shows a hostile q as plain text', async () => {
    start('/search?q=' + encodeURIComponent('<img src=x onerror=alert(1)>'));
    await screen.findByRole('heading', { name: 'رستوران‌ها' });
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeTruthy();
  });
});
