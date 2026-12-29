import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import type { Order, OrderDispatch } from '@/api/types';
import { useSession } from '@/auth/session';
import { useCart } from '@/cart/cart';
import { useAddresses } from '@/features/addresses';
import { toDraft } from '@/features/checkout';
import * as D from '@/mocks/data';
import { server } from '@/mocks/node';
import { useNav } from '@/nav/nav';
import type { Route } from '@/nav/types';
import { useToast } from '@/ui/toast';
import { CancelOrderScreen } from './order/CancelOrderScreen';
import { RateOrderScreen } from './order/RateOrderScreen';
import { TrackScreen } from './order/TrackScreen';
import { BRAND } from '@/brand';

const stagesFor = (m: 'LOGHMECHI' | 'RESTAURANT' | 'PICKUP', current: string) =>
  D.stagesFor(m, current as never, Date.now(), 60_000);
const nav = () => useNav.getState();
const top = () => nav().stack.at(-1)!;
let orderId = '';

async function placeCashOrder() {
  useCart.getState().clear();
  useCart
    .getState()
    .add(
      { id: 'naghsh', name: 'کباب‌سرای نقش‌جهان' },
      { foodId: 'n2', title: 'کباب برگ', unitPrice: 420000, options: [] },
    );
  const a = await useAddresses.getState().add({
    title: 'خانه',
    fullText: 'شهرضا، خیابان امام، کوچه‌ی ۱۲',
    location: { lat: 32.0089, lng: 51.8668 },
    recipientName: 'امیر',
    recipientPhone: '09131234567',
  });
  if (!a.ok) throw new Error(a.message);
  useCart.getState().setNote('زنگ نزنید');
  const { data } = await api.POST('/orders', {
    params: { header: { 'Idempotency-Key': 'k' } },
    body: toDraft(useCart.getState(), { addressId: a.address.id, payMethod: 'cash' }),
  });
  orderId = data!.order!.id!;
}

/** Serve the order at a given step (as the server would after time passes). */
function serveAt(patch: Partial<Order>) {
  server.use(
    http.get(`*/v1/orders/${orderId}`, async () => {
      const { data } = await api.GET('/orders/{id}', { params: { path: { id: 'o1' } } });
      return HttpResponse.json({ ...data, id: orderId, ...patch });
    }),
  );
}

/** The real track route on the stack (its key decides whether the screen is on top and polls). */
const trackRoute = (): Route => nav().stack.find((r) => r.screen === 'track')!;

beforeEach(async () => {
  useSession.getState().setSession({ accessToken: 'a', refreshToken: 'r' });
  useAddresses.getState().clear();
  await placeCashOrder();
  nav().resetTo('home');
  nav().push('paid', { orderId });
  nav().push('track', { orderId });
});
afterEach(() => vi.useRealTimers());

describe('<TrackScreen /> — «پیکی پیدا نشد» (KAN-275, D-246)', () => {
  const searchStages = (current: string) =>
    D.stagesFor('LOGHMECHI', current as never, Date.now(), 60_000, true);
  const notFound: OrderDispatch = {
    state: 'NOT_FOUND',
    startedAt: new Date().toISOString(),
    options: ['WAIT', 'PICKUP', 'CANCEL'],
    deliveryFeeRefund: 35000,
  };
  const posts: { choice: string; key: string | null }[] = [];
  const choiceHandler = (status = 200, body: Record<string, unknown> = {}) =>
    server.use(
      http.post('*/v1/orders/:id/no-courier-choice', async ({ request }) => {
        posts.push({
          choice: ((await request.json()) as { choice: string }).choice,
          key: request.headers.get('Idempotency-Key'),
        });
        return HttpResponse.json(body, { status });
      }),
    );
  beforeEach(() => {
    posts.length = 0;
  });

  it('SEARCHING: shows the server stage and a note, no card', async () => {
    serveAt({
      status: 'PREPARING',
      stages: searchStages('FINDING_COURIER'),
      dispatch: { state: 'SEARCHING', startedAt: new Date().toISOString() },
    });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByText(/پیک‌های نزدیک رستوران/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('در حال پیدا کردن پیک');
    expect(screen.queryByText('پیکی پیدا نشد')).toBeNull();
  });

  it('NOT_FOUND: the card shows exactly the server options and the refund amount', async () => {
    serveAt({
      status: 'PREPARING',
      payMethod: 'cash',
      stages: searchStages('FINDING_COURIER'),
      dispatch: notFound,
    });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByRole('heading', { name: 'پیکی پیدا نشد' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'منتظر می‌مانم' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'خودم حضوری تحویل می‌گیرم' })).toBeInTheDocument();
    expect(screen.getByText(/۳۵٬۰۰۰ تومان.*از مبلغ هنگام تحویل کم می‌شود/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'لغو سفارش' })[0]).toBeInTheDocument();
  });

  it('only the options the server sends are shown', async () => {
    serveAt({
      status: 'PREPARING',
      stages: searchStages('FINDING_COURIER'),
      dispatch: { ...notFound, options: ['WAIT', 'CANCEL'] },
    });
    render(<TrackScreen route={trackRoute()} />);
    await screen.findByRole('heading', { name: 'پیکی پیدا نشد' });
    expect(screen.queryByRole('button', { name: 'خودم حضوری تحویل می‌گیرم' })).toBeNull();
  });

  it('WAIT is sent at once with an Idempotency-Key and the order is reloaded', async () => {
    serveAt({ status: 'PREPARING', stages: searchStages('FINDING_COURIER'), dispatch: notFound });
    choiceHandler();
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'منتظر می‌مانم' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ choice: 'WAIT' });
    expect(posts[0].key).toBeTruthy();
  });

  it('PICKUP asks once more, then sends the choice; انصراف sends nothing', async () => {
    serveAt({ status: 'PREPARING', stages: searchStages('FINDING_COURIER'), dispatch: notFound });
    choiceHandler();
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'خودم حضوری تحویل می‌گیرم' }));
    const group = screen.getByRole('group', { name: 'تأیید انتخاب' });
    await userEvent.click(within(group).getByRole('button', { name: 'انصراف' }));
    expect(posts).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'خودم حضوری تحویل می‌گیرم' }));
    await userEvent.click(
      within(screen.getByRole('group', { name: 'تأیید انتخاب' })).getByRole('button', { name: 'تأیید' }),
    );
    await waitFor(() => expect(posts.map((x) => x.choice)).toEqual(['PICKUP']));
  });

  it('409 COURIER_FOUND closes the card and says a courier was found', async () => {
    serveAt({ status: 'PREPARING', stages: searchStages('FINDING_COURIER'), dispatch: notFound });
    choiceHandler(409, { code: 'COURIER_FOUND', message: 'پیک پیدا شد' });
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'منتظر می‌مانم' }));
    expect(await screen.findByText('پیک پیدا شد؛ سفارش شما به‌زودی در راه است.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'پیکی پیدا نشد' })).toBeNull();
  });

  it('offline: shows an error, keeps the card and retries with the same key', async () => {
    serveAt({ status: 'PREPARING', stages: searchStages('FINDING_COURIER'), dispatch: notFound });
    const keys: (string | null)[] = [];
    server.use(
      http.post('*/v1/orders/:id/no-courier-choice', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return keys.length === 1 ? HttpResponse.error() : HttpResponse.json({});
      }),
    );
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'منتظر می‌مانم' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('اتصال برقرار نشد');
    await userEvent.click(screen.getByRole('button', { name: 'منتظر می‌مانم' }));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBe(keys[1]);
  });
});

describe('<TrackScreen /> — spec §4 track', () => {
  it('just placed: step 1 of 5 current, ETA, payment row, items, totals, cancel allowed', async () => {
    render(<TrackScreen route={trackRoute()} />);
    const steps = await screen.findByRole('list', { name: 'مراحل سفارش' });
    const items = within(steps).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('ثبت شد'), expect.stringContaining('تحویل شد')]),
    );
    expect(items[0]).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('status')).toHaveTextContent('سفارش ثبت شد');
    expect(screen.getByText('زمان تقریبی تحویل: ۲۵ تا ۳۵ دقیقه')).toBeInTheDocument();
    const info = screen.getByRole('region', { name: 'جزئیات سفارش' });
    expect(info).toHaveTextContent('نقدی هنگام تحویل');
    expect(info).toHaveTextContent('شهرضا، خیابان امام، کوچه‌ی ۱۲');
    expect(info).toHaveTextContent('زنگ نزنید');
    expect(screen.getByRole('region', { name: 'اقلام سفارش' })).toHaveTextContent('کباب برگ');
    expect(screen.getByRole('region', { name: 'اقلام سفارش' })).toHaveTextContent('۴۶۵٬۰۰۰ تومان');
    expect(screen.getByRole('button', { name: 'لغو سفارش' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'امتیاز به سفارش' })).toBeNull();
  });

  it('contact rows: restaurant always; courier only once on the way', async () => {
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByRole('link', { name: 'تماس با رستوران' })).toHaveAttribute(
      'href',
      'tel:03100000001',
    );
    expect(screen.queryByRole('link', { name: /تماس با پیک/ })).toBeNull();
  });

  it('accepted: cancelling goes through support only, and never once the food is ready', async () => {
    serveAt({ status: 'PREPARING', step: 2, canCancel: false });
    const { unmount } = render(<TrackScreen route={trackRoute()} />);
    const ask = await screen.findByRole('button', { name: 'درخواست لغو از پشتیبانی' });
    expect(screen.queryByRole('button', { name: 'لغو سفارش' })).toBeNull();
    await userEvent.click(ask);
    expect(top()).toMatchObject({ screen: 'newticket', params: { orderId, topic: 'cancel' } });
    unmount();
    serveAt({ status: 'READY', step: 2, canCancel: false });
    render(<TrackScreen route={trackRoute()} />);
    await screen.findByRole('status');
    expect(screen.queryByRole('button', { name: 'درخواست لغو از پشتیبانی' })).toBeNull();
  });

  it('on the way: courier contact, no cancel', async () => {
    serveAt({
      status: 'ON_THE_WAY',
      step: 3,
      stages: stagesFor('LOGHMECHI', 'ON_THE_WAY'),
      courier: { name: 'رضا محمدی', phone: '09130000000' },
      canCancel: false,
    });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByRole('link', { name: 'تماس با پیک: رضا محمدی' })).toHaveAttribute(
      'href',
      'tel:09130000000',
    );
    expect(screen.getByRole('status')).toHaveTextContent('در راه');
    expect(screen.queryByRole('button', { name: 'لغو سفارش' })).toBeNull();
  });

  it('delivered: rate button; no ETA', async () => {
    serveAt({
      status: 'DELIVERED',
      step: 4,
      stages: stagesFor('LOGHMECHI', 'DELIVERED'),
      canCancel: false,
      canRate: true,
    });
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'امتیاز به سفارش' }));
    expect(top()).toMatchObject({ screen: 'rateorder', params: { orderId } });
    expect(screen.queryByText(/زمان تقریبی تحویل/)).toBeNull();
  });

  it('canceled: «سفارش لغو شد», no steps', async () => {
    serveAt({ status: 'CANCELED_BY_CUSTOMER', canCancel: false });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByText('سفارش لغو شد')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('list', { name: 'مراحل سفارش' })).toBeNull();
  });

  it('no courier → the server answers CANCELLED: canceled, no steps', async () => {
    serveAt({ status: 'CANCELLED' as never, step: 2, canCancel: false });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByText('سفارش لغو شد')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('list', { name: 'مراحل سفارش' })).toBeNull();
  });

  it('polls the server every 15s and updates the status', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<TrackScreen route={trackRoute()} />);
    await screen.findByRole('list', { name: 'مراحل سفارش' });
    serveAt({ status: 'PREPARING', step: 2, stages: stagesFor('LOGHMECHI', 'PREPARING'), canCancel: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('در حال آماده‌سازی'));
  });

  it('«مشکل این سفارش» opens a ticket with this order (the old report screen is gone, D-228)', async () => {
    render(<TrackScreen route={trackRoute()} />);
    expect(screen.queryByRole('button', { name: 'گزارش مشکل' })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'مشکل این سفارش' }));
    expect(top()).toMatchObject({ screen: 'newticket', params: { orderId } });
  });

  it('back from track returns to the exact previous screen', async () => {
    render(<TrackScreen route={trackRoute()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'بازگشت' }));
    expect(top().screen).toBe('paid');
  });

  it('unknown order → 404 page', async () => {
    render(<TrackScreen route={{ key: 't', screen: 'track', params: { orderId: 'zzz' } }} />);
    await waitFor(() => expect(top()).toMatchObject({ screen: 'error', params: { kind: 'e404' } }));
  });
});

const STAGE_LABELS = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((i) => i.textContent);

describe('<TrackScreen /> — delivery method (KAN-264, D-208)', () => {
  it('Dokoon courier: six server stages, «آمادهٔ تحویل به پیک», method row, courier + restaurant calls', async () => {
    serveAt({
      status: 'ON_THE_WAY',
      step: 3,
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'LOGHMECHI',
      stages: stagesFor('LOGHMECHI', 'ON_THE_WAY'),
      courier: { name: 'رضا محمدی', phone: '09130000000' },
    });
    render(<TrackScreen route={trackRoute()} />);
    const list = await screen.findByRole('list', { name: 'مراحل سفارش' });
    expect(STAGE_LABELS(list)).toEqual([
      'ثبت شد',
      'تأیید رستوران',
      'در حال آماده‌سازی',
      'آمادهٔ تحویل به پیک',
      'در راه',
      'تحویل شد',
    ]);
    expect(within(list).getAllByRole('listitem')[4]).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('region', { name: 'جزئیات سفارش' })).toHaveTextContent(
      `ارسال با پیک ${BRAND.name}`,
    );
    expect(screen.getByRole('link', { name: 'تماس با پیک: رضا محمدی' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'تماس با رستوران' })).toBeInTheDocument();
  });

  it('own courier: five stages without READY, no courier info even if sent, only «تماس با رستوران»', async () => {
    serveAt({
      status: 'ON_THE_WAY',
      step: 3,
      fulfillmentType: 'DELIVERY',
      deliveryProvider: 'RESTAURANT',
      stages: stagesFor('RESTAURANT', 'ON_THE_WAY'),
      courier: { name: 'رضا محمدی', phone: '09130000000' },
    });
    render(<TrackScreen route={trackRoute()} />);
    const list = await screen.findByRole('list', { name: 'مراحل سفارش' });
    expect(STAGE_LABELS(list)).toEqual([
      'ثبت شد',
      'تأیید رستوران',
      'در حال آماده‌سازی',
      'در راه',
      'تحویل شد',
    ]);
    expect(screen.getByRole('region', { name: 'جزئیات سفارش' })).toHaveTextContent('ارسال با پیک رستوران');
    expect(await screen.findByRole('link', { name: 'تماس با رستوران' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /تماس با پیک/ })).toBeNull();
    expect(screen.queryByText(/رضا محمدی/)).toBeNull();
  });

  it('pickup: address with Neshan/Balad, order number, «آمادهٔ تحویل است», no fee row, restaurant call only', async () => {
    serveAt({
      status: 'READY',
      step: 2,
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      stages: stagesFor('PICKUP', 'READY'),
      pickup: {
        address: 'شهرضا، خیابان امام، پلاک ۴',
        location: { lat: 32.01, lng: 51.86 },
        restaurantPhone: '03177770000',
      },
      address: undefined,
      courier: null,
      canCancel: false,
      totals: { items: 420000, fee: 0, discount: 0, total: 420000 },
    });
    render(<TrackScreen route={trackRoute()} />);
    const list = await screen.findByRole('list', { name: 'مراحل سفارش' });
    expect(STAGE_LABELS(list)).toEqual([
      'ثبت شد',
      'تأیید رستوران',
      'در حال آماده‌سازی',
      'آمادهٔ تحویل',
      'تحویل شد',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('سفارش شما آمادهٔ تحویل است');
    const place = screen.getByRole('region', { name: 'محل تحویل' });
    expect(place).toHaveTextContent('شهرضا، خیابان امام، پلاک ۴');
    expect(within(place).getByRole('button', { name: 'مسیریابی با نشان' })).toBeInTheDocument();
    expect(within(place).getByRole('button', { name: 'مسیریابی با بلد' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'جزئیات سفارش' })).toHaveTextContent('مراجعهٔ حضوری');
    expect(screen.getByRole('region', { name: 'جزئیات سفارش' })).not.toHaveTextContent('آدرس تحویل');
    expect(screen.getByText(/سفارش ۱۰/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'تماس با رستوران' })).toHaveAttribute(
      'href',
      'tel:03177770000',
    );
    expect(screen.queryByRole('link', { name: /تماس با پیک/ })).toBeNull();
    expect(screen.queryByText('هزینه‌ی ارسال')).toBeNull();
  });

  it('pickup with cash is paid at the restaurant', async () => {
    serveAt({
      fulfillmentType: 'PICKUP',
      deliveryProvider: null,
      stages: stagesFor('PICKUP', 'PLACED'),
      payMethod: 'cash',
      paymentStatus: 'cash_due',
    });
    render(<TrackScreen route={trackRoute()} />);
    expect(await screen.findByRole('region', { name: 'جزئیات سفارش' })).toHaveTextContent('نقدی در رستوران');
    expect(screen.getByText('زمان تقریبی آماده شدن: ۲۵ تا ۳۵ دقیقه')).toBeInTheDocument();
  });
});

describe('<CancelOrderScreen /> — spec §4 cancel', () => {
  const route = (): Route => ({ key: 'c', screen: 'cancel', params: { orderId } });
  beforeEach(() => nav().push('cancel', { orderId }));

  it('needs a reason; confirming cancels and returns to track', async () => {
    let body: unknown;
    server.use(
      http.post(`*/v1/orders/${orderId}/cancel`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );
    render(<CancelOrderScreen route={route()} />);
    const confirm = screen.getByRole('button', { name: 'تأیید لغو سفارش' });
    expect(confirm).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'زمان تحویل طولانی است' }));
    await userEvent.click(confirm);
    await waitFor(() => expect(top().screen).toBe('track'));
    expect(body).toEqual({ reasonId: 'too_slow' });
    expect(useToast.getState().toasts[0]?.text).toBe('سفارش لغو شد');
  });

  it('«سایر» asks for a short explanation', async () => {
    render(<CancelOrderScreen route={route()} />);
    await userEvent.click(screen.getByRole('radio', { name: 'سایر' }));
    expect(screen.getByRole('button', { name: 'تأیید لغو سفارش' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('توضیح'), 'منصرف شدم');
    expect(screen.getByRole('button', { name: 'تأیید لغو سفارش' })).toBeEnabled();
  });

  it('409 (restaurant already accepted) → message, stays', async () => {
    server.use(
      http.post(`*/v1/orders/${orderId}/cancel`, () =>
        HttpResponse.json(
          { code: 'NOT_CANCELABLE', message: 'رستوران سفارش را پذیرفته است' },
          { status: 409 },
        ),
      ),
    );
    render(<CancelOrderScreen route={route()} />);
    await userEvent.click(screen.getByRole('radio', { name: 'اشتباه سفارش دادم' }));
    await userEvent.click(screen.getByRole('button', { name: 'تأیید لغو سفارش' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('رستوران سفارش را پذیرفته است');
    expect(top().screen).toBe('cancel');
  });
});

describe('<RateOrderScreen /> — spec §4 rateorder', () => {
  it('restaurant stars required, courier optional → posted → track', async () => {
    let body: unknown;
    server.use(
      http.post(`*/v1/orders/${orderId}/rating`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 201 });
      }),
    );
    nav().push('rateorder', { orderId });
    render(<RateOrderScreen route={{ key: 'ro', screen: 'rateorder', params: { orderId } }} />);
    const send = screen.getByRole('button', { name: 'ثبت امتیاز' });
    expect(send).toBeDisabled();
    const rest = screen.getByRole('radiogroup', { name: 'امتیاز به رستوران' });
    await userEvent.click(within(rest).getByRole('radio', { name: '۵ ستاره' }));
    const courier = screen.getByRole('radiogroup', { name: 'امتیاز به پیک' });
    await userEvent.click(within(courier).getByRole('radio', { name: '۴ ستاره' }));
    await userEvent.type(screen.getByLabelText('نظر شما (اختیاری)'), 'عالی');
    await userEvent.click(send);
    await waitFor(() => expect(top().screen).toBe('track'));
    expect(body).toEqual({ restaurantStars: 5, courierStars: 4, text: 'عالی' });
    expect(useToast.getState().toasts[0]?.text).toBe('ممنون از امتیاز شما');
  });
});
