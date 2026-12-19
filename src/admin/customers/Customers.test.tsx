import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import {
  adminHandlers,
  customerSearch,
  DEMO_PASSWORD,
  mockAudit,
  mockCustomers,
  resetAdminMock,
} from '../mocks/handlers';

const REASON = 'سوءاستفاده‌ی مکرر از کد تخفیف';

describe('admin customers (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    signIn('a1');
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('phones are masked; a full number typed with Persian digits is normalized before it is sent', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/customers');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('0913***4567')).toBeInTheDocument();
    expect(within(table).queryByText(/09131234567/)).toBeNull();
    await user.type(screen.getByRole('searchbox'), '۰۹۱۳ ۱۲۳-۴۵۶۷');
    await waitFor(() => expect(within(screen.getByRole('table')).queryByText('حسین رضایی')).toBeNull());
    expect(customerSearch.last).toBe('09131234567');
    expect(within(screen.getByRole('table')).getByText('زهرا محمدی')).toBeInTheDocument();
  });

  it('a city admin only sees its own city', async () => {
    signIn('a2');
    history.replaceState(null, '', '/customers');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('زهرا محمدی')).toBeInTheDocument();
    expect(within(table).queryByText('سعید نوری')).toBeNull();
  });

  it('blocking needs a reason and the password, then blocks and audits', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/customers');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'مسدود کردن زهرا محمدی' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'مسدود کردن' }));
    expect(await within(dialog).findByText(/دلیل را دست‌کم/)).toBeInTheDocument();
    expect(mockCustomers()[0].status).toBe('ACTIVE');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'مسدود کردن' }));
    await waitFor(() => expect(mockCustomers()[0].status).toBe('BLOCKED'));
    expect(mockAudit()[0]).toMatchObject({ action: 'CUSTOMER_BLOCKED', reason: REASON });
  });

  it('profile shows the masked phone and recent orders, and has no gift credit', async () => {
    history.replaceState(null, '', '/customer?id=u1');
    render(<AdminApp />);
    await screen.findByRole('heading', { level: 2, name: 'زهرا محمدی' });
    expect(screen.getByText('0913***4567')).toBeInTheDocument();
    const orders = within(screen.getByRole('list', { name: 'سفارش‌های اخیر' }));
    expect(orders.getAllByRole('listitem')).toHaveLength(2);
    expect(orders.getByText(/پیتزا ناپل/)).toBeInTheDocument();
    expect(screen.queryByText(/اعتبار هدیه/)).toBeNull();
  });

  it("a city admin cannot open another city's customer", async () => {
    signIn('a2');
    history.replaceState(null, '', '/customer?id=u4');
    render(<AdminApp />);
    expect(await screen.findByText(/پیدا نشد یا به آن دسترسی ندارید/)).toBeInTheDocument();
  });
});
