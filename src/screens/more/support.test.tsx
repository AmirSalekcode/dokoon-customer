import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScreenHost } from '@/app/ScreenHost';
import { finishAuth } from '@/auth/flow';
import { useSession } from '@/auth/session';
import { customerSupport } from '@/mocks/handlers';
import { server } from '@/mocks/node';
import { useNav } from '@/nav/nav';
import type { RouteParams, ScreenId } from '@/nav/types';

// KAN-267 (D-212, D-220, D-222, work order §3): the customer support flow on top of the shared components.
const nav = () => useNav.getState();
const top = () => nav().stack.at(-1)!;
const login = () =>
  useSession.getState().setSession({
    accessToken: 'a',
    refreshToken: 'r',
    user: { id: 'u1', phone: '09131234567', name: 'امیر' },
  });

const HOURS = {
  days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '09:00', to: '23:00' }] })),
  timezone: 'Asia/Tehran',
  holidays: [],
};
const ATTACH = { maxCount: 3, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] };
const INFO = {
  phone: '03153000000' as string | null,
  workingHours: HOURS,
  isOpenNow: true,
  nextOpenAt: null,
  activeOrderGraceMinutes: 15,
  attachments: ATTACH,
  faqs: [{ q: 'چطور سفارش را پیگیری کنم؟', a: 'از سفارش‌ها.' }],
  socials: [],
  activeOrder: null as null | Record<string, unknown>,
};
/** Fixed support settings: the mock's own isOpenNow follows the real clock. */
const info = (over: Partial<typeof INFO> = {}) =>
  server.use(http.get('*/v1/support/info', () => HttpResponse.json({ ...INFO, ...over })));

const go = (screen: ScreenId, params?: RouteParams) => {
  nav().push(screen, params);
  return render(<ScreenHost />);
};
/** Section order on the page (document position). */
/** Queries inside the visible (top) screen only: lower screens stay mounted but hidden. */
const cur = () => within(document.querySelector<HTMLElement>('main:not([hidden])')!);
const before = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  useSession.getState().clear();
  nav().resetTo('home');
});
afterEach(() => vi.useRealTimers());

describe('support page (§3.2)', () => {
  it('signed in: order card → FAQ → my tickets → phone + hours', async () => {
    login();
    info({
      activeOrder: {
        id: 'o1',
        number: '10254',
        status: 'ON_THE_WAY',
        fulfillmentType: 'DELIVERY',
        urgentCallUntil: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    go('support');
    const card = await screen.findByRole('region', { name: 'سفارش جاری' });
    expect(within(card).getByText('سفارش ۱۰۲۵۴')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'تماس فوری' })).toHaveAttribute('href', 'tel:03153000000');
    const faq = screen.getByRole('heading', { name: 'پرسش‌های پرتکرار' });
    const mine = screen.getByRole('heading', { name: 'تیکت‌های من' });
    const contact = screen.getByRole('heading', { name: 'تماس با پشتیبانی' });
    expect(before(card, faq) && before(faq, mine) && before(mine, contact)).toBe(true);
    const list = await screen.findByRole('list', { name: 'تیکت‌های من' });
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    expect(within(list).getByRole('button', { name: /تیکت ۵۰۱۲/ })).toHaveTextContent('پاسخ داده شد');
    expect(within(list).getByRole('button', { name: /تیکت ۵۰۱۱/ })).toHaveTextContent('ثبت شد');
    expect(screen.getByText('همه‌روزه')).toBeInTheDocument();
    // No live chat anywhere.
    expect(screen.queryByText(/چت/)).toBeNull();
  });

  it('guest: FAQ + phone, no order card; a ticket needs login and comes back to the same place', async () => {
    info({ activeOrder: { id: 'o1', number: '10254', urgentCallUntil: '2999-01-01T00:00:00Z' } });
    go('support');
    expect(await screen.findByRole('button', { name: 'چطور سفارش را پیگیری کنم؟' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^تماس با پشتیبانی/ })).toHaveAttribute(
      'href',
      'tel:03153000000',
    );
    expect(screen.queryByRole('region', { name: 'سفارش جاری' })).toBeNull();
    expect(screen.getByText('برای ثبت و پیگیری تیکت وارد حساب خود شوید.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت جدید' }));
    expect(top().screen).toBe('login');
    login();
    finishAuth();
    expect(nav().stack.map((r) => r.screen)).toEqual(['home', 'support', 'newticket']);
    expect(await screen.findByRole('radiogroup', { name: 'موضوع' })).toBeInTheDocument();
    nav().back();
    expect(top().screen).toBe('support');
    expect(await screen.findByRole('list', { name: 'تیکت‌های من' })).toBeInTheDocument();
  });

  it('no phone → no call buttons, ticket instead; no hours → no hours row', async () => {
    login();
    info({
      phone: null,
      workingHours: null as never,
      isOpenNow: null as never,
      activeOrder: { id: 'o1', number: '10254', urgentCallUntil: '2999-01-01T00:00:00Z' },
    });
    go('support');
    await screen.findByRole('region', { name: 'سفارش جاری' });
    expect(screen.queryByRole('link', { name: /تماس/ })).toBeNull();
    expect(screen.queryByText('ساعت پاسخ‌گویی')).toBeNull();
    expect(screen.getByText(/تماس تلفنی فعلاً در دسترس نیست/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    expect(top().screen).toBe('newticket');
  });

  it('outside hours → next start time + ticket, no call', async () => {
    info({ isOpenNow: false, nextOpenAt: '2026-12-19T05:30:00.000Z' as never });
    go('support');
    expect(await screen.findByText(/خارج از ساعت پاسخ‌گویی/)).toHaveTextContent('شنبه ساعت ۰۹:۰۰');
    expect(screen.queryByRole('link', { name: /تماس/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'ثبت تیکت' })).toBeInTheDocument();
  });

  it('desktop: number + copy instead of a call button', async () => {
    const mm = vi.fn((q: string) => ({ matches: !q.includes('coarse') }));
    vi.stubGlobal('matchMedia', mm);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    info();
    go('support');
    await userEvent.click(await screen.findByRole('button', { name: 'کپی شماره‌ی پشتیبانی' }));
    expect(writeText).toHaveBeenCalledWith('03153000000');
    vi.unstubAllGlobals();
  });

  it('urgent call disappears at the server time', async () => {
    login();
    const until = new Date(Date.now() + 400).toISOString();
    info({ activeOrder: { id: 'o1', number: '10254', urgentCallUntil: until } });
    go('support');
    expect(await screen.findByRole('link', { name: 'تماس فوری' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'تماس فوری' })).toBeNull(), {
      timeout: 2000,
    });
    expect(screen.getByRole('button', { name: 'مشکل این سفارش' })).toBeInTheDocument();
  });

  it('tickets list error → inline retry', async () => {
    login();
    info();
    let fail = true;
    server.use(
      http.get('*/v1/support/tickets', () =>
        fail
          ? HttpResponse.json({ code: 'X', message: 'خطا' }, { status: 400 })
          : HttpResponse.json({ items: [] }),
      ),
    );
    go('support');
    const retry = await screen.findByRole('button', { name: /تلاش دوباره/ });
    fail = false;
    await userEvent.click(retry);
    expect(await screen.findByText('هنوز تیکتی ثبت نکرده‌اید.')).toBeInTheDocument();
  });
});

describe('new ticket (§3.3)', () => {
  it('from the order card: order-only reasons, order id sent with Idempotency-Key; back → support', async () => {
    login();
    info({ activeOrder: { id: 'o1', number: '10254', urgentCallUntil: null } });
    let body: Record<string, unknown> = {};
    let key: string | null = null;
    server.use(
      http.post('*/v1/support/tickets', async ({ request }) => {
        body = (await request.clone().json()) as Record<string, unknown>;
        key = request.headers.get('Idempotency-Key');
        return undefined;
      }),
    );
    go('support');
    await userEvent.click(await screen.findByRole('button', { name: 'مشکل این سفارش' }));
    expect(top()).toMatchObject({ screen: 'newticket', params: { orderId: 'o1', orderNumber: '10254' } });
    expect(await screen.findByText('این تیکت برای سفارش ۱۰۲۵۴ ثبت می‌شود.')).toBeInTheDocument();
    const group = screen.getByRole('radiogroup', { name: 'موضوع' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual([
      'درخواست لغو سفارش',
      'سفارش دیر رسید',
      'غذا کم یا اشتباه بود',
      'کیفیت غذا',
      'پرداخت و بازگشت وجه',
      'سایر',
    ]);
    const send = screen.getByRole('button', { name: 'ثبت تیکت' });
    await userEvent.type(screen.getByLabelText('پیام'), 'غذا سرد بود');
    expect(send).toBeDisabled(); // reason first
    await userEvent.click(within(group).getByRole('radio', { name: 'کیفیت غذا' }));
    await userEvent.click(send);
    await waitFor(() => expect(top().screen).toBe('ticket'));
    expect(body).toEqual({ reasonCode: 'quality', text: 'غذا سرد بود', attachmentIds: [], orderId: 'o1' });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText('غذا سرد بود')).toBeInTheDocument();
    expect(cur().getByText('ثبت شد')).toBeInTheDocument();
    nav().back();
    expect(top().screen).toBe('support');
  });

  it('from the menu: no order-only reasons; photo goes as an upload id (purpose=ticket)', async () => {
    login();
    info();
    const append = vi.spyOn(FormData.prototype, 'append');
    let body: Record<string, unknown> = {};
    server.use(
      // jsdom cannot read a multipart body inside a handler: the purpose field is checked on FormData.
      http.post('*/v1/uploads', () =>
        HttpResponse.json({ id: 'up9', url: 'https://cdn.example/up9' }, { status: 201 }),
      ),
      http.post('*/v1/support/tickets', async ({ request }) => {
        body = (await request.clone().json()) as Record<string, unknown>;
        return undefined;
      }),
    );
    go('newticket');
    const group = await screen.findByRole('radiogroup', { name: 'موضوع' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['پرداخت و بازگشت وجه', 'سایر']);
    await userEvent.click(within(group).getByRole('radio', { name: 'سایر' }));
    await userEvent.upload(
      screen.getByLabelText(/افزودن عکس/),
      new File([new Uint8Array(10)], 'a.png', { type: 'image/png' }),
    );
    await screen.findByRole('list', { name: 'عکس‌ها' });
    expect(append).toHaveBeenCalledWith('purpose', 'ticket');
    append.mockRestore();
    await userEvent.type(screen.getByLabelText('پیام'), 'سلام');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    await waitFor(() => expect(top().screen).toBe('ticket'));
    expect(body.orderId).toBeNull();
    expect(body.attachmentIds).toEqual([expect.stringMatching(/^up\d+$/)]);
  });

  it('cancel request (D-267): ready to send without picking a reason, the phone stays as the second way', async () => {
    login();
    info();
    let body: Record<string, unknown> = {};
    server.use(
      http.post('*/v1/support/tickets', async ({ request }) => {
        body = (await request.clone().json()) as Record<string, unknown>;
        return undefined;
      }),
    );
    go('newticket', { orderId: 'o1', orderNumber: '10254', topic: 'cancel' });
    const sendBtn = await screen.findByRole('button', { name: 'ثبت درخواست لغو' });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByLabelText('پیام')).toHaveValue('درخواست لغو این سفارش را دارم.');
    expect(screen.getByRole('link', { name: /^تماس با پشتیبانی/ })).toHaveAttribute(
      'href',
      'tel:03153000000',
    );
    await userEvent.click(sendBtn);
    await waitFor(() => expect(body).toMatchObject({ reasonCode: 'cancel_request', orderId: 'o1' }));
  });

  it('failed send keeps text and photos; «تلاش دوباره» reuses the same Idempotency-Key', async () => {
    login();
    info();
    const keys: (string | null)[] = [];
    let down = true;
    server.use(
      http.post('*/v1/uploads', () =>
        HttpResponse.json({ id: 'up8', url: 'https://cdn.example/up8' }, { status: 201 }),
      ),
      http.post('*/v1/support/tickets', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return down ? HttpResponse.error() : undefined;
      }),
    );
    go('newticket');
    const group = await screen.findByRole('radiogroup', { name: 'موضوع' });
    await userEvent.click(within(group).getByRole('radio', { name: 'سایر' }));
    await userEvent.upload(
      screen.getByLabelText(/افزودن عکس/),
      new File([new Uint8Array(10)], 'a.png', { type: 'image/png' }),
    );
    await screen.findByRole('list', { name: 'عکس‌ها' });
    await userEvent.type(screen.getByLabelText('پیام'), 'متن مهم');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('اتصال برقرار نشد');
    expect(screen.getByLabelText('پیام')).toHaveValue('متن مهم');
    expect(within(screen.getByRole('list', { name: 'عکس‌ها' })).getAllByRole('listitem')).toHaveLength(1);
    expect(top().screen).toBe('newticket');
    down = false;
    await userEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(top().screen).toBe('ticket'));
    expect(keys.length).toBeGreaterThanOrEqual(2);
    expect(new Set(keys).size).toBe(1);
  });

  it('server rule error (429) shows the server message and keeps the draft', async () => {
    login();
    info();
    server.use(
      http.post('*/v1/support/tickets', () =>
        HttpResponse.json(
          { code: 'RATE_LIMITED', message: 'درخواست‌های شما زیاد است', details: { retryAfterSec: 60 } },
          { status: 429 },
        ),
      ),
    );
    go('newticket');
    const group = await screen.findByRole('radiogroup', { name: 'موضوع' });
    await userEvent.click(within(group).getByRole('radio', { name: 'سایر' }));
    await userEvent.type(screen.getByLabelText('پیام'), 'سلام');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('درخواست‌های شما زیاد است');
    expect(screen.getByLabelText('پیام')).toHaveValue('سلام');
  });
});

describe('ticket thread (§3.3)', () => {
  it('shows status, order, refund code and the conversation; a reply after an answer → «در حال بررسی»', async () => {
    login();
    info();
    go('support');
    await userEvent.click(await screen.findByRole('button', { name: /تیکت ۵۰۱۲/ }));
    expect(top()).toMatchObject({ screen: 'ticket', params: { ticketId: 'tk-u2' } });
    expect(await screen.findByText('نوشابه‌ی سفارش نرسید.')).toBeInTheDocument();
    expect(cur().getByText(/به‌صورت کد تخفیف شخصی/)).toBeInTheDocument();
    expect(cur().getByText('پاسخ داده شد')).toBeInTheDocument();
    expect(cur().getByText('۱۰۱۹۸')).toBeInTheDocument();
    expect(cur().getByText(/REFUND-7Q2K/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('پاسخ شما'), 'ممنون، دریافت شد');
    await userEvent.click(screen.getByRole('button', { name: 'ارسال پیام' }));
    expect(await screen.findByText('ممنون، دریافت شد')).toBeInTheDocument();
    expect(cur().getByText('در حال بررسی')).toBeInTheDocument();
    expect(screen.getByLabelText('پاسخ شما')).toHaveValue('');
    nav().back();
    expect(top().screen).toBe('support');
  });

  it('a support answer notification opens that ticket', async () => {
    login();
    info();
    customerSupport.answer('tk-u1', 'بله، از فردا ساعت ۱۰.');
    server.use(
      http.get('*/v1/notifications', () =>
        HttpResponse.json({
          items: [
            {
              id: 'nt-t',
              title: 'پاسخ پشتیبانی به تیکت ۵۰۱۱',
              body: 'پاسخ تازه دارید',
              read: false,
              createdAt: '2026-12-18T10:00:00Z',
              target: { screen: 'ticket', id: 'tk-u1' },
            },
          ],
          nextCursor: null,
        }),
      ),
    );
    go('notifs');
    await userEvent.click(await screen.findByRole('button', { name: /پاسخ پشتیبانی به تیکت/ }));
    expect(top()).toMatchObject({ screen: 'ticket', params: { ticketId: 'tk-u1' } });
    expect(await screen.findByText('بله، از فردا ساعت ۱۰.')).toBeInTheDocument();
    nav().back();
    expect(top().screen).toBe('notifs');
  });

  it("someone else's ticket → full-page 404", async () => {
    login();
    info();
    go('ticket', { ticketId: 'tk-u-other' });
    await waitFor(() => expect(top()).toMatchObject({ screen: 'error', params: { kind: 'e404' } }));
    expect(screen.queryByText('تیکت کاربر دیگر')).toBeNull();
  });

  it('a guest opening a ticket goes to login first', async () => {
    const { openGuarded } = await import('@/auth/flow');
    render(<ScreenHost />);
    openGuarded('ticket', { ticketId: 'tk-u1' });
    expect(top().screen).toBe('login');
  });
});

describe('entry points', () => {
  it('track → «پشتیبانی این سفارش» → support with this order; no urgent call when the server says null', async () => {
    login();
    info();
    go('track', { orderId: 'o1' });
    await userEvent.click(await screen.findByRole('button', { name: 'پشتیبانی این سفارش' }));
    expect(top()).toMatchObject({ screen: 'support', params: { orderId: 'o1' } });
    const card = await screen.findByRole('region', { name: 'سفارش جاری' });
    expect(within(card).getByText('سفارش ۱۰۲۵۴')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'مشکل این سفارش' }));
    expect(top()).toMatchObject({ screen: 'newticket', params: { orderId: 'o1', orderNumber: '10254' } });
    nav().back();
    nav().back();
    expect(top().screen).toBe('track');
  });
});
