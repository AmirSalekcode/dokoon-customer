import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';
import { inquiryMock, mockPayments } from '../mocks/payments';

describe('payments (mock API)', () => {
  let uninstall: () => void;
  const open = async (url: string) => {
    history.replaceState(null, '', url);
    render(<AdminApp />);
  };
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('lists payments with the masked card, bank and a state badge', async () => {
    await open('/payments');
    const table = await screen.findByRole('table', { name: 'پرداخت‌ها' });
    expect(await within(table).findAllByText('6219 86•• •••• 1102')).not.toHaveLength(0);
    expect(within(table).getAllByText('تأیید و ثبت شد').length).toBeGreaterThan(0);
    expect(within(table).getByText('نقدی')).toBeInTheDocument();
    expect(within(table).getByText('در انتظار نتیجه‌ی درگاه')).toBeInTheDocument();
    expect(table.textContent).not.toMatch(/\d{13,}/);
  });

  it('the dashboard filter ?pays=act shows only payments that need an action', async () => {
    await open('/payments?pays=act');
    const table = await screen.findByRole('table', { name: 'پرداخت‌ها' });
    await within(table).findByText('در انتظار نتیجه‌ی درگاه');
    expect(within(table).queryByText('ناموفق، پولی کسر نشد')).toBeNull();
    expect(within(table).queryByText('به کارت مشتری برگشت')).toBeNull();
  });

  it('detail shows card, gateway reference, and that the order went out only after verify', async () => {
    await open('/payment?id=P-1042');
    expect(await screen.findByRole('heading', { name: /P-1042/ })).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'کارت پرداخت‌کننده' });
    expect(within(card).getByText('6219 86•• •••• 1102')).toBeInTheDocument();
    expect(within(card).getByText('فقط همین کارت')).toBeInTheDocument();
    expect(screen.getByText(/سفارش بعد از تأیید پرداخت/)).toBeInTheDocument();
    expect(screen.getByText('ZB-884102')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'استعلام از درگاه' })).toBeNull();
  });

  it('a pending payment: the order has not reached the restaurant, and inquiry runs once at a time', async () => {
    const user = userEvent.setup();
    inquiryMock.delayMs = 80;
    await open('/payment?id=P-1041');
    expect(await screen.findByText(/تا آن زمان نرفته است/)).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'استعلام از درگاه' });
    await user.click(btn);
    expect(screen.getByRole('button', { name: 'در حال استعلام…' })).toBeDisabled();
    expect(await screen.findByText(/درگاه هنوز پاسخ نداده/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'استعلام از درگاه' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'استعلام از درگاه' }));
    expect(await screen.findByText(/سفارش بعد از تأیید پرداخت/)).toBeInTheDocument();
    expect(screen.getByText('تأیید و ثبت شد', { selector: 'span' })).toBeInTheDocument();
    expect(inquiryMock.calls).toBe(2);
    expect(mockPayments().find((p) => p.id === 'P-1041')?.state).toBe('SUCCESS');
    expect(mockAudit()[0]).toMatchObject({ action: 'PAYMENT_INQUIRY' });
    expect(screen.queryByRole('button', { name: 'استعلام از درگاه' })).toBeNull();
  });

  it('a city admin cannot open another city’s payment (404 page)', async () => {
    document.cookie = 'dk_mock_admin=a2; Path=/';
    await open('/payment?id=P-3001');
    expect(await screen.findByText(/پیدا نشد یا به آن دسترسی ندارید/)).toBeInTheDocument();
  });
});
