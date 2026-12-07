import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import GatewayPage from './GatewayPage';
import PayFailPage from './PayFailPage';

// KAN-154: leave for the gateway only on an allowed host; payfail → retry / cash / cart.
const api = vi.hoisted(() => ({
  leave: vi.fn(),
  retryUrl: 'https://gateway.zibal.ir/start/again',
  allowCash: true,
  retries: 0,
}));
vi.mock('../../config/site', () => ({ siteConfig: { paymentHosts: ['gateway.zibal.ir'] } }));
vi.mock('../../payment/gateway', async (orig) => {
  const real = await orig<typeof import('../../payment/gateway')>();
  return {
    ...real,
    createRedirectPayment: (hosts: string[]) => real.createRedirectPayment(hosts, api.leave),
  };
});
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async (path: string) =>
        path === '/orders/{id}'
          ? {
              data: {
                id: 'o1',
                payMethod: 'online',
                status: 'PENDING_PAYMENT',
                paymentStatus: 'failed',
                restaurant: { id: 'r1' },
              },
            }
          : { data: { id: 'r1', allowCash: api.allowCash } },
      POST: async () => {
        api.retries++;
        return { data: { redirectUrl: api.retryUrl } };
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
  Object.assign(api, { retryUrl: 'https://gateway.zibal.ir/start/again', allowCash: true, retries: 0 });
  api.leave.mockReset();
  usePendingPayment.getState().clear();
  useCart.getState().clear();
  useCart
    .getState()
    .add({ id: 'r1', name: 'کبابی' }, { foodId: 'f1', title: 'کوبیده', unitPrice: 1000, options: [] });
});
afterEach(() => {
  stop();
  cleanup();
});

describe('gateway page', () => {
  it('leaves for the gateway URL checkout received', async () => {
    usePendingPayment.getState().set({ orderId: 'o1', redirectUrl: 'https://gateway.zibal.ir/start/abc' });
    open('/pay/gateway?order=o1');
    render(<GatewayPage />);
    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://gateway.zibal.ir/start/abc'));
    expect(api.retries).toBe(0);
  });

  it('refuses a gateway outside the allowlist and does not redirect', async () => {
    usePendingPayment.getState().set({ orderId: 'o1', redirectUrl: 'https://evil.ir/pay' });
    open('/pay/gateway?order=o1');
    render(<GatewayPage />);
    expect(await screen.findByRole('heading', { name: /درگاه پرداخت معتبر نیست/ })).toBeTruthy();
    expect(api.leave).not.toHaveBeenCalled();
  });

  it('after a reload asks the server for a fresh payment attempt', async () => {
    open('/pay/gateway?order=o1');
    render(<GatewayPage />);
    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://gateway.zibal.ir/start/again'));
    expect(api.retries).toBe(1);
  });
});

describe('payfail page', () => {
  it('«تلاش دوباره» starts a new payment attempt on the gateway page', async () => {
    open('/orders/o1/payfail');
    render(<PayFailPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/pay/gateway?order=o1'));
    expect(usePendingPayment.getState().pending?.redirectUrl).toBe('https://gateway.zibal.ir/start/again');
  });

  it('offers cash only when the restaurant allows it, and keeps the cart', async () => {
    open('/orders/o1/payfail');
    render(<PayFailPage />);
    // KAN-186: the design's wording.
    expect(await screen.findByText(/پرداخت انجام نشد. اگر مبلغی از حساب شما کسر شده/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'انتخاب پرداخت نقدی' }));
    expect(useRouter.getState().url).toBe('/checkout?pay=cash');
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('has no cash button when the restaurant does not allow cash', async () => {
    api.allowCash = false;
    open('/orders/o1/payfail');
    render(<PayFailPage />);
    await screen.findByRole('button', { name: 'تلاش دوباره' });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button', { name: 'انتخاب پرداخت نقدی' })).toBeNull();
    expect(screen.getByRole('button', { name: 'بازگشت به سبد خرید' })).toBeTruthy();
  });
});
