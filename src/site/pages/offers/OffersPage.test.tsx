import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter } from '../../router/router';
import OffersPage from './OffersPage';

// KAN-150 (S5.5): the four states of /offers; expired promos stay hidden.
const state = vi.hoisted(() => ({
  promos: [] as unknown[],
  rests: [] as unknown[],
  camps: [] as unknown[],
  fail: false,
}));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async (path: string) => {
      if (state.fail) return { error: new Error('x') };
      if (path === '/promos') return { data: state.promos };
      if (path === '/campaigns') return { data: state.camps };
      return { data: { items: state.rests, nextCursor: null } };
    },
  }),
}));

let stop: () => void;
beforeEach(() => {
  state.promos = [];
  state.rests = [];
  state.camps = [];
  state.fail = false;
  window.history.replaceState(null, '', '/offers');
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('OffersPage', () => {
  it('shows live promos, discounted restaurants and campaigns, but not expired promos', async () => {
    state.promos = [
      { code: 'LIVE10', title: 'تخفیف زنده', badge: '۱۰٪' },
      { code: 'OLD10', title: 'تخفیف تمام‌شده', badge: '۱۰٪', expiresAt: '2020-01-01T00:00:00Z' },
    ];
    state.rests = [{ id: 'r1', name: 'کبابی نمونه', open: true }];
    state.camps = [{ id: 'c1', title: 'کمپین نمونه', text: 'متن' }];
    render(<OffersPage />);
    expect(await screen.findByText('تخفیف زنده')).toBeTruthy();
    expect(screen.queryByText('تخفیف تمام‌شده')).toBeNull();
    expect(screen.getByText('کبابی نمونه')).toBeTruthy();
    expect(screen.getByText('کمپین نمونه')).toBeTruthy();
  });

  it('shows one empty state when there is nothing', async () => {
    render(<OffersPage />);
    expect(await screen.findByText('فعلاً تخفیفی نیست')).toBeTruthy();
  });

  it('shows an error with retry when loading fails', async () => {
    state.fail = true;
    render(<OffersPage />);
    expect(await screen.findByRole('button', { name: /تلاش دوباره/ })).toBeTruthy();
  });
});
