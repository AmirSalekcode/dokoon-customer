import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POLL_MS } from '@/features/orderStatus';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import CancelPage from './CancelPage';
import ReportPage from './ReportPage';
import TrackPage from './TrackPage';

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

describe('report page', () => {
  it('rejects a disallowed file before uploading and sends the report with a photo', async () => {
    open('/orders/o1/report');
    render(<ReportPage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'تأخیر در تحویل' }));
    fireEvent.change(screen.getByLabelText('توضیح مشکل'), { target: { value: 'خیلی دیر رسید' } });
    const input = screen.getByLabelText(/افزودن عکس/);
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.svg', { type: 'image/svg+xml' })] } });
    expect((await screen.findByRole('alert')).textContent).toBe('فقط عکس jpeg، png یا webp قابل ارسال است.');
    expect(api.posts).toEqual([]);

    fireEvent.change(input, { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } });
    await screen.findByRole('button', { name: 'حذف عکس ۱' });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت گزارش' }));
    await screen.findByRole('heading', { name: 'گزارش شما ثبت شد' });
    expect(api.posts.at(-1)).toEqual({
      path: '/orders/{id}/report',
      body: { typeId: 'late', text: 'خیلی دیر رسید', photoUploadIds: ['up1'] },
    });
  });
});
