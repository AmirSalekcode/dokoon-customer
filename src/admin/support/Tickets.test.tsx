import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';
import { mockTickets, supportMock } from '../mocks/support';

describe('support inbox (mock API)', () => {
  let uninstall: () => void;
  const open = async (url = '/tickets') => {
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

  it('lists the three roles in one inbox, the active-order ticket first with its badge', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'تیکت‌ها' });
    const rows = await within(table).findAllByRole('row');
    expect(within(rows[1]).getByText('T-101')).toBeInTheDocument(); // server order: ACTIVE_ORDER first
    expect(within(rows[1]).getByText('سفارش در جریان')).toBeInTheDocument();
    expect(within(table).getAllByText('مشتری', { selector: 'td' })).toHaveLength(2);
    expect(within(table).getByText('رستوران', { selector: 'td' })).toBeInTheDocument();
    expect(within(table).queryByText('T-104')).toBeNull(); // archived hidden
  });

  it('an unanswered cancel request is above every other ticket until support answers it', async () => {
    const [late] = mockTickets();
    const cancel = {
      ...structuredClone(late),
      id: 't9',
      number: 'T-109',
      reasonCode: 'cancel_request',
      reasonLabel: 'درخواست لغو سفارش',
      updatedAt: '2026-12-19T08:00:00Z', // older than the other active-order ticket
    };
    mockTickets().push(cancel);
    await open();
    const table = await screen.findByRole('table', { name: 'تیکت‌ها' });
    const first = async () => (await within(table).findAllByRole('row'))[1];
    expect(within(await first()).getByText('T-109')).toBeInTheDocument();
    expect(within(await first()).getByText('درخواست لغو سفارش')).toBeInTheDocument();

    cleanup();
    cancel.status = 'ANSWERED';
    await open();
    const answered = await screen.findByRole('table', { name: 'تیکت‌ها' });
    expect(within((await within(answered).findAllByRole('row'))[1]).getByText('T-101')).toBeInTheDocument();
  });

  it('role, status, reason and the order-number search become query params', async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByRole('table', { name: 'تیکت‌ها' });
    await user.selectOptions(screen.getByLabelText('نقش'), 'CUSTOMER');
    await user.selectOptions(screen.getByLabelText('وضعیت'), 'IN_REVIEW');
    await user.selectOptions(await screen.findByLabelText('دلیل'), 'payment');
    await waitFor(() => expect(supportMock.lastQuery).toContain('role=CUSTOMER'));
    expect(supportMock.lastQuery).toContain('status=IN_REVIEW');
    expect(supportMock.lastQuery).toContain('reasonCode=payment');
    expect(await screen.findByText('T-103')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('وضعیت'), '');
    await user.selectOptions(screen.getByLabelText('دلیل'), '');
    await user.type(screen.getByLabelText('شماره‌ی تیکت یا سفارش'), '۱۰۴۲');
    await waitFor(() => expect(supportMock.lastQuery).toContain('q=1042'));
    const table = await screen.findByRole('table', { name: 'تیکت‌ها' });
    await waitFor(() => expect(within(table).queryByText('T-103')).toBeNull());
    expect(within(table).getByText('T-101')).toBeInTheDocument();
  });

  it('opening a ticket moves «ثبت شد» to «در حال بررسی» and shows the order panel with method and payment', async () => {
    await open('/ticket?id=t1');
    const panel = await screen.findByRole('complementary', { name: 'سفارش مرتبط' });
    expect(within(panel).getByText(/پیک رستوران/)).toBeInTheDocument();
    expect(within(panel).getByText(/نقدی/)).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'رفتن به سفارش و بازپرداخت' })).toHaveAttribute(
      'href',
      '/order?id=o1042',
    );
    expect(await screen.findByText('در حال بررسی')).toBeInTheDocument();
    expect(mockTickets()[0].status).toBe('IN_REVIEW');
  });

  it('a message with HTML renders literally, photos only from safe URLs', async () => {
    await open('/ticket?id=t3');
    const thread = await screen.findByRole('list', { name: 'گفتگو' });
    expect(within(thread).getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(thread.querySelectorAll('img[src="x"]')).toHaveLength(0);
    expect(within(thread).getByRole('img', { name: 'عکس پیوست' })).toHaveAttribute(
      'src',
      'https://cdn.dokoon.example/tickets/a1.jpg',
    );
  });

  it('reply: empty is refused; a real reply sets «پاسخ داده شد» and is audited', async () => {
    const user = userEvent.setup();
    await open('/ticket?id=t1');
    await user.click(await screen.findByRole('button', { name: 'ارسال پاسخ' }));
    expect(await screen.findByText(/متن پاسخ را بنویسید/)).toBeInTheDocument();
    expect(mockTickets()[0].messages).toHaveLength(1);
    await user.type(screen.getByLabelText('پاسخ به کاربر'), 'بررسی شد؛ مبلغ برمی‌گردد.');
    await user.click(screen.getByRole('button', { name: 'ارسال پاسخ' }));
    await waitFor(() => expect(mockTickets()[0].status).toBe('ANSWERED'));
    expect(await screen.findByText('بررسی شد؛ مبلغ برمی‌گردد.')).toBeInTheDocument();
    expect(mockAudit()[0]).toMatchObject({ action: 'TICKET_REPLIED' });
  });

  it('archive hides the ticket from the default list', async () => {
    const user = userEvent.setup();
    await open('/ticket?id=t2');
    await user.click(await screen.findByRole('button', { name: 'بایگانی' }));
    await waitFor(() => expect(mockTickets()[1].archived).toBe(true));
  });
});
