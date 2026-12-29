import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import PaidPage from './PaidPage';
import PayReturnPage from './PayReturnPage';
import { BRAND } from '@/brand';

// KAN-154: /pay/return and /orders/:id/paid show only what the server says about the order.
const api = vi.hoisted(() => ({ order: {} as Record<string, unknown> }));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({ GET: async () => ({ data: { id: 'o1', number: '10301', ...api.order } }) }),
  };
});

let stop: () => void;
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  setAccessCheck(() => true);
  stop = initRouter();
};
beforeEach(() => {
  useCart.getState().clear();
  useCart
    .getState()
    .add({ id: 'r1', name: 'کبابی' }, { foodId: 'f1', title: 'کوبیده', unitPrice: 1000, options: [] });
});
afterEach(() => {
  stop();
  cleanup();
});

describe('payment return', () => {
  it('a forged status=ok in the URL is not trusted: the failed server status opens payfail', async () => {
    api.order = { payMethod: 'online', status: 'PENDING_PAYMENT', paymentStatus: 'failed' };
    open('/pay/return?order=o1&status=ok&result=ok');
    render(<PayReturnPage />);
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1/payfail'));
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('a paid order empties the cart and opens the paid page', async () => {
    api.order = { payMethod: 'online', status: 'PLACED', paymentStatus: 'paid' };
    open('/pay/return?order=o1');
    render(<PayReturnPage />);
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1/paid'));
    expect(useCart.getState().lines).toHaveLength(0);
  });
});

describe('paid page', () => {
  it('opened directly for an unpaid online order, it does not say paid', async () => {
    api.order = { payMethod: 'online', status: 'PENDING_PAYMENT', paymentStatus: 'pending' };
    open('/orders/o1/paid?status=ok');
    render(<PaidPage />);
    expect(await screen.findByRole('heading', { name: /هنوز تأیید نشده/ })).toBeTruthy();
    expect(screen.queryByText('پرداخت موفق')).toBeNull();
  });

  it('a paid order shows its number and the tracking link', async () => {
    api.order = { payMethod: 'online', status: 'PLACED', paymentStatus: 'paid', totals: { total: 115000 } };
    open('/orders/o1/paid');
    render(<PaidPage />);
    expect(await screen.findByText('پرداخت موفق')).toBeTruthy();
    expect(screen.getByText('شماره‌ی سفارش: ۱۰۳۰۱')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'پیگیری سفارش' })).toBeTruthy();
  });

  it('a cash order shows the amount to pay on delivery', async () => {
    api.order = { payMethod: 'cash', status: 'PLACED', paymentStatus: 'cash_due', totals: { total: 115000 } };
    open('/orders/o1/paid');
    render(<PaidPage />);
    expect(await screen.findByText('مبلغ قابل پرداخت هنگام تحویل: ۱۱۵٬۰۰۰ تومان')).toBeTruthy();
  });

  // KAN-264: the result names the delivery method; a pickup order is paid at the restaurant.
  it.each([
    ['DELIVERY', 'LOGHMECHI', `روش تحویل: ارسال با پیک ${BRAND.name}`],
    ['DELIVERY', 'RESTAURANT', 'روش تحویل: ارسال با پیک رستوران'],
    ['PICKUP', null, 'روش تحویل: مراجعهٔ حضوری'],
  ])('shows the method %s / %s', async (fulfillmentType, deliveryProvider, text) => {
    api.order = {
      payMethod: 'online',
      status: 'PLACED',
      paymentStatus: 'paid',
      fulfillmentType,
      deliveryProvider,
    };
    open('/orders/o1/paid');
    render(<PaidPage />);
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('a pickup cash order is paid at the restaurant', async () => {
    api.order = {
      payMethod: 'cash',
      status: 'PLACED',
      paymentStatus: 'cash_due',
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      totals: { total: 115000 },
    };
    open('/orders/o1/paid');
    render(<PaidPage />);
    expect(await screen.findByText('مبلغ قابل پرداخت در رستوران: ۱۱۵٬۰۰۰ تومان')).toBeTruthy();
    expect(screen.queryByText(/هنگام تحویل/)).toBeNull();
  });
});
