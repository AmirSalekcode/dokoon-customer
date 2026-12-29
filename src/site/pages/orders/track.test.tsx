import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { POLL_MS } from '@/features/orderStatus';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import CancelPage from './CancelPage';
import ReportRedirect from '../support/ReportRedirect';
import TrackPage from './TrackPage';
import { BRAND } from '@/brand';

// KAN-155 (S7.1): tracking follows the server without a reload; cancel and report only send to the server.
const api = vi.hoisted(() => ({
  orders: [] as Record<string, unknown>[],
  gets: 0,
  posts: [] as { path: string; body: unknown }[],
  postResult: {} as { error?: unknown },
}));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async (path: string) => {
        if (path === '/orders/{id}/reorder')
          return {
            data: {
              lines: [
                { foodId: 'f1', title: 'کوبیده', qty: 2, unitPrice: 100000, available: true },
                { foodId: 'f2', title: 'دوغ', qty: 1, unitPrice: 20000, available: false },
              ],
            },
          };
        if (path !== '/orders/{id}') return { data: { id: 'r1', phone: '03133330000' } };
        const order = api.orders[Math.min(api.gets, api.orders.length - 1)];
        api.gets++;
        return { data: { id: 'o1', number: '10301', restaurant: { id: 'r1', name: 'کبابی' }, ...order } };
      },
      POST: async (path: string, init: { body: unknown }) => {
        api.posts.push({ path, body: init.body });
        return path === '/uploads' ? { data: { id: 'up1' } } : api.postResult;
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
beforeEach(() => {
  api.orders = [];
  api.gets = 0;
  api.posts = [];
  api.postResult = {};
});
afterEach(() => {
  stop();
  cleanup();
  vi.useRealTimers();
});

const placed = { status: 'PLACED', step: 0, canCancel: true, payMethod: 'cash', paymentStatus: 'cash_due' };

describe('track page — «پیکی پیدا نشد» (KAN-275, D-246)', () => {
  const notFound = {
    status: 'PREPARING',
    payMethod: 'online',
    paymentStatus: 'paid',
    dispatch: {
      state: 'NOT_FOUND',
      startedAt: '2026-12-22T10:00:00Z',
      options: ['WAIT', 'PICKUP', 'CANCEL'],
      deliveryFeeRefund: 35000,
    },
  };
  it('shows the searching note, then the card; the choice goes to the server with an Idempotency-Key', async () => {
    api.orders = [
      { status: 'PREPARING', dispatch: { state: 'SEARCHING', startedAt: '2026-12-22T10:00:00Z' } },
    ];
    open('/orders/o1');
    render(<TrackPage />);
    expect(await screen.findByText(/پیک‌های نزدیک رستوران/)).toBeTruthy();
    expect(screen.queryByText('پیکی پیدا نشد')).toBeNull();
    cleanup();
    api.orders = [notFound];
    api.gets = 0;
    render(<TrackPage />);
    expect(await screen.findByRole('heading', { name: 'پیکی پیدا نشد' })).toBeTruthy();
    expect(screen.getByText(/۳۵٬۰۰۰ تومان.*به همان کارت برمی‌گردد/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'منتظر می‌مانم' }));
    await waitFor(() =>
      expect(api.posts.some((p) => p.path === '/orders/{id}/no-courier-choice')).toBe(true),
    );
    expect(api.posts.find((p) => p.path === '/orders/{id}/no-courier-choice')?.body).toEqual({
      choice: 'WAIT',
    });
  });
  it('409 COURIER_FOUND closes the card', async () => {
    api.orders = [notFound];
    api.postResult = { error: { code: 'COURIER_FOUND', message: 'پیک پیدا شد' } };
    open('/orders/o1');
    render(<TrackPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'منتظر می‌مانم' }));
    expect(await screen.findByText('پیک پیدا شد؛ سفارش شما به‌زودی در راه است.')).toBeTruthy();
  });
});

describe('track page', () => {
  it('follows the server status without a reload and stops when the order is final', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.orders = [
      placed,
      { status: 'PREPARING', step: 2, canCancel: false },
      { status: 'DELIVERED', step: 4, canRate: true },
    ];
    open('/orders/o1');
    render(<TrackPage />);
    expect((await screen.findByText('سفارش ثبت شد')).getAttribute('role')).toBe('status');
    expect(screen.getByRole('button', { name: 'لغو سفارش' })).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS);
    });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('در حال آماده‌سازی'));
    expect(screen.queryByRole('button', { name: 'لغو سفارش' })).toBeNull();
    expect(screen.getByRole('button', { name: 'درخواست لغو از پشتیبانی' })).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS);
    });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('تحویل شد'));
    expect(screen.getByRole('button', { name: 'امتیاز به سفارش' })).toBeTruthy();

    const gets = api.gets;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    });
    expect(api.gets).toBe(gets);
  });

  it('shows no step bar for a canceled order', async () => {
    api.orders = [{ status: 'CANCELED_BY_CUSTOMER', canCancel: false }];
    open('/orders/o1');
    render(<TrackPage />);
    expect(await screen.findByText('سفارش لغو شد')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'مراحل سفارش' })).toBeNull();
  });
});

// KAN-264: the step bar renders the server's per-method stages; contacts and place follow the method.
const stage = (key: string, label: string, state: 'done' | 'current' | 'todo') => ({ key, label, state });
const LOGHMECHI = [
  stage('PLACED', 'ثبت شد', 'done'),
  stage('ACCEPTED', 'تأیید رستوران', 'done'),
  stage('PREPARING', 'در حال آماده‌سازی', 'done'),
  stage('READY', 'آمادهٔ تحویل به پیک', 'done'),
  stage('ON_THE_WAY', 'در راه', 'current'),
  stage('DELIVERED', 'تحویل شد', 'todo'),
];
const PICKUP = [
  stage('PLACED', 'ثبت شد', 'done'),
  stage('ACCEPTED', 'تأیید رستوران', 'done'),
  stage('PREPARING', 'در حال آماده‌سازی', 'done'),
  stage('READY', 'آمادهٔ تحویل', 'current'),
  stage('DELIVERED', 'تحویل شد', 'todo'),
];
const labels = () =>
  within(screen.getByRole('list', { name: 'مراحل سفارش' }))
    .getAllByRole('listitem')
    .map((i) => i.textContent);

describe('track page, delivery method (KAN-264)', () => {
  it('Dokoon courier: six server stages, courier and restaurant calls, method row', async () => {
    api.orders = [
      {
        status: 'ON_THE_WAY',
        step: 3,
        fulfillmentType: 'DELIVERY',
        deliveryProvider: 'LOGHMECHI',
        stages: LOGHMECHI,
        courier: { name: 'رضا', phone: '09130000000' },
      },
    ];
    open('/orders/o1');
    render(<TrackPage />);
    await screen.findByRole('list', { name: 'مراحل سفارش' });
    expect(labels()).toHaveLength(6);
    expect(labels()[3]).toContain('آمادهٔ تحویل به پیک');
    expect(await screen.findByRole('link', { name: /تماس با رستوران/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /تماس با پیک: رضا/ })).toBeTruthy();
    expect(screen.getByText(`ارسال با پیک ${BRAND.name}`)).toBeTruthy();
  });

  it('own courier: no courier info even if it was sent, only the restaurant call', async () => {
    api.orders = [
      {
        status: 'ON_THE_WAY',
        step: 3,
        fulfillmentType: 'DELIVERY',
        deliveryProvider: 'RESTAURANT',
        stages: LOGHMECHI.filter((s) => s.key !== 'READY'),
        courier: { name: 'رضا', phone: '09130000000' },
      },
    ];
    open('/orders/o1');
    render(<TrackPage />);
    expect(await screen.findByRole('link', { name: /تماس با رستوران/ })).toBeTruthy();
    expect(labels()).toHaveLength(5);
    expect(screen.queryByRole('link', { name: /تماس با پیک/ })).toBeNull();
    expect(screen.getByText('ارسال با پیک رستوران')).toBeTruthy();
  });

  it('pickup: restaurant address with Neshan/Balad, «آمادهٔ تحویل است», no address or fee rows', async () => {
    api.orders = [
      {
        status: 'READY',
        step: 2,
        fulfillmentType: 'PICKUP',
        deliveryProvider: null,
        stages: PICKUP,
        pickup: { address: 'شهرضا، خیابان امام', restaurantPhone: '03177770000' },
        totals: { items: 100000, fee: 0, total: 100000 },
        payMethod: 'cash',
        paymentStatus: 'cash_due',
        etaMin: 20,
        etaMax: 30,
      },
    ];
    open('/orders/o1');
    render(<TrackPage />);
    expect(await screen.findByRole('heading', { level: 2, name: 'سفارش شما آمادهٔ تحویل است' })).toBeTruthy();
    const place = screen.getByRole('region', { name: 'محل تحویل' });
    expect(place.textContent).toContain('شهرضا، خیابان امام');
    expect(within(place).getByRole('button', { name: 'مسیریابی با نشان' })).toBeTruthy();
    expect(within(place).getByRole('button', { name: 'مسیریابی با بلد' })).toBeTruthy();
    const call = await screen.findByRole('link', { name: /تماس با رستوران/ });
    expect(call.getAttribute('href')).toBe('tel:03177770000');
    expect(screen.queryByText('آدرس تحویل')).toBeNull();
    expect(screen.queryByText('هزینه‌ی ارسال')).toBeNull();
    expect(screen.getByText('مراجعهٔ حضوری')).toBeTruthy();
    expect(screen.getByText('نقدی در رستوران')).toBeTruthy();
    expect(screen.getByText('زمان تقریبی آماده شدن')).toBeTruthy();
  });
});

// KAN-188 (audit §6 #2–4): the design's hero card, section headings and «سفارش مجدد».
describe('track page, design parity', () => {
  it('shows the hero card with the ETA box and the design headings', async () => {
    api.orders = [{ ...placed, etaMin: 30, etaMax: 45, lines: [{ title: 'کوبیده', qty: 2, total: 200000 }] }];
    open('/orders/o1');
    render(<TrackPage />);
    expect(await screen.findByRole('heading', { level: 2, name: 'سفارش ثبت شد' })).toBeTruthy();
    expect(screen.getByText('زمان تقریبی تحویل')).toBeTruthy();
    expect(screen.getByText('۳۰ تا ۴۵ دقیقه')).toBeTruthy();
    for (const h of ['اطلاعات سفارش', 'غذاهای سفارش', 'هزینه‌ها'])
      expect(screen.getByRole('heading', { name: h })).toBeTruthy();
    expect(screen.getByText('۲× کوبیده')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'پشتیبانی سفارش' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'مشکل این سفارش' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'سفارش مجدد' })).toBeNull();
  });

  it('a delivered order is ordered again: available lines go to the cart, then the cart opens', async () => {
    useCart.getState().clear();
    api.orders = [{ status: 'DELIVERED', step: 4 }];
    open('/orders/o1');
    render(<TrackPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'سفارش مجدد' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/cart'));
    expect(useCart.getState().lines.map((l) => [l.foodId, l.qty])).toEqual([['f1', 2]]);
    expect(useCart.getState().restaurant?.id).toBe('r1');
  });

  it('asks before replacing a cart from another restaurant', async () => {
    useCart.getState().clear();
    useCart
      .getState()
      .add({ id: 'r9', name: 'پیتزا' }, { foodId: 'p1', title: 'پیتزا', unitPrice: 1000, options: [] });
    api.orders = [{ status: 'DELIVERED', step: 4 }];
    open('/orders/o1');
    render(<TrackPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'سفارش مجدد' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(useCart.getState().restaurant?.id).toBe('r9');
    fireEvent.click(within(dialog).getByRole('button', { name: 'خالی کردن سبد و ادامه' }));
    await waitFor(() => expect(useCart.getState().restaurant?.id).toBe('r1'));
  });
});

describe('cancel page', () => {
  it('shows the server message when the order can no longer be canceled (409)', async () => {
    api.orders = [placed];
    api.postResult = {
      error: { code: 'NOT_CANCELABLE', message: 'رستوران سفارش را پذیرفته و دیگر قابل لغو نیست' },
    };
    open('/orders/o1/cancel');
    render(<CancelPage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'اشتباه سفارش دادم' }));
    fireEvent.click(screen.getByRole('button', { name: 'تأیید لغو سفارش' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'رستوران سفارش را پذیرفته و دیگر قابل لغو نیست',
    );
    expect(api.posts).toEqual([{ path: '/orders/{id}/cancel', body: { reasonId: 'mistake' } }]);
    expect(useRouter.getState().url).toBe('/orders/o1/cancel');
  });

  it('a successful cancel returns to the order', async () => {
    api.orders = [placed];
    open('/orders/o1/cancel');
    render(<CancelPage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'اشتباه سفارش دادم' }));
    fireEvent.click(screen.getByRole('button', { name: 'تأیید لغو سفارش' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1'));
  });
});

describe('old report URL (KAN-268)', () => {
  it('redirects «گزارش مشکل» to a new ticket for the same order, replacing the history entry', async () => {
    open('/orders/o1/report');
    render(<ReportRedirect />);
    await waitFor(() => expect(useRouter.getState().url).toBe('/support/new?order=o1'));
    expect(useRouter.getState().match?.name).toBe('newticket');
  });
});
