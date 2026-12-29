import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import type { SocketLike } from '@/lib/socket';
import { AdminApp } from '../AdminApp';
import { pickCity } from '../auth/access';
import { useAdminSession } from '../auth/session';
import { adminHandlers, resetAdminMock } from '../mocks/handlers';
import { liveOrdersFor } from '../mocks/orders';
import { POLL_MS, setLiveSocketFactory } from './liveFeed';
import { BRAND } from '@/brand';

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  readyState = 0;
  private ls = new Map<string, ((e: Event) => void)[]>();
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  addEventListener(t: string, l: (e: Event) => void) {
    this.ls.set(t, [...(this.ls.get(t) ?? []), l]);
  }
  removeEventListener() {}
  send() {}
  close() {
    this.readyState = 3;
  }
  emit(t: string, e: object = {}) {
    (this.ls.get(t) ?? []).forEach((l) => l(e as Event));
  }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1];

describe('live orders page (mock API)', () => {
  let uninstall: () => void;
  let listHits: string[];
  const install = () => {
    uninstall?.();
    uninstall = installMockFetch([
      http.get('*/v1/admin/orders/live', ({ request }) => {
        listHits.push(new URL(request.url).search);
        return undefined;
      }),
      ...adminHandlers,
    ]);
  };
  beforeEach(() => {
    FakeSocket.all = [];
    listHits = [];
    setLiveSocketFactory((url) => new FakeSocket(url));
    resetAdminMock();
    install();
    pickCity(null);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
    history.replaceState(null, '', '/live');
  });
  afterEach(() => {
    uninstall();
    vi.useRealTimers();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('shows stuck orders first with cause, owner, elapsed/limit, attempts and the method on every card', async () => {
    render(<AdminApp />);
    const list = await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(8);
    expect(within(cards[0]).getByText('#۱۰۴۳')).toBeInTheDocument(); // most overdue first
    const first = cards.find((c) => within(c).queryByText('#۱۰۴۱'))!;
    expect(within(first).getByText('نتیجه‌ی پرداخت از درگاه مشخص نیست')).toBeInTheDocument();
    expect(within(first).getByText('مسئول: درگاه / سیستم')).toBeInTheDocument();
    expect(
      within(first).getByText(
        (_, el) => el?.tagName === 'SPAN' && /^[۸۹] دقیقه از سقف ۵ دقیقه$/.test(el.textContent ?? ''),
      ),
    ).toBeInTheDocument();
    expect(within(first).getByText('تعداد تلاش: ۱')).toBeInTheDocument();
    for (const c of cards)
      expect(within(c).getByText(new RegExp(`^(پیک ${BRAND.name}|پیک رستوران|حضوری)$`))).toBeInTheDocument();
    expect(screen.getByText(/سقف زمان: پرداخت نامشخص ۵ دقیقه/)).toBeInTheDocument();
  });

  it('«پیک پیدا نشد» comes from dispatch.state; a searching order is not stuck (D-245)', async () => {
    render(<AdminApp />);
    const list = await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    const card = (n: string) =>
      within(list)
        .getAllByRole('listitem')
        .find((c) => within(c).queryByText(`#${n}`))!;
    expect(within(card('۱۰۴۳')).getByText(/جست‌وجوی موجی پایان یافت/)).toBeInTheDocument();
    expect(within(card('۱۰۴۳')).getByText(/مشتری منتظر ماند/)).toBeInTheDocument();
    const searching = card('۱۰۴۷');
    expect(within(searching).getByText('در حال آماده‌سازی، در حال جست‌وجوی پیک')).toBeInTheDocument();
    expect(within(searching).queryByText('پیک پیدا نشد')).toBeNull();
  });

  it('«تعیین پیک» exists only on the LOGHMECHI card; the restaurant-courier card says «تماس با رستوران»', async () => {
    render(<AdminApp />);
    const list = await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    const card = (n: string) =>
      within(list)
        .getAllByRole('listitem')
        .find((c) => within(c).queryByText(`#${n}`))!;
    expect(within(card('۱۰۴۳')).getByRole('link', { name: /^تعیین پیک/ })).toBeInTheDocument();
    expect(within(card('۱۰۴۳')).getByText('پیک پیدا نشد')).toBeInTheDocument();
    const own = card('۱۰۴۴');
    expect(within(own).queryByText('پیک پیدا نشد')).toBeNull();
    expect(within(own).queryByRole('link', { name: /^تعیین پیک/ })).toBeNull();
    expect(within(own).getByRole('link', { name: /^تماس با رستوران/ })).toBeInTheDocument();
    const pickup = card('۱۰۴۵');
    expect(within(pickup).getByText('آماده‌ی تحویل به مشتری')).toBeInTheDocument();
    expect(within(pickup).queryByText(/در مسیر|پیک پیدا/)).toBeNull();
  });

  it('the filter chips live in the URL and narrow the list', async () => {
    const user = userEvent.setup();
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    await user.click(screen.getByRole('button', { name: 'بدون پیک' }));
    expect(location.search).toBe('?live=cour');
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'سفارش‌های در جریان' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    );
  });

  it('applies socket events: a new order appears, a removed one goes', async () => {
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    const s = last();
    act(() => s.emit('open'));
    expect(await screen.findByText('زنده')).toBeInTheDocument();
    const fresh = { ...liveOrdersFor(null).items[6], id: 'o99', number: '2000' };
    act(() => s.emit('message', { data: JSON.stringify({ type: 'order', order: fresh }) }));
    expect(await screen.findByText('#۲۰۰۰')).toBeInTheDocument();
    act(() => s.emit('message', { data: JSON.stringify({ type: 'removed', id: 'o99' }) }));
    await waitFor(() => expect(screen.queryByText('#۲۰۰۰')).toBeNull());
    act(() => s.emit('message', { data: 'not json' }));
    expect(screen.getByRole('list', { name: 'سفارش‌های در جریان' })).toBeInTheDocument();
  });

  it('polls while the socket is down and stops when it is back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    const before = listHits.length;
    act(() => last().emit('close', { code: 1006 }));
    expect(await screen.findByText(/اتصال زنده قطع است/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS + 100);
    });
    expect(listHits.length).toBeGreaterThan(before);
    // a reconnect (after backoff) stops the polling
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    act(() => last().emit('open'));
    const afterOpen = listHits.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    });
    expect(listHits.length - afterOpen).toBeLessThanOrEqual(1);
  });

  it('a city change resubscribes the socket and refetches for that city', async () => {
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'سفارش‌های در جریان' });
    expect(last().url).not.toContain('cityId');
    const sockets = FakeSocket.all.length;
    act(() => pickCity('nain'));
    await waitFor(() => expect(FakeSocket.all.length).toBeGreaterThan(sockets));
    expect(last().url).toContain('cityId=nain');
    await waitFor(() => expect(listHits.some((h) => h.includes('cityId=nain'))).toBe(true));
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'سفارش‌های در جریان' })).getAllByRole('listitem'),
      ).toHaveLength(3),
    );
  });

  it('shows an error with retry when the first load fails', async () => {
    uninstall();
    uninstall = installMockFetch([
      http.get('*/v1/admin/orders/live', () =>
        HttpResponse.json({ code: 'X', message: 'x' }, { status: 500 }),
      ),
      ...adminHandlers,
    ]);
    render(<AdminApp />);
    expect(await screen.findByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument();
  });
});
