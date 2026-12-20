import { act, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { pickCity } from '../auth/access';
import { useAdminSession } from '../auth/session';
import { adminHandlers, resetAdminMock } from '../mocks/handlers';
import { DASHBOARD_REFRESH_MS } from './useDashboard';

describe('dashboard (mock API)', () => {
  let uninstall: () => void;
  let hits: string[];
  const install = (extra: Parameters<typeof installMockFetch>[0] = []) => {
    uninstall?.();
    uninstall = installMockFetch([
      http.get('*/v1/admin/dashboard', ({ request }) => {
        hits.push(new URL(request.url).search);
        return undefined;
      }),
      ...extra,
      ...adminHandlers,
    ]);
  };
  beforeEach(() => {
    hits = [];
    resetAdminMock();
    install();
    pickCity(null);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
    history.replaceState(null, '', '/');
  });
  afterEach(() => {
    uninstall();
    vi.useRealTimers();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('renders the tiles, the alerts and the hour bars from the server data', async () => {
    render(<AdminApp />);
    const tiles = await screen.findByRole('list', { name: 'آمار امروز' });
    expect(within(tiles).getByText('۱۰۲')).toBeInTheDocument();
    expect(within(tiles).getByText('۱۲٬۷۵۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(tiles).getByText('۱۸ از ۲۷')).toBeInTheDocument();
    expect(within(tiles).getByText('۱۲ از ۲۱')).toBeInTheDocument();
    expect(screen.getByText('۳ پرداخت نامشخص یا کسرشده')).toBeInTheDocument();
    expect(screen.getByText('رستوران سنتی شهرضا')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'سفارش‌های امروز به تفکیک ساعت' }),
    ).toBeInTheDocument();
  });

  it('an alert links to its screen only when that screen exists; the rest are plain text', async () => {
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'آمار امروز' });
    // Tickets and payments are built screens, so their alerts link.
    expect(screen.getByText('۵ شکایت جدید').closest('a')).toHaveAttribute('href', '/tickets');
    expect(screen.getByText('۳ پرداخت نامشخص یا کسرشده').closest('a')).toHaveAttribute(
      'href',
      '/payments?pays=act',
    );
  });

  it('a city admin does not get the super-only alert', async () => {
    document.cookie = 'dk_mock_admin=a2; Path=/';
    render(<AdminApp />);
    await screen.findByRole('list', { name: 'آمار امروز' });
    expect(screen.queryByText('۱ درخواست تغییر شبا')).toBeNull();
    expect(hits).toEqual(['']);
  });

  it('a city change refetches with that city', async () => {
    render(<AdminApp />);
    await screen.findByText('۱۰۲');
    expect(hits).toEqual(['']);
    act(() => pickCity('shahreza'));
    expect(await screen.findByText('۳۴')).toBeInTheDocument();
    expect(hits).toEqual(['', '?cityId=shahreza']);
  });

  it('refreshes every 60 s while visible, not while hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<AdminApp />);
    await screen.findByText('۱۰۲');
    await vi.advanceTimersByTimeAsync(DASHBOARD_REFRESH_MS);
    await waitFor(() => expect(hits).toHaveLength(2));

    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await vi.advanceTimersByTimeAsync(DASHBOARD_REFRESH_MS * 3);
    expect(hits).toHaveLength(2);

    state.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(hits).toHaveLength(3));
    state.mockRestore();
  });

  it('a failed refresh keeps the last numbers and says they are old', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<AdminApp />);
    await screen.findByText('۱۰۲');
    install([
      http.get('*/v1/admin/dashboard', () => HttpResponse.json({ code: 'X', message: 'x' }, { status: 400 })),
    ]);
    await vi.advanceTimersByTimeAsync(DASHBOARD_REFRESH_MS);
    expect(await screen.findByText(/اعداد زیر قدیمی است/)).toBeInTheDocument();
    expect(screen.getByText('۱۰۲')).toBeInTheDocument();
  });

  it('a first failure shows the error state with a retry that works', async () => {
    install([
      http.get(
        '*/v1/admin/dashboard',
        () => HttpResponse.json({ code: 'X', message: 'x' }, { status: 400 }),
        {
          once: true,
        },
      ),
    ]);
    render(<AdminApp />);
    const retry = await screen.findByRole('button', { name: /تلاش دوباره/ });
    retry.click();
    expect(await screen.findByText('۱۰۲')).toBeInTheDocument();
  });
});
