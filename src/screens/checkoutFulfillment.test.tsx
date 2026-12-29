import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '@/auth/session';
import { useCart } from '@/cart/cart';
import { useAddresses } from '@/features/addresses';
import { usePayMethod } from '@/features/checkout';
import { useFulfillmentChoice } from '@/features/fulfillmentChoice';
import { server } from '@/mocks/node';
import { useNav } from '@/nav/nav';
import type { Route } from '@/nav/types';
import { CheckoutScreen } from './CheckoutScreen';
import { BRAND } from '@/brand';

// KAN-263 (D-207, work order §1.4): the «روش تحویل» selector. Mock restaurants: naghsh = Dokoon courier
// (fee 45,000, cash), burger = own courier within 3 km (free, no cash), cafe = no provider → pickup only.
const route: Route = { key: 'checkout', screen: 'checkout', params: {} };
const nav = () => useNav.getState();
const top = () => nav().stack.at(-1)!;
const HOME = {
  title: 'خانه',
  fullText: 'شهرضا، خیابان امام، کوچه‌ی ۱۲',
  location: { lat: 32.0089, lng: 51.8668 },
  recipientName: 'امیر',
  recipientPhone: '09131234567',
};
const RESTAURANTS = {
  naghsh: {
    r: { id: 'naghsh', name: 'کباب‌سرای نقش‌جهان' },
    f: { foodId: 'n2', title: 'کباب برگ', unitPrice: 420000 },
  },
  burger: {
    r: { id: 'burger', name: 'برگر لاین' },
    f: { foodId: 'b1', title: 'چیزبرگر دوبل', unitPrice: 260000 },
  },
  cafe: { r: { id: 'cafe', name: 'کافه' }, f: { foodId: 'c1', title: 'کیک شکلاتی', unitPrice: 95000 } },
};

function cartFrom(id: keyof typeof RESTAURANTS) {
  const { r, f } = RESTAURANTS[id];
  useCart.getState().clear();
  useCart.getState().add(r, { ...f, options: [] });
}
async function withAddress() {
  const r = await useAddresses.getState().add(HOME);
  if (!r.ok) throw new Error(r.message);
}
const mockDelivery = (v: Record<string, unknown>) =>
  localStorage.setItem('dk-mock-delivery', JSON.stringify(v));

/** The server prices a pickup only with a name and phone. */
const withAccount = () =>
  useSession.getState().setUser({ id: 'u1', name: 'امیر', phone: '09131234567' } as never);

const submit = () => screen.getByRole('button', { name: /ثبت سفارش/ });
const methodGroup = () => screen.findByRole('radiogroup', { name: 'روش تحویل' });
const sum = () => screen.getByRole('region', { name: 'خلاصه‌ی سفارش' });

beforeEach(() => {
  usePayMethod.getState().set('online');
  useFulfillmentChoice.setState({ restaurantId: '', type: 'DELIVERY' });
  useSession.getState().clear();
  useSession.getState().setSession({ accessToken: 'a', refreshToken: 'r' });
  useAddresses.getState().clear();
  cartFrom('naghsh');
  nav().resetTo('cart');
  nav().push('checkout');
});

describe('<CheckoutScreen /> — «روش تحویل» (KAN-263)', () => {
  it('the selector comes before the address, with delivery preselected and named after the restaurant’s courier', async () => {
    await withAddress();
    render(<CheckoutScreen route={route} />);
    const group = await methodGroup();
    const delivery = await within(group).findByRole('radio', {
      name: new RegExp(`ارسال با پیک ${BRAND.name}`),
    });
    expect(delivery).toBeChecked();
    expect(within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ })).not.toBeChecked();
    const addr = screen.getByRole('region', { name: 'آدرس تحویل' });
    expect(group.compareDocumentPosition(addr) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('own courier → «ارسال با پیک رستوران»', async () => {
    await withAddress();
    cartFrom('burger');
    render(<CheckoutScreen route={route} />);
    expect(
      await within(await methodGroup()).findByRole('radio', { name: /ارسال با پیک رستوران/ }),
    ).toBeChecked();
  });

  it('delivery row: address, delivery ETA, fee row and «پرداخت نقدی به پیک»', async () => {
    await withAddress();
    render(<CheckoutScreen route={route} />);
    await within(await methodGroup()).findByRole('radio', { name: new RegExp(`ارسال با پیک ${BRAND.name}`) });
    expect(screen.getByRole('region', { name: 'آدرس تحویل' })).toHaveTextContent('خانه');
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'زمان تحویل' })).toHaveTextContent(
        'ارسال حدود ۲۵ تا ۳۵ دقیقه‌ی دیگر',
      ),
    );
    expect(sum()).toHaveTextContent('هزینه‌ی ارسال۴۵٬۰۰۰ تومان');
    expect(screen.getByRole('radio', { name: /پرداخت نقدی به پیک/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'آدرس رستوران' })).toBeNull();
  });

  it('pickup row: no customer address, the restaurant address with Neshan/Balad routing, prep ETA, no fee row, «پرداخت نقدی در رستوران»', async () => {
    await withAddress();
    withAccount();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<CheckoutScreen route={route} />);
    await userEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    const rest = await screen.findByRole('region', { name: 'آدرس رستوران' });
    expect(rest).toHaveTextContent('شهرضا، خیابان امام، نبش کوچه‌ی ۴');
    expect(screen.queryByRole('region', { name: 'آدرس تحویل' })).toBeNull();
    expect(screen.getByRole('region', { name: 'زمان آماده شدن' })).toHaveTextContent(
      'آماده‌ی تحویل حدود ۱۵ تا ۲۰ دقیقه‌ی دیگر',
    );
    await waitFor(() => expect(sum()).toHaveTextContent('مبلغ قابل پرداخت۴۲۰٬۰۰۰ تومان'));
    expect(sum()).not.toHaveTextContent('هزینه‌ی ارسال');
    expect(screen.getByRole('radio', { name: /پرداخت نقدی در رستوران/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /پرداخت نقدی به پیک/ })).toBeNull();
    await userEvent.click(within(rest).getByRole('button', { name: 'مسیریابی با نشان' }));
    expect(open).toHaveBeenLastCalledWith(expect.stringContaining('neshan.org'), '_blank', 'noopener');
    await userEvent.click(within(rest).getByRole('button', { name: 'مسیریابی با بلد' }));
    expect(open).toHaveBeenLastCalledWith(expect.stringContaining('balad.ir'), '_blank', 'noopener');
    open.mockRestore();
  });

  it('switching re-quotes at once and keeps the cart, the note and the selected address', async () => {
    await withAddress();
    withAccount();
    useCart.getState().setNote('بدون پیاز');
    const types: unknown[] = [];
    server.events.on('request:start', async ({ request }) => {
      if (request.url.endsWith('/checkout/quote'))
        types.push(((await request.clone().json()) as { fulfillmentType?: string }).fulfillmentType);
    });
    const selected = useAddresses.getState().selectedId;
    render(<CheckoutScreen route={route} />);
    const group = await methodGroup();
    await waitFor(() => expect(sum()).toHaveTextContent('مبلغ قابل پرداخت۴۶۵٬۰۰۰ تومان'));
    await userEvent.click(within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await waitFor(() => expect(sum()).toHaveTextContent('مبلغ قابل پرداخت۴۲۰٬۰۰۰ تومان'));
    await userEvent.click(
      within(group).getByRole('radio', { name: new RegExp(`ارسال با پیک ${BRAND.name}`) }),
    );
    await waitFor(() => expect(sum()).toHaveTextContent('مبلغ قابل پرداخت۴۶۵٬۰۰۰ تومان'));
    expect(screen.getByRole('region', { name: 'آدرس تحویل' })).toHaveTextContent('خانه');
    expect(useAddresses.getState().selectedId).toBe(selected);
    expect(useCart.getState().note).toBe('بدون پیاز');
    expect(useCart.getState().lines).toHaveLength(1);
    expect(types).toEqual(expect.arrayContaining(['DELIVERY', 'PICKUP']));
    server.events.removeAllListeners();
  });

  it('pickup needs the recipient name and phone; the order carries them, the quoteId and no address', async () => {
    await withAddress();
    let body: Record<string, unknown> = {};
    server.use(
      http.post('*/v1/orders', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            order: { id: 'o9', number: '10301', status: 'PENDING_PAYMENT' },
            payment: { redirectUrl: 'about:blank' },
          },
          { status: 201 },
        );
      }),
    );
    render(<CheckoutScreen route={route} />);
    await userEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await screen.findByRole('region', { name: 'آدرس رستوران' });
    // No name on the account → the form asks for them even «برای خودم».
    expect(submit()).toBeDisabled();
    await userEvent.type(screen.getByLabelText('نام گیرنده'), 'سارا');
    await userEvent.type(screen.getByLabelText('موبایل گیرنده'), '09121234567');
    await waitFor(() => expect(submit()).toBeEnabled());
    await userEvent.click(submit());
    await waitFor(() => expect(top().screen).toBe('gateway'));
    expect(body).toMatchObject({
      fulfillmentType: 'PICKUP',
      recipient: { mode: 'self', name: 'سارا', phone: '09121234567' },
      quoteId: expect.stringContaining('PICKUP'),
    });
    expect(body).not.toHaveProperty('addressId');
  });

  it('«برای خودم» uses the account name and phone in both methods', async () => {
    await withAddress();
    useSession.getState().setUser({ id: 'u1', name: 'امیر', phone: '09131234567' } as never);
    let body: Record<string, unknown> = {};
    server.use(
      http.post('*/v1/orders', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { order: { id: 'o9', number: '1' }, payment: { redirectUrl: 'about:blank' } },
          { status: 201 },
        );
      }),
    );
    render(<CheckoutScreen route={route} />);
    await userEvent.click(await within(await methodGroup()).findByRole('radio', { name: /مراجعهٔ حضوری/ }));
    await screen.findByRole('region', { name: 'آدرس رستوران' });
    expect(screen.queryByLabelText('نام گیرنده')).toBeNull();
    await waitFor(() => expect(submit()).toBeEnabled());
    await userEvent.click(submit());
    await waitFor(() => expect(top().screen).toBe('gateway'));
    expect(body).toMatchObject({
      fulfillmentType: 'PICKUP',
      recipient: { mode: 'self', name: 'امیر', phone: '09131234567' },
    });
  });

  it('out of range: delivery is disabled with the server reason, pickup stays and can be ordered', async () => {
    await withAddress();
    cartFrom('burger');
    mockDelivery({ burger: { radiusKm: 0.1 } });
    render(<CheckoutScreen route={route} />);
    const group = await methodGroup();
    const delivery = await within(group).findByRole('radio', { name: /ارسال با پیک رستوران/ });
    await waitFor(() => expect(delivery).toBeDisabled());
    expect(group).toHaveTextContent('خارج از محدودهٔ ارسال این رستوران');
    expect(submit()).toBeDisabled();
    const pickup = within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ });
    expect(pickup).toBeEnabled();
    useSession.getState().setUser({ id: 'u1', name: 'امیر', phone: '09131234567' } as never);
    await userEvent.click(pickup);
    await waitFor(() => expect(submit()).toBeEnabled());
  });

  it('no courier chosen by the restaurant (provider null) → pickup only', async () => {
    await withAddress();
    withAccount();
    cartFrom('cafe');
    render(<CheckoutScreen route={route} />);
    const group = await methodGroup();
    await waitFor(() => expect(within(group).getByRole('radio', { name: /مراجعهٔ حضوری/ })).toBeChecked());
    expect(within(group).getByRole('radio', { name: /ارسال با پیک/ })).toBeDisabled();
    expect(await screen.findByRole('region', { name: 'آدرس رستوران' })).toBeInTheDocument();
  });

  it('cash turned off by the server (e.g. debt cap) → the cash option is disabled with the server message; online stays', async () => {
    await withAddress();
    server.use(
      http.post('*/v1/orders', () =>
        HttpResponse.json(
          { code: 'CASH_NOT_ALLOWED', message: 'پرداخت نقدی برای این سفارش ممکن نیست' },
          { status: 422 },
        ),
      ),
    );
    render(<CheckoutScreen route={route} />);
    await userEvent.click(await screen.findByRole('radio', { name: /پرداخت نقدی به پیک/ }));
    await waitFor(() => expect(submit()).toBeEnabled());
    await userEvent.click(submit());
    const cash = await screen.findByRole('radio', { name: /پرداخت نقدی به پیک/ });
    await waitFor(() => expect(cash).toBeDisabled());
    expect(screen.getByRole('radiogroup', { name: 'روش پرداخت' })).toHaveTextContent(
      'پرداخت نقدی برای این سفارش ممکن نیست',
    );
    expect(screen.getByRole('radio', { name: /پرداخت آنلاین/ })).toBeChecked();
    expect(top().screen).toBe('checkout');
  });

  it('409 FULFILLMENT_CHANGED → shows the new method and amount and asks to confirm again', async () => {
    await withAddress();
    const posted: Record<string, unknown>[] = [];
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/v1/orders'))
        posted.push((await request.clone().json()) as Record<string, unknown>);
    });
    render(<CheckoutScreen route={route} />);
    await waitFor(() => expect(sum()).toHaveTextContent('مبلغ قابل پرداخت۴۶۵٬۰۰۰ تومان'));
    // The restaurant switches to its own courier with a lower fee after the customer saw the quote.
    mockDelivery({ naghsh: { deliveryProvider: 'RESTAURANT', fee: 30000 } });
    await userEvent.click(submit());
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent('روش یا هزینه‌ی ارسال تغییر کرد');
    expect(notice).toHaveTextContent('ارسال با پیک رستوران');
    expect(notice).toHaveTextContent('۴۵۰٬۰۰۰ تومان');
    expect(top().screen).toBe('checkout');
    const confirm = await screen.findByRole('button', { name: /تأیید و ثبت سفارش/ });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    await waitFor(() => expect(top().screen).toBe('gateway'));
    expect(posted).toHaveLength(2);
    expect(posted[1].quoteId).not.toBe(posted[0].quoteId);
    server.events.removeAllListeners();
  });
});
