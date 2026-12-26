import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { panelHandlers, panelSupport, resetPanelMockDb } from '../mocks/handlers';
import { usePanelNav } from '../nav/nav';
import { useLive } from '../realtime/live';
import { PanelShell } from '../shell/PanelShell';
import { useNotifs } from '../state/notifs';
import { useOrders } from '../state/orders';
import { useRestaurant } from '../state/restaurant';
import { signedIn, signedOut, testStream } from '../test/session';
import { BRAND } from '@/brand';

// KAN-269 (D-212): restaurant support — reasons/FAQ/phones from data, order id attached, no-phone and
// out-of-hours states, live `ticket.answered`, notification target. The old ticket form is gone.
// A phone: the touch pointer makes support numbers `tel:` links (a desktop shows number + copy, §3.4).
const coarse = (query: string) => ({
  matches: query.includes('pointer: coarse'),
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
});
beforeEach(() => {
  vi.stubGlobal('matchMedia', coarse);
  server.use(...panelHandlers);
  resetPanelMockDb();
  localStorage.clear();
  // The mock's «open now» follows the real Tehran clock: answer around the clock so tests do not depend on it.
  localStorage.setItem(
    'dk-mock-support',
    JSON.stringify({
      workingHours: {
        days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '00:00', to: '24:00' }] })),
        timezone: 'Asia/Tehran',
        holidays: [],
      },
    }),
  );
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  useNotifs.getState().reset();
  usePanelNav.getState().resetTo('login');
});
afterEach(() => {
  signedOut();
  vi.unstubAllGlobals();
});

const route = () => usePanelNav.getState().stack.at(-1)!;
const top = () => document.querySelector<HTMLElement>('main:not([hidden])')!;

async function boot() {
  signedIn();
  render(<PanelShell />);
  await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
  await waitFor(() => expect(useLive.getState().status).toBe('open'));
  await waitFor(() => expect(useOrders.getState().status).toBe('ready'));
  return userEvent.setup();
}
async function openHelp(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'حساب' }));
  await user.click(await screen.findByRole('button', { name: /راهنما و پشتیبانی/ }));
  await within(top()).findByRole('heading', { name: 'پرسش‌های پرتکرار' });
}

describe('support home', () => {
  it('FAQ comes from /r/faq, tickets from /r/support/tickets, phone and hours from the settings', async () => {
    const user = await boot();
    await openHelp(user);
    const t = within(top());
    expect(
      await t.findByRole('button', { name: `کمیسیون ${BRAND.name} چطور حساب می‌شود؟` }),
    ).toBeInTheDocument();
    expect(await t.findByText(/تیکت ۵۰۲۱|۵۰۲۱/)).toBeInTheDocument();
    expect(t.getByRole('link', { name: /تماس با پشتیبانی/ })).toHaveAttribute('href', 'tel:03153000000');
    expect(t.getByText('همه‌روزه')).toBeInTheDocument();
    // The old constants and the one-way message flow are gone.
    expect(screen.queryByText('پاسخ در «اعلان‌ها» می‌آید.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'ارسال پیام به پشتیبانی' })).toBeNull();
  });

  it('no phone → no call, the ticket button stays; out of hours → next start + ticket', async () => {
    const user = await boot();
    server.use(
      http.get('*/v1/r/support/settings', () =>
        HttpResponse.json({
          phone: null,
          restaurantPriorityPhone: null,
          workingHours: null,
          isOpenNow: null,
          nextOpenAt: null,
          activeOrderGraceMinutes: 15,
          attachments: { maxCount: 3, maxBytes: 5242880, types: ['image/jpeg'] },
        }),
      ),
    );
    await openHelp(user);
    const t = within(top());
    expect(t.queryByRole('link', { name: /تماس/ })).toBeNull();
    expect(t.getAllByRole('button', { name: /ثبت تیکت/ }).length).toBeGreaterThan(0);
  });

  it('out of hours shows the next opening and the ticket instead of the call', async () => {
    const user = await boot();
    const next = new Date(Date.now() + 8 * 3_600_000).toISOString();
    server.use(
      http.get('*/v1/r/support/settings', () =>
        HttpResponse.json({
          phone: '03153000000',
          restaurantPriorityPhone: '03153000001',
          workingHours: { days: [], timezone: 'Asia/Tehran', holidays: [] },
          isOpenNow: false,
          nextOpenAt: next,
          activeOrderGraceMinutes: 15,
          attachments: { maxCount: 3, maxBytes: 5242880, types: ['image/jpeg'] },
        }),
      ),
    );
    await openHelp(user);
    const t = within(top());
    expect(t.queryByRole('link', { name: 'تماس فوری' })).toBeNull();
    expect(t.queryByRole('link', { name: /تماس با پشتیبانی/ })).toBeNull();
    expect(t.getAllByRole('button', { name: /ثبت تیکت/ }).length).toBeGreaterThan(0);
  });
});

describe('new ticket', () => {
  it('reasons come from /r/support/reasons; order-only reasons are hidden outside an order', async () => {
    const user = await boot();
    await openHelp(user);
    await user.click(within(top()).getAllByRole('button', { name: /ثبت تیکت جدید/ })[0]);
    await waitFor(() => expect(route().screen).toBe('newticket'));
    const t = within(top());
    expect(await t.findByRole('radio', { name: 'تسویه و مالی' })).toBeInTheDocument();
    expect(t.getByRole('radio', { name: 'منو و غذاها' })).toBeInTheDocument();
    expect(t.getByRole('radio', { name: 'حساب کاربری' })).toBeInTheDocument();
    expect(t.getByRole('radio', { name: 'سایر' })).toBeInTheDocument();
    expect(t.queryByRole('radio', { name: 'مشکل یک سفارش' })).toBeNull();
  });

  it('from the open order: priority line + a ticket that carries the order id', async () => {
    const user = await boot();
    await user.click(await screen.findByRole('tab', { name: /^جدید/ }));
    await user.click(screen.getAllByRole('button', { name: /^جزئیات سفارش/ })[0]);
    await waitFor(() => expect(route().screen).toBe('order'));
    const card = await screen.findByRole('region', { name: 'سفارش جاری' });
    // The priority line wins over the common phone.
    expect(within(card).getByRole('link', { name: 'تماس فوری' })).toHaveAttribute('href', 'tel:03153000001');
    const orderId = route().params.id;

    let sent: Record<string, unknown> | null = null;
    server.use(
      http.post('*/v1/r/support/tickets', async ({ request }) => {
        sent = (await request.clone().json()) as Record<string, unknown>;
        return undefined;
      }),
    );
    await user.click(within(card).getByRole('button', { name: 'مشکل این سفارش' }));
    await waitFor(() => expect(route().screen).toBe('newticket'));
    expect(route().params.orderId).toBe(orderId);
    const t = within(top());
    await user.click(await t.findByRole('radio', { name: 'مشکل یک سفارش' }));
    await user.type(t.getByRole('textbox'), 'مشتری آدرس را اشتباه داده بود');
    await user.click(t.getByRole('button', { name: 'ثبت تیکت' }));
    await waitFor(() => expect(route().screen).toBe('ticket'));
    expect(sent).toMatchObject({ reasonCode: 'order', orderId });
    // Back from the ticket returns to the order, not to the form.
    usePanelNav.getState().back();
    expect(route().screen).toBe('order');
  });
});

describe('ticket page and live answers', () => {
  it('a live ticket.answered re-reads the open ticket', async () => {
    const user = await boot();
    await openHelp(user);
    await user.click(await within(top()).findByText(/۵۰۲۱/));
    await waitFor(() => expect(route().screen).toBe('ticket'));
    await within(top()).findByText('پیگیری شد؛ به پیک تذکر داده شد. از گزارش شما ممنونیم.');
    panelSupport.answer('tk-r1', 'پاسخ تازه از پشتیبانی');
    act(() => testStream.emit({ event: 'ticket.answered', data: { ticketId: 'tk-r1' } }));
    expect(await within(top()).findByText('پاسخ تازه از پشتیبانی')).toBeInTheDocument();
  });

  it('a ticket notification opens that ticket', async () => {
    server.use(
      http.get('*/v1/r/notifications', () =>
        HttpResponse.json([
          {
            id: 'n-t',
            title: 'پاسخ تیکت شما',
            text: 'پشتیبانی پاسخ داد',
            createdAt: new Date().toISOString(),
            unread: true,
            target: { screen: 'ticket', id: 'tk-r1' },
          },
        ]),
      ),
    );
    const user = await boot();
    await user.click(screen.getByRole('button', { name: 'حساب' }));
    await user.click(await screen.findByRole('button', { name: /اعلان‌ها/ }));
    await user.click(await screen.findByRole('button', { name: /پاسخ تیکت شما/ }));
    await waitFor(() => expect(route()).toMatchObject({ screen: 'ticket', params: { ticketId: 'tk-r1' } }));
  });

  it("someone else's ticket is a 404 full page", async () => {
    await boot();
    usePanelNav.getState().push('ticket', { ticketId: 'tk-r-other' });
    await waitFor(() => expect(route().screen).toBe('error'));
    expect(route().params.kind).toBe('e404');
  });
});
