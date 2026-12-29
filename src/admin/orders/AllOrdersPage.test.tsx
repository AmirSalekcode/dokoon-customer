import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, resetAdminMock } from '../mocks/handlers';
import { BRAND } from '@/brand';

describe('all orders (mock API)', () => {
  let uninstall: () => void;
  let listHits: URLSearchParams[];
  let exportHits: URLSearchParams[];
  beforeEach(() => {
    listHits = [];
    exportHits = [];
    resetAdminMock();
    uninstall = installMockFetch([
      http.get('*/v1/admin/orders', ({ request }) => {
        listHits.push(new URL(request.url).searchParams);
        return undefined;
      }),
      http.get('*/v1/admin/exports/orders', ({ request }) => {
        exportHits.push(new URL(request.url).searchParams);
        return undefined;
      }),
      ...adminHandlers,
    ]);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });
  const open = async (url = '/orders') => {
    history.replaceState(null, '', url);
    render(<AdminApp />);
    return screen.findByRole('table');
  };
  const last = () => listHits[listHits.length - 1];

  it('lists orders with the method column and only masked phones', async () => {
    const table = await open();
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(5);
    expect(within(table).getByRole('columnheader', { name: 'روش تحویل' })).toBeInTheDocument();
    expect(within(rows[1]).getByText(`پیک ${BRAND.name}`)).toBeInTheDocument();
    expect(within(rows[3]).getByText('حضوری')).toBeInTheDocument();
    expect(table.textContent).toMatch(/\*\*\*/);
    expect(table.textContent).not.toMatch(/0913\d{7}/);
  });

  it('a delivery-method filter becomes fulfillmentType + deliveryProvider in the URL and the request', async () => {
    const user = userEvent.setup();
    await open();
    await user.selectOptions(screen.getByRole('combobox', { name: 'روش تحویل' }), 'RESTAURANT');
    expect(location.search).toBe('?method=RESTAURANT');
    await waitFor(() => expect(last().get('deliveryProvider')).toBe('RESTAURANT'));
    expect(last().get('fulfillmentType')).toBe('DELIVERY');
    await user.selectOptions(screen.getByRole('combobox', { name: 'روش تحویل' }), 'PICKUP');
    await waitFor(() => expect(last().get('fulfillmentType')).toBe('PICKUP'));
    expect(last().get('deliveryProvider')).toBeNull();
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    for (const r of rows) expect(within(r).getByText('حضوری')).toBeInTheDocument();
  });

  it('status, restaurant and date filters go to the server', async () => {
    await open('/orders?status=DELIVERED&restaurant=r1&from=2026-12-01&to=2026-12-20');
    await waitFor(() => expect(last().get('status')).toBe('DELIVERED'));
    expect(last().get('restaurantId')).toBe('r1');
    expect(last().get('from')).toBe('2026-12-01');
    expect(last().get('to')).toBe('2026-12-20');
  });

  it('a phone typed with Persian digits is normalized and sent to the server (the list stays masked)', async () => {
    const user = userEvent.setup();
    await open();
    await user.type(screen.getByRole('searchbox', { name: 'جست‌وجو' }), '۰۹۱۳۱۰۰۷۹۱۹');
    await waitFor(() => expect(last().get('q')).toBe('09131007919'));
    expect(location.search).toBe('?q=09131007919');
    const rows = await waitFor(() => {
      const r = within(screen.getByRole('table')).getAllByRole('row').slice(1);
      expect(r).toHaveLength(1);
      return r;
    });
    expect(rows[0].textContent).toMatch(/0913\*\*\*7919/);
  });

  it('«خروجی اکسل» exports with the current filters and search', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await open('/orders?method=LOGHMECHI&status=DELIVERED&q=2000');
    await user.click(screen.getByRole('button', { name: 'خروجی اکسل' }));
    expect(await screen.findByText('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.')).toBeInTheDocument();
    expect(exportHits).toHaveLength(1);
    const e = exportHits[0];
    expect(e.get('q')).toBe('2000');
    expect(e.get('filters[fulfillmentType]')).toBe('DELIVERY');
    expect(e.get('filters[deliveryProvider]')).toBe('LOGHMECHI');
    expect(e.get('filters[status]')).toBe('DELIVERED');
    expect(e.get('filters[method]')).toBeNull();
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('the menu opens it for a city admin too', async () => {
    document.cookie = 'dk_mock_admin=a2; Path=/';
    await open();
    expect(screen.getByRole('link', { name: 'همه‌ی سفارش‌ها' })).toBeInTheDocument();
  });
});
