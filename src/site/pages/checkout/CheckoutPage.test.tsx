import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import CheckoutPage from './CheckoutPage';

// KAN-153 (S6.3): checkout on the site — server quote only, cash only when the server allows it,
// one order per click (Idempotency-Key), cash → the order's page, online → the gateway.
type Body = { addressId?: string; payMethod?: string; promoCode?: string };
const api = vi.hoisted(() => ({
  quotes: [] as { addressId?: string; promoCode?: string }[],
  orders: [] as { key: string; body: unknown }[],
  payMethods: ['online', 'cash'] as string[],
  promoErr: false,
  orderStatus: 201,
  release: null as null | (() => void),
}));
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async () => ({
        data: [
          { id: 'a1', title: 'خانه', fullText: 'خیابان یک', location: { lat: 1, lng: 1 } },
          { id: 'a2', title: 'محل کار', fullText: 'خیابان دو', location: { lat: 2, lng: 2 } },
        ],
      }),
      POST: async (path: string, init: { body: Body; params?: { header?: Record<string, string> } }) => {
        if (path === '/checkout/quote') {
          api.quotes.push({ addressId: init.body.addressId, promoCode: init.body.promoCode });
          return {
            data: {
              lines: [{ foodId: 'f1', unitPrice: 100000, available: true }],
              itemsTotal: 100000,
              deliveryFee: 15000,
              total: 115000,
              etaMin: 30,
              etaMax: 45,
              payMethods: api.payMethods,
              promo: init.body.promoCode
                ? api.promoErr
                  ? { status: 'err', message: 'کد تخفیف معتبر نیست' }
                  : { status: 'ok', message: 'تخفیف اعمال شد' }
                : { status: 'none' },
            },
          };
        }
        api.orders.push({ key: init.params?.header?.['Idempotency-Key'] ?? '', body: init.body });
        await new Promise<void>((r) => (api.release = r));
        const online = init.body.payMethod === 'online';
        return {
          data: {
            order: { id: 'o1', number: '10301', status: online ? 'PENDING_PAYMENT' : 'PLACED' },
            payment: online ? { redirectUrl: 'https://gateway.zibal.ir/start/abc' } : null,
          },
          response: { status: api.orderStatus },
        };
      },
    }),
  };
});

let stop: () => void;
beforeEach(() => {
  Object.assign(api, {
    quotes: [],
    orders: [],
    payMethods: ['online', 'cash'],
    promoErr: false,
    release: null,
  });
  useCart.getState().clear();
  useCart
    .getState()
    .add({ id: 'r1', name: 'کبابی' }, { foodId: 'f1', title: 'کوبیده', unitPrice: 100000, options: [] });
  useSiteAddresses.getState().clear();
  usePendingPayment.getState().clear();
  window.history.replaceState(null, '', '/checkout');
  // A signed-in customer.
  setAccessCheck(() => true);
  stop = initRouter();
});
afterEach(() => {
  stop();
  cleanup();
});

const submit = () => screen.getByRole('button', { name: /ثبت سفارش/ });

describe('CheckoutPage', () => {
  it('shows the server total, the restaurant ETA and both payment methods', async () => {
    render(<CheckoutPage />);
    expect(await screen.findByText('ارسال حدود ۳۰ تا ۴۵ دقیقه‌ی دیگر')).toBeTruthy();
    expect(submit().textContent).toContain('۱۱۵٬۰۰۰ تومان');
    expect(screen.getByRole('radio', { name: /نقدی هنگام تحویل/ })).toBeTruthy();
    expect(api.quotes.at(-1)?.addressId).toBe('a1');
  });

  it('offers no cash when the restaurant does not allow it', async () => {
    api.payMethods = ['online'];
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    expect(screen.queryByRole('radio', { name: /نقدی/ })).toBeNull();
  });

  it('asks the server again when the address changes', async () => {
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    fireEvent.click(screen.getByRole('button', { name: 'تغییر' }));
    const sheet = await screen.findByRole('dialog', { name: 'انتخاب آدرس' });
    fireEvent.click(within(sheet).getByRole('radio', { name: /محل کار/ }));
    await waitFor(() => expect(api.quotes.at(-1)?.addressId).toBe('a2'));
  });

  it('shows the server message for an invalid promo code', async () => {
    api.promoErr = true;
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    fireEvent.change(screen.getByRole('textbox', { name: /کد تخفیف/ }), { target: { value: 'BAD' } });
    fireEvent.click(screen.getByRole('button', { name: 'اعمال' }));
    expect(await screen.findByText('کد تخفیف معتبر نیست')).toBeTruthy();
  });

  it('a double click places one cash order, then shows the order and empties the cart', async () => {
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    fireEvent.click(screen.getByRole('radio', { name: /نقدی هنگام تحویل/ }));
    fireEvent.click(submit());
    fireEvent.click(submit());
    await waitFor(() => expect(api.release).toBeTruthy());
    expect(api.orders).toHaveLength(1);
    expect(api.orders[0].key).toMatch(/.{8,}/);
    expect(api.orders[0].body).toMatchObject({ payMethod: 'cash', addressId: 'a1' });
    await act(async () => api.release!());
    await waitFor(() => expect(useRouter.getState().url).toBe('/orders/o1/paid'));
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it('an online order goes to the gateway page with the server URL kept in memory', async () => {
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    fireEvent.click(submit());
    await waitFor(() => expect(api.release).toBeTruthy());
    await act(async () => api.release!());
    await waitFor(() => expect(useRouter.getState().url).toBe('/pay/gateway?order=o1'));
    expect(usePendingPayment.getState().pending).toEqual({
      orderId: 'o1',
      redirectUrl: 'https://gateway.zibal.ir/start/abc',
    });
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('comes back from a failed payment with cash already chosen', async () => {
    stop();
    window.history.replaceState(null, '', '/checkout?pay=cash');
    stop = initRouter();
    render(<CheckoutPage />);
    await screen.findByText(/ارسال حدود/);
    expect(screen.getByRole('radio', { name: /نقدی هنگام تحویل/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('uses the design wording: recipient chips, payment texts and the note box', async () => {
    useCart.getState().setNote('بدون پیاز');
    render(<CheckoutPage />);
    expect(await screen.findByText('ارسال حدود ۳۰ تا ۴۵ دقیقه‌ی دیگر')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'گیرنده‌ی سفارش' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'برای شخص دیگر' }));
    expect(screen.getByRole('button', { name: 'برای شخص دیگر' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('نام و نام خانوادگی گیرنده')).toBeTruthy();
    expect(screen.getByLabelText('شماره‌ی تماس')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /پرداخت آنلاین/ })).toBeTruthy();
    expect(screen.getByText('پرداخت امن از طریق درگاه بانکی')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /پرداخت نقدی هنگام تحویل/ })).toBeTruthy();
    expect(screen.getByText('مبلغ را هنگام تحویل به پیک بپردازید')).toBeTruthy();
    expect(screen.getByText('یادداشت شما برای رستوران')).toBeTruthy();
    expect(screen.getByText('بدون پیاز')).toBeTruthy();
  });
});
