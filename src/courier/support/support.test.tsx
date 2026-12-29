import { act, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { CourierApp } from '../CourierApp';
import { useCourierSession } from '../api/session';
import type { ActiveOrder } from '../api/types';
import { courierHandlers, resetCourierMockDb } from '../mocks/handlers';
import { db } from '../mocks/db';
import { createCourierMockStream } from '../mocks/stream';
import { useCourierNav } from '../nav/nav';
import { setPermissionProvider, webPermissionProvider } from '../permissions/provider';
import { setCourierSocketFactory } from '../realtime/live';
import { useActiveOrder } from '../state/active';
import { setGeoSource, useOnline } from '../state/online';
import { allGranted } from '../test/permissions';
import { signedInCourier } from '../test/session';

// KAN-269 (D-212): courier support — direct call inside the order, tickets with reasons from data, the order
// id attached, no-phone and out-of-hours states, FAQ without an invented cash rule. No green, no live chat.
const nav = () => useCourierNav.getState();
const route = () => nav().stack.at(-1)!;
const top = () => document.querySelector<HTMLElement>('main:not([hidden])')!;

const ORDER: ActiveOrder = {
  id: 'ord-1',
  no: 4821,
  stage: 'toRest',
  rest: 'کبابی سنتی زاگرس',
  restAddress: 'شهرضا، خیابان امام',
  restPhone: '03153231234',
  cust: 'زهرا نوری',
  custAddress: 'خیابان شریعتی',
  custPhone: '09131112233',
  cash: false,
  due: 0,
  earn: 68000,
  items: [{ id: 'i1', q: 1, name: 'چلوکباب', opt: '' }],
  urgentCallUntil: '9999-12-31T23:59:59.000Z',
};

// A phone: the touch pointer makes support numbers `tel:` links (a desktop shows number + copy, §3.4).
const coarse = (query: string) => ({
  matches: query.includes('pointer: coarse'),
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
});
const AROUND_THE_CLOCK = {
  days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '00:00', to: '24:00' }] })),
  timezone: 'Asia/Tehran',
  holidays: [],
};
const settings = (extra: Record<string, unknown> = {}) => ({
  phone: '03153000000',
  workingHours: AROUND_THE_CLOCK,
  isOpenNow: true,
  nextOpenAt: null,
  activeOrderGraceMinutes: 15,
  attachments: { maxCount: 3, maxBytes: 5242880, types: ['image/jpeg'] },
  ...extra,
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', coarse);
  server.use(...courierHandlers);
  resetCourierMockDb();
  localStorage.clear();
  // The mock's «open now» follows the real Tehran clock: answer around the clock so tests do not depend on it.
  localStorage.setItem('dkc-mock-support', JSON.stringify({ workingHours: AROUND_THE_CLOCK }));
  useToast.setState({ toasts: [] });
  signedInCourier();
  setCourierSocketFactory(createCourierMockStream().connect);
  setGeoSource({ watch: () => () => {} });
  setPermissionProvider(allGranted());
  db.active = { ...ORDER };
  server.use(
    http.get('*/v1/c/orders/active', () => HttpResponse.json(ORDER)),
    http.get('*/v1/c/offers', () => HttpResponse.json([])),
    http.post('*/v1/c/location', () => new HttpResponse(null, { status: 204 })),
  );
  act(() => nav().resetTo('account'));
});
afterEach(() => {
  useActiveOrder.getState().clear();
  useOnline.getState().reset();
  setGeoSource(undefined);
  setPermissionProvider(webPermissionProvider);
  useCourierSession.getState().clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const openSupport = async () => {
  render(<CourierApp />);
  await userEvent.click(within(top()).getByRole('button', { name: /پشتیبانی/ }));
  await waitFor(() => expect(route().screen).toBe('support'));
};

describe('support from the main menu', () => {
  it('FAQ, tickets from /c/support/tickets, phone and hours from the settings; cash FAQ invents no rule', async () => {
    await openSupport();
    const t = within(top());
    expect(await t.findByRole('button', { name: 'نقدی که از مشتری گرفتم چه می‌شود؟' })).toBeInTheDocument();
    expect(await t.findByRole('link', { name: /تماس با پشتیبانی/ })).toHaveAttribute('href', 'tel:03153000000');
    expect(t.getByText('همه‌روزه')).toBeInTheDocument();
    await userEvent.click(t.getByRole('button', { name: 'نقدی که از مشتری گرفتم چه می‌شود؟' }));
    expect(top()).toHaveTextContent('روزهای ۱۰، ۲۰ و ۳۰ هر ماه تسویه می‌شود');
    // The old contact rows with sample numbers are gone.
    expect(top()).not.toHaveTextContent('تماس فوری با مدیر شهر');
  });

  it('no phone → no call, a ticket instead', async () => {
    server.use(http.get('*/v1/c/support/settings', () => HttpResponse.json(settings({ phone: null }))));
    await openSupport();
    const t = within(top());
    await t.findByRole('heading', { name: 'تماس با پشتیبانی' });
    expect(t.queryByRole('link', { name: /تماس/ })).toBeNull();
    expect(t.getAllByRole('button', { name: /ثبت تیکت/ }).length).toBeGreaterThan(0);
  });

  it('out of hours → the next start and a ticket, no call', async () => {
    const next = new Date(Date.now() + 8 * 3_600_000).toISOString();
    server.use(
      http.get('*/v1/c/support/settings', () =>
        HttpResponse.json(settings({ isOpenNow: false, nextOpenAt: next })),
      ),
    );
    await openSupport();
    const t = within(top());
    await t.findByText(/خارج از ساعت پاسخ‌گویی/);
    expect(t.queryByRole('link', { name: /تماس/ })).toBeNull();
  });

  it('new ticket: reasons come from data, the order-only reason is hidden outside an order', async () => {
    await openSupport();
    await userEvent.click(within(top()).getAllByRole('button', { name: /ثبت تیکت جدید/ })[0]);
    await waitFor(() => expect(route().screen).toBe('newticket'));
    const t = within(top());
    expect(await t.findByRole('radio', { name: 'درآمد و تسویه' })).toBeInTheDocument();
    expect(t.getByRole('radio', { name: 'حساب کاربری' })).toBeInTheDocument();
    expect(t.getByRole('radio', { name: 'سایر' })).toBeInTheDocument();
    expect(t.queryByRole('radio', { name: 'مشکل یک سفارش' })).toBeNull();
  });
});

describe('support inside the order', () => {
  it('direct call + a ticket that carries the order id; back returns to the order', async () => {
    act(() => {
      useActiveOrder.getState().set(ORDER, { kmToRest: 0.8, km: 2.4, minutes: 12 });
      nav().resetTo('orders');
      nav().push('order', { id: 'ord-1' });
    });
    render(<CourierApp />);
    const card = await within(top()).findByRole('region', { name: 'سفارش جاری' });
    expect(await within(card).findByRole('link', { name: 'تماس فوری' })).toHaveAttribute(
      'href',
      'tel:03153000000',
    );

    let sent: Record<string, unknown> | null = null;
    server.use(
      http.post('*/v1/c/support/tickets', async ({ request }) => {
        sent = (await request.clone().json()) as Record<string, unknown>;
        return undefined;
      }),
    );
    await userEvent.click(within(card).getByRole('button', { name: 'مشکل این سفارش' }));
    await waitFor(() => expect(route().screen).toBe('newticket'));
    expect(route().params.orderId).toBe('ord-1');
    const t = within(top());
    await userEvent.click(await t.findByRole('radio', { name: 'مشکل یک سفارش' }));
    await userEvent.type(t.getByRole('textbox'), 'رستوران سفارش را آماده نکرده بود');
    await userEvent.click(t.getByRole('button', { name: 'ثبت تیکت' }));
    await waitFor(() => expect(route().screen).toBe('ticket'));
    expect(sent).toMatchObject({ reasonCode: 'order', orderId: 'ord-1' });
    nav().back();
    expect(route().screen).toBe('order');
  });

  it('no phone: the order card keeps only the ticket button', async () => {
    server.use(http.get('*/v1/c/support/settings', () => HttpResponse.json(settings({ phone: null }))));
    act(() => {
      useActiveOrder.getState().set(ORDER, { kmToRest: 0.8, km: 2.4, minutes: 12 });
      nav().resetTo('orders');
      nav().push('order', { id: 'ord-1' });
    });
    render(<CourierApp />);
    const card = await within(top()).findByRole('region', { name: 'سفارش جاری' });
    expect(within(card).queryByRole('link', { name: 'تماس فوری' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'مشکل این سفارش' })).toBeInTheDocument();
  });

  it('urgentCallUntil from the server: null or past → no call, the ticket button stays', async () => {
    for (const until of [null, '2020-01-01T00:00:00.000Z']) {
      act(() => {
        useActiveOrder.getState().set({ ...ORDER, urgentCallUntil: until }, { kmToRest: 0.8, km: 2.4, minutes: 12 });
        nav().resetTo('orders');
        nav().push('order', { id: 'ord-1' });
      });
      const { unmount } = render(<CourierApp />);
      const card = await within(top()).findByRole('region', { name: 'سفارش جاری' });
      expect(within(card).getByRole('button', { name: 'مشکل این سفارش' })).toBeInTheDocument();
      expect(within(card).queryByRole('link', { name: 'تماس فوری' })).toBeNull();
      unmount();
    }
  });

  const delivered = (urgentCallUntil: string | null) => {
    db.active = null;
    server.use(http.get('*/v1/c/orders/active', () => new HttpResponse(null, { status: 204 })));
    act(() => {
      useActiveOrder.getState().finish({
        id: 'ord-1',
        no: 4821,
        rest: 'کبابی سنتی زاگرس',
        earn: 68000,
        cash: false,
        cashMismatch: false,
        urgentCallUntil,
      });
      nav().resetTo('orders');
      nav().push('order', { id: 'ord-1' });
    });
  };

  it('after delivery the call stays until the server grace ends (D-222), then only the ticket', async () => {
    delivered(new Date(Date.now() + 10 * 60_000).toISOString());
    const view = render(<CourierApp />);
    const card = await within(top()).findByRole('region', { name: 'سفارش جاری' });
    expect(await within(card).findByRole('link', { name: 'تماس فوری' })).toHaveAttribute('href', 'tel:03153000000');
    view.unmount();
    useActiveOrder.getState().clear();
    delivered(new Date(Date.now() - 1000).toISOString());
    render(<CourierApp />);
    const closed = await within(top()).findByRole('region', { name: 'سفارش جاری' });
    expect(within(closed).queryByRole('link', { name: 'تماس فوری' })).toBeNull();
    expect(within(closed).getByRole('button', { name: 'مشکل این سفارش' })).toBeInTheDocument();
  });

  it('the support page offers the call for a just-delivered order inside the grace', async () => {
    delivered(new Date(Date.now() + 10 * 60_000).toISOString());
    act(() => nav().resetTo('account'));
    await openSupport();
    expect(await within(top()).findByRole('link', { name: 'تماس فوری' })).toBeInTheDocument();
  });
});

describe('FAQ comes from GET /c/faq (admin content, D-221)', () => {
  it('shows what the server sends, nothing from the app', async () => {
    server.use(
      http.get('*/v1/c/faq', () =>
        HttpResponse.json([{ q: 'پرسش سرور؟', a: 'پاسخ سرور.' }]),
      ),
    );
    await openSupport();
    const t = within(top());
    expect(await t.findByRole('button', { name: 'پرسش سرور؟' })).toBeInTheDocument();
    expect(t.queryByRole('button', { name: 'نقدی که از مشتری گرفتم چه می‌شود؟' })).toBeNull();
  });
});
