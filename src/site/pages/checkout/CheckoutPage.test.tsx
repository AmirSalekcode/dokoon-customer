import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCart } from '@/cart/cart';
import { useFulfillmentChoice } from '@/features/fulfillmentChoice';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { resetSiteSession, useSiteSession } from '../../auth/session';
import { usePendingPayment } from '../../checkout/pendingPayment';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import CheckoutPage from './CheckoutPage';
import { BRAND } from '@/brand';

// KAN-153 (S6.3): checkout on the site — server quote only, cash only when the server allows it,
// one order per click (Idempotency-Key), cash → the order's page, online → the gateway.
type Body = {
  addressId?: string;
  payMethod?: string;
  promoCode?: string;
  fulfillmentType?: 'DELIVERY' | 'PICKUP';
  quoteId?: string;
  recipient?: Record<string, string>;
};
const api = vi.hoisted(() => ({
  quotes: [] as { addressId?: string; promoCode?: string; fulfillmentType?: string }[],
  // KAN-263: the restaurant's courier, out of range, and what POST /orders answers.
  provider: 'LOGHMECHI' as 'LOGHMECHI' | 'RESTAURANT' | null,
  fee: 15000,
  outOfRange: false,
  orderError: null as null | { status: number; code: string; message: string },
  autoRelease: false,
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
        data: {
          items: [
            { id: 'a1', title: 'خانه', fullText: 'خیابان یک', location: { lat: 1, lng: 1 } },
            { id: 'a2', title: 'محل کار', fullText: 'خیابان دو', location: { lat: 2, lng: 2 } },
          ],
          nextCursor: null,
        },
      }),
      POST: async (path: string, init: { body: Body; params?: { header?: Record<string, string> } }) => {
        if (path === '/checkout/quote') {
          api.quotes.push({
            addressId: init.body.addressId,
            promoCode: init.body.promoCode,
            fulfillmentType: init.body.fulfillmentType,
          });
          return { data: fakeQuote(init.body) };
        }
        api.orders.push({ key: init.params?.header?.['Idempotency-Key'] ?? '', body: init.body });
        if (!api.autoRelease) await new Promise<void>((r) => (api.release = r));
        const e = api.orderError;
        if (e) {
          api.orderError = null;
          return {
            error: {
              code: e.code,
              message: e.message,
              details: e.code === 'FULFILLMENT_CHANGED' ? { quote: fakeQuote(init.body) } : undefined,
            },
            response: { status: e.status },
          };
        }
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

function fakeQuote(body: Body) {
  const type = body.fulfillmentType ?? 'DELIVERY';
  const deliveryOk = api.provider !== null && !api.outOfRange;
  const options = [
    {
      fulfillmentType: 'DELIVERY',
      deliveryProvider: api.provider,
      available: deliveryOk,
      unavailableCode:
        api.provider === null ? 'DELIVERY_UNAVAILABLE' : api.outOfRange ? 'OUT_OF_DELIVERY_RANGE' : null,
      unavailableMessage:
        api.provider === null
          ? 'این رستوران فعلاً ارسال ندارد'
          : api.outOfRange
            ? 'خارج از محدودهٔ ارسال این رستوران'
            : null,
      deliveryFee: api.fee,
      total: 100000 + api.fee,
      etaMin: 30,
      etaMax: 45,
    },
    {
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      available: true,
      deliveryFee: 0,
      total: 100000,
      etaMin: 10,
      etaMax: 15,
    },
  ];
  const chosen = type === 'PICKUP' ? options[1] : options[0];
  return {
    lines: [{ foodId: 'f1', unitPrice: 100000, available: true }],
    itemsTotal: 100000,
    deliveryFee: chosen.deliveryFee,
    total: chosen.total,
    etaMin: chosen.etaMin,
    etaMax: chosen.etaMax,
    quoteId: `q-${type}-${api.provider}-${api.fee}`,
    fulfillmentType: type,
    deliveryProvider: type === 'PICKUP' ? null : api.provider,
    fulfillmentOptions: options,
    pickup:
      type === 'PICKUP' ? { address: 'شهرضا، خیابان امام، کبابی', location: { lat: 32, lng: 51.8 } } : null,
    payMethods: api.payMethods,
    promo: body.promoCode
      ? api.promoErr
        ? { status: 'err', message: 'کد تخفیف معتبر نیست' }
        : { status: 'ok', message: 'تخفیف اعمال شد' }
      : { status: 'none' },
  };
}

let stop: () => void;
beforeEach(() => {
  Object.assign(api, {
    quotes: [],
    orders: [],
    payMethods: ['online', 'cash'],
    promoErr: false,
    release: null,
    provider: 'LOGHMECHI',
    fee: 15000,
    outOfRange: false,
    orderError: null,
    autoRelease: false,
  });
  useFulfillmentChoice.setState({ restaurantId: '', type: 'DELIVERY' });
  resetSiteSession();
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
    expect(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ })).toBeTruthy();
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
    fireEvent.click(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ }));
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
    expect(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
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
    expect(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ })).toBeTruthy();
    expect(screen.getByText('مبلغ را هنگام تحویل به پیک بپردازید')).toBeTruthy();
    expect(screen.getByText('یادداشت شما برای رستوران')).toBeTruthy();
    expect(screen.getByText('بدون پیاز')).toBeTruthy();
  });
});

// KAN-263 (D-207, work order §1.4): the «روش تحویل» selector, same behaviour as the app.
describe('CheckoutPage — «روش تحویل»', () => {
  const methodGroup = () => screen.findByRole('radiogroup', { name: 'روش تحویل' });
  const side = () => screen.getByRole('complementary', { name: 'خلاصه‌ی سفارش' });
  const signedInAs = (name: string, phone: string) =>
    useSiteSession.setState({ customer: 'in', user: { id: 'u1', name, phone } as never });

  it('the selector comes before the address with delivery preselected and the restaurant’s courier', async () => {
    render(<CheckoutPage />);
    const group = await methodGroup();
    const delivery = await within(group).findByRole('radio', {
      name: new RegExp(`ارسال با پیک ${BRAND.name}`),
    });
    expect(delivery.getAttribute('aria-checked')).toBe('true');
    const addr = screen.getByRole('region', { name: 'آدرس تحویل' });
    expect(group.compareDocumentPosition(addr) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ })).toBeTruthy();
    await waitFor(() => expect(side().textContent).toContain('هزینه‌ی ارسال'));
  });

  it('own courier → «ارسال با پیک رستوران»', async () => {
    api.provider = 'RESTAURANT';
    render(<CheckoutPage />);
    expect(
      await within(await methodGroup()).findByRole('radio', { name: /ارسال با پیک رستوران/ }),
    ).toBeTruthy();
  });

  it('pickup: no customer address, restaurant address + routing, prep ETA, no fee row, cash at the restaurant', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<CheckoutPage />);
    fireEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    const rest = await screen.findByRole('region', { name: 'آدرس رستوران' });
    expect(rest.textContent).toContain('شهرضا، خیابان امام، کبابی');
    expect(screen.queryByRole('region', { name: 'آدرس تحویل' })).toBeNull();
    expect(await screen.findByText('آماده‌ی تحویل حدود ۱۰ تا ۱۵ دقیقه‌ی دیگر')).toBeTruthy();
    await waitFor(() => expect(side().textContent).toContain('مبلغ قابل پرداخت۱۰۰٬۰۰۰ تومان'));
    expect(side().textContent).not.toContain('هزینه‌ی ارسال');
    expect(screen.getByRole('radio', { name: /پرداخت نقدی در رستوران/ })).toBeTruthy();
    fireEvent.click(within(rest).getByRole('button', { name: 'مسیریابی با بلد' }));
    expect(open).toHaveBeenLastCalledWith(expect.stringContaining('balad.ir'), '_blank', 'noopener');
    open.mockRestore();
  });

  it('switching re-quotes at once and keeps cart, note and selected address', async () => {
    useCart.getState().setNote('بدون پیاز');
    render(<CheckoutPage />);
    const group = await methodGroup();
    await waitFor(() => expect(submit().textContent).toContain('۱۱۵٬۰۰۰ تومان'));
    const selected = useSiteAddresses.getState().selectedId;
    fireEvent.click(within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await waitFor(() => expect(side().textContent).toContain('مبلغ قابل پرداخت۱۰۰٬۰۰۰ تومان'));
    fireEvent.click(within(group).getByRole('radio', { name: new RegExp(`ارسال با پیک ${BRAND.name}`) }));
    await waitFor(() => expect(submit().textContent).toContain('۱۱۵٬۰۰۰ تومان'));
    expect(api.quotes.map((q) => q.fulfillmentType)).toEqual(expect.arrayContaining(['DELIVERY', 'PICKUP']));
    expect(useSiteAddresses.getState().selectedId).toBe(selected);
    expect(screen.getByRole('region', { name: 'آدرس تحویل' }).textContent).toContain('خانه');
    expect(useCart.getState().note).toBe('بدون پیاز');
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('pickup needs the recipient name and phone; the order sends them with the quoteId and no address', async () => {
    api.autoRelease = true;
    render(<CheckoutPage />);
    fireEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await screen.findByRole('region', { name: 'آدرس رستوران' });
    await waitFor(() => expect(side().textContent).toContain('مبلغ قابل پرداخت۱۰۰٬۰۰۰ تومان'));
    expect((submit() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('نام و نام خانوادگی گیرنده'), { target: { value: 'سارا' } });
    fireEvent.change(screen.getByLabelText('شماره‌ی تماس'), { target: { value: '09121234567' } });
    await waitFor(() => expect((submit() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit());
    await waitFor(() => expect(api.orders).toHaveLength(1));
    const body = api.orders[0].body as Body;
    expect(body).toMatchObject({
      fulfillmentType: 'PICKUP',
      quoteId: 'q-PICKUP-LOGHMECHI-15000',
      recipient: { mode: 'self', name: 'سارا', phone: '09121234567' },
    });
    expect(body).not.toHaveProperty('addressId');
  });

  it('«برای خودم» takes the account name and phone', async () => {
    api.autoRelease = true;
    signedInAs('امیر', '09131234567');
    render(<CheckoutPage />);
    fireEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await screen.findByRole('region', { name: 'آدرس رستوران' });
    expect(screen.queryByLabelText('نام و نام خانوادگی گیرنده')).toBeNull();
    await waitFor(() => expect((submit() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit());
    await waitFor(() => expect(api.orders).toHaveLength(1));
    expect(api.orders[0].body).toMatchObject({
      recipient: { mode: 'self', name: 'امیر', phone: '09131234567' },
    });
  });

  it('out of range: delivery disabled with the server reason, pickup stays', async () => {
    api.provider = 'RESTAURANT';
    api.outOfRange = true;
    render(<CheckoutPage />);
    const group = await methodGroup();
    const delivery = await within(group).findByRole('radio', { name: /ارسال با پیک رستوران/ });
    await waitFor(() => expect((delivery as HTMLButtonElement).disabled).toBe(true));
    expect(group.textContent).toContain('خارج از محدودهٔ ارسال این رستوران');
    expect((submit() as HTMLButtonElement).disabled).toBe(true);
    const pickup = within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ }) as HTMLButtonElement;
    expect(pickup.disabled).toBe(false);
    signedInAs('امیر', '09131234567');
    fireEvent.click(pickup);
    await waitFor(() => expect((submit() as HTMLButtonElement).disabled).toBe(false));
  });

  it('no courier chosen by the restaurant → pickup only', async () => {
    api.provider = null;
    render(<CheckoutPage />);
    const group = await methodGroup();
    await waitFor(() =>
      expect(
        within(group)
          .getByRole('radio', { name: /مراجعهٔ حضوری/ })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
    expect((within(group).getByRole('radio', { name: /ارسال با پیک/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(await screen.findByRole('region', { name: 'آدرس رستوران' })).toBeTruthy();
  });

  it('cash turned off by the server → cash disabled with the server message, online stays', async () => {
    api.autoRelease = true;
    api.orderError = {
      status: 422,
      code: 'CASH_NOT_ALLOWED',
      message: 'پرداخت نقدی برای این سفارش ممکن نیست',
    };
    render(<CheckoutPage />);
    fireEvent.click(await screen.findByRole('radio', { name: /پرداخت نقدی به پیک/ }));
    await waitFor(() => expect((submit() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit());
    await waitFor(() =>
      expect((screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
    expect(screen.getByRole('radiogroup', { name: 'روش پرداخت' }).textContent).toContain(
      'پرداخت نقدی برای این سفارش ممکن نیست',
    );
    expect(screen.getByRole('radio', { name: /پرداخت آنلاین/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('409 FULFILLMENT_CHANGED → new method and amount, then confirm again with the new quoteId', async () => {
    api.autoRelease = true;
    render(<CheckoutPage />);
    await waitFor(() => expect((submit() as HTMLButtonElement).disabled).toBe(false));
    api.provider = 'RESTAURANT';
    api.fee = 30000;
    api.orderError = { status: 409, code: 'FULFILLMENT_CHANGED', message: 'تغییر کرد' };
    fireEvent.click(submit());
    const notice = await screen.findByRole('alert');
    expect(notice.textContent).toContain('روش یا هزینه‌ی ارسال تغییر کرد');
    expect(notice.textContent).toContain('ارسال با پیک رستوران');
    expect(notice.textContent).toContain('۱۳۰٬۰۰۰ تومان');
    const confirm = await screen.findByRole('button', { name: /تأیید و ثبت سفارش/ });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(confirm);
    await waitFor(() => expect(api.orders).toHaveLength(2));
    expect((api.orders[0].body as Body).quoteId).toBe('q-DELIVERY-LOGHMECHI-15000');
    expect((api.orders[1].body as Body).quoteId).toBe('q-DELIVERY-RESTAURANT-30000');
    await waitFor(() => expect(useRouter.getState().match?.name).toBe('gateway'));
  });
});
