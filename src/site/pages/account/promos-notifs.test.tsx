import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { useSiteSession } from '../../auth/session';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import NotificationsPage from './NotificationsPage';
import PromosPage from './PromosPage';

// KAN-157 (S7.3): the user's promo codes (copy, use → checkout, expired disabled) and notifications.
const api = vi.hoisted(() => ({
  promos: [] as Record<string, unknown>[],
  notifs: [] as Record<string, unknown>[],
  posts: [] as { path: string; body: unknown }[],
}));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async (path: string) =>
        path === '/promos' ? { data: api.promos } : { data: { items: api.notifs, nextCursor: null } },
      POST: async (path: string, init: { body: unknown }) => {
        api.posts.push({ path, body: init.body });
        return {};
      },
    }),
  };
});

let stop: () => void;
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  setAccessCheck(() => true);
  stop = initRouter();
};
const writeText = vi.fn(async () => {});
beforeEach(() => {
  api.promos = [];
  api.notifs = [];
  api.posts = [];
  writeText.mockClear();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  useCart.getState().clear();
});
afterEach(() => {
  stop();
  cleanup();
});

describe('promos page', () => {
  it('shows the empty state', async () => {
    open('/promos');
    render(<PromosPage />);
    expect(await screen.findByText('کد تخفیفی ندارید')).toBeTruthy();
  });

  it('an expired code is shown disabled; a valid one is copied', async () => {
    api.promos = [
      { code: 'OLD5', title: 'کد قدیمی', badge: '۵٪', expiresAt: '2020-01-01T00:00:00Z' },
      { code: 'DOKOON10', title: '۱۰٪ تخفیف', badge: '۱۰٪', expiresAt: '2099-01-01T00:00:00Z' },
    ];
    open('/promos');
    render(<PromosPage />);
    expect(await screen.findByRole('button', { name: 'منقضی شده کد OLD5' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'استفاده کد DOKOON10' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('DOKOON10'));
    expect(useRouter.getState().url).toBe('/promos');
  });

  it('with items in the cart, «استفاده» applies the code and opens checkout', async () => {
    useCart
      .getState()
      .add({ id: 'r1', name: 'کبابی' }, { foodId: 'f1', title: 'کوبیده', unitPrice: 1000, options: [] });
    api.promos = [{ code: 'DOKOON10', title: '۱۰٪ تخفیف', badge: '۱۰٪' }];
    open('/promos');
    render(<PromosPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'استفاده کد DOKOON10' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/checkout'));
    expect(useCart.getState().promoCode).toBe('DOKOON10');
  });
});

describe('notifications page', () => {
  it('shows the empty state', async () => {
    open('/notifications');
    render(<NotificationsPage />);
    expect(await screen.findByText('اعلانی ندارید')).toBeTruthy();
    expect(screen.getByText('اعلان‌های سفارش و پیشنهادها اینجا نمایش داده می‌شود.')).toBeTruthy();
  });

  it('marks read and opens an allowed target; an unknown target only marks read', async () => {
    useSiteSession.setState({ user: { id: 'u1', phone: '09131234567', unreadNotifications: 2 } });
    api.notifs = [
      { id: 'n1', title: 'سفارش در راه است', read: false, target: { screen: 'track', id: 'o1' } },
      { id: 'n2', title: 'پیام عجیب', read: false, target: { screen: 'https://evil.example', id: 'x' } },
    ];
    open('/notifications');
    render(<NotificationsPage />);
    const list = await screen.findByRole('list', { name: 'اعلان‌ها' });
    fireEvent.click(within(list).getByText('پیام عجیب'));
    await waitFor(() => expect(api.posts).toEqual([{ path: '/notifications/read', body: { ids: ['n2'] } }]));
    expect(useRouter.getState().url).toBe('/notifications');
    expect(useSiteSession.getState().user?.unreadNotifications).toBe(1);

    // The list reloads after an ignored target.
    fireEvent.click(
      within(await screen.findByRole('list', { name: 'اعلان‌ها' })).getByText('سفارش در راه است'),
    );
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1'));
  });

  it('«خواندن همه» marks every notification read', async () => {
    api.notifs = [{ id: 'n1', title: 'الف', read: false }];
    open('/notifications');
    render(<NotificationsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'خواندن همه' }));
    await waitFor(() => expect(api.posts).toEqual([{ path: '/notifications/read', body: { all: true } }]));
  });
});
