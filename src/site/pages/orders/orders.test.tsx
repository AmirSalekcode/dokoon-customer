import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSiteSession } from '../../auth/session';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import OrdersPage from './OrdersPage';
import RateOrderPage from './RateOrderPage';
import { BRAND } from '@/brand';

// KAN-156 (S7.2): orders in two tabs (tab in the URL, pages by cursor) and a one-time order rating.
const api = vi.hoisted(() => ({
  pages: {} as Record<string, { items: Record<string, unknown>[]; nextCursor: string | null }>,
  queries: [] as Record<string, unknown>[],
  posts: [] as { path: string; body: unknown }[],
  postResult: {} as { error?: unknown },
}));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async (_path: string, init: { params: { query: { tab: string; cursor?: string } } }) => {
        const q = init.params.query;
        api.queries.push(q);
        return { data: api.pages[`${q.tab}:${q.cursor ?? ''}`] ?? { items: [], nextCursor: null } };
      },
      POST: async (path: string, init: { body: unknown }) => {
        api.posts.push({ path, body: init.body });
        return api.postResult;
      },
    }),
  };
});

const order = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  number: id.slice(1),
  status: 'PLACED',
  restaurant: { id: 'r1', name: `رستوران ${id}` },
  lines: [{ title: 'کوبیده', qty: 2 }],
  totals: { total: 120000 },
  payMethod: 'cash',
  placedAt: '2026-12-01T10:00:00Z',
  ...extra,
});

let stop: () => void;
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  setAccessCheck(() => true);
  stop = initRouter();
};
beforeEach(() => {
  useSiteSession.setState({ customer: 'in', user: { id: 'u1', phone: '09131234567', activeOrders: 2 } });
  api.pages = {};
  api.queries = [];
  api.posts = [];
  api.postResult = {};
});
afterEach(() => {
  stop();
  cleanup();
});

describe('orders page', () => {
  it('shows the active tab first and opens an order’s tracking', async () => {
    api.pages['active:'] = { items: [order('o10301')], nextCursor: null };
    open('/orders');
    render(<OrdersPage />);
    expect(await screen.findByText('رستوران o10301')).toBeTruthy();
    // KAN-187/188 (design): FilterChips, the active one with the session's count of active orders.
    expect(screen.getByRole('button', { name: 'فعال (۲)' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'پیگیری' }));
    expect(useRouter.getState().url).toBe('/orders/o10301');
  });

  it('names the delivery method on every card (KAN-264)', async () => {
    api.pages['active:'] = {
      items: [
        order('o1', { fulfillmentType: 'DELIVERY', deliveryProvider: 'LOGHMECHI' }),
        order('o2', { fulfillmentType: 'DELIVERY', deliveryProvider: 'RESTAURANT' }),
        order('o3', { fulfillmentType: 'PICKUP', deliveryProvider: null }),
      ],
      nextCursor: null,
    };
    open('/orders');
    render(<OrdersPage />);
    expect(await screen.findByText(new RegExp(`ارسال با پیک ${BRAND.name} · پرداخت نقدی`))).toBeTruthy();
    expect(screen.getByText(/ارسال با پیک رستوران · پرداخت نقدی/)).toBeTruthy();
    expect(screen.getByText(/مراجعهٔ حضوری · پرداخت نقدی/)).toBeTruthy();
  });

  it('keeps the tab in the URL (replace, so back leaves the page) and shows the empty state', async () => {
    open('/orders');
    render(<OrdersPage />);
    expect(await screen.findByText('سفارش فعالی ندارید')).toBeTruthy();
    const before = window.history.length;
    fireEvent.click(screen.getByRole('button', { name: 'گذشته' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders?tab=past'));
    expect(window.history.length).toBe(before);
    expect(await screen.findByText('هنوز سفارشی تحویل نگرفته‌اید')).toBeTruthy();
    expect(api.queries.at(-1)).toEqual({ tab: 'past' });
  });

  it('past tab: only an order the server lets rate has the rate button', async () => {
    api.pages['past:'] = {
      items: [
        order('o1', { status: 'DELIVERED', step: 4, canRate: true }),
        order('o2', { status: 'DELIVERED', step: 4, canRate: false }),
      ],
      nextCursor: null,
    };
    open('/orders?tab=past');
    render(<OrdersPage />);
    const cards = await screen.findAllByRole('listitem');
    expect(within(cards[0]).getByRole('button', { name: 'امتیاز به سفارش' })).toBeTruthy();
    expect(within(cards[1]).queryByRole('button', { name: 'امتیاز به سفارش' })).toBeNull();
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'امتیاز به سفارش' }));
    expect(useRouter.getState().url).toBe('/orders/o1/rate');
  });

  it('loads the next page by cursor', async () => {
    api.pages['active:'] = { items: [order('o1')], nextCursor: 'c2' };
    api.pages['active:c2'] = { items: [order('o2')], nextCursor: null };
    open('/orders');
    render(<OrdersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'سفارش‌های بیشتر' }));
    expect(await screen.findByText('رستوران o2')).toBeTruthy();
    expect(screen.getByText('رستوران o1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'سفارش‌های بیشتر' })).toBeNull();
  });
});

describe('rate order page', () => {
  it('needs the restaurant stars, sends once and returns to the order', async () => {
    open('/orders/o1/rate');
    render(<RateOrderPage />);
    const send = screen.getByRole('button', { name: 'ثبت امتیاز' });
    expect(send).toHaveProperty('disabled', true);
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'امتیاز به رستوران' })).getByRole('radio', {
        name: '۴ ستاره',
      }),
    );
    fireEvent.change(screen.getByLabelText('نظر شما (اختیاری)'), { target: { value: ' خوب بود ' } });
    fireEvent.click(send);
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1'));
    expect(api.posts).toEqual([
      { path: '/orders/{id}/rating', body: { restaurantStars: 4, text: 'خوب بود' } },
    ]);
  });

  it('an order already rated: the server message is shown', async () => {
    api.postResult = { error: { message: 'این سفارش قبلاً امتیاز گرفته یا هنوز تحویل نشده است' } };
    open('/orders/o1/rate');
    render(<RateOrderPage />);
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'امتیاز به رستوران' })).getByRole('radio', {
        name: '۵ ستاره',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'ثبت امتیاز' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/قبلاً امتیاز گرفته/);
    expect(useRouter.getState().url).toBe('/orders/o1/rate');
  });
});
