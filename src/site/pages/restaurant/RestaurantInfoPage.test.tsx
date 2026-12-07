import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter } from '../../router/router';
import RestaurantInfoPage from './RestaurantInfoPage';

// KAN-185 (audit #8): the design puts a restaurant row (picture, name, subtitle) above the details. Its
// «حداقل سفارش» row is not built: there is no minimum order (D-89/D-151), even if the server sends one.
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async () => ({
      data: {
        id: 'r1',
        name: 'کبابی نمونه',
        sub: 'کباب · ایرانی',
        coverUrl: 'art:dk-kebab',
        open: true,
        etaMin: 20,
        etaMax: 30,
        fee: 0,
        minOrder: 150000,
      },
    }),
  }),
}));

let stop: () => void;
beforeEach(() => {
  window.history.replaceState(null, '', '/r/r1/info');
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('RestaurantInfoPage', () => {
  it('shows the restaurant row and no minimum order', async () => {
    render(<RestaurantInfoPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'کبابی نمونه' })).toBeTruthy();
    expect(screen.getByText('کباب · ایرانی')).toBeTruthy();
    const terms = screen.getByRole('region', { name: 'شرایط ارسال' });
    expect(within(terms).getByText('زمان ارسال')).toBeTruthy();
    expect(screen.queryByText(/حداقل سفارش/)).toBeNull();
  });
});
