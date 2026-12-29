import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { mockSupportSettings, supportMock } from '../mocks/support';
import { BRAND } from '@/brand';

const REASON = `هماهنگی با تیم پشتیبانی ${BRAND.name}`;

describe('support settings (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/support-settings');
    render(<AdminApp />);
    return screen.findByLabelText('تلفن پشتیبانی');
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>) => {
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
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

  it('shows the server values, the empty-field helpers and the city override', async () => {
    const phone = await open();
    expect(phone).toHaveValue('۰۳۱۱۲۳۴۵۶۷۸');
    expect(screen.getAllByText(/اگر خالی باشد، دکمه‌ی تماس در اپ‌ها پنهان می‌شود/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('خط اولویت‌دار رستوران')).toHaveValue('');
    expect(screen.getByText(/اگر همه‌ی روزها و تعطیلات خالی باشد/)).toBeInTheDocument();
    expect(screen.getByText(/شهرضا:/)).toBeInTheDocument();
    expect(screen.getByLabelText(/مهلت «تماس فوری»/)).toHaveValue('۱۵');
  });

  it('reasons are grouped per role, a disabled reason is still listed', async () => {
    await open();
    expect(screen.getByRole('group', { name: /دلیل‌های تیکت — مشتری/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /دلیل‌های تیکت — رستوران/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /دلیل‌های تیکت — پیک/ })).toBeInTheDocument();
    const customer = screen.getByRole('group', { name: /دلیل‌های تیکت — مشتری/ });
    expect(within(customer).getByDisplayValue('دلیل قدیمی')).toBeInTheDocument();
  });

  it('refuses a bad phone and sends nothing', async () => {
    const user = userEvent.setup();
    const phone = await open();
    await user.clear(phone);
    await user.type(phone, '123');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    expect(await screen.findByText(/شماره را با کد شهر/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(supportMock.lastPut).toBeNull();
  });

  it('saves empty phone and empty hours as null, through reason + password, with an Idempotency-Key and an audit entry', async () => {
    const user = userEvent.setup();
    const phone = await open();
    await user.clear(phone);
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await confirm(user);
    await waitFor(() => expect(supportMock.lastPut).not.toBeNull());
    expect(supportMock.lastPut).toMatchObject({
      phone: null,
      restaurantPriorityPhone: null,
      workingHours: null,
    });
    expect(supportMock.lastKey).not.toBe('');
    expect(mockSupportSettings().phone).toBeNull();
    expect(mockAudit()[0]).toMatchObject({ action: 'SUPPORT_SETTINGS_CHANGED', reason: REASON });
  });

  it('adds a reason for the restaurant role and sends it grouped under that role; old codes stay read-only', async () => {
    const user = userEvent.setup();
    await open();
    const rest = screen.getByRole('group', { name: /دلیل‌های تیکت — رستوران/ });
    expect(within(rest).getByLabelText(/شناسه \(رستوران ۱\)/)).toHaveAttribute('readonly');
    await user.click(within(rest).getByRole('button', { name: 'دلیل تازه برای رستوران' }));
    await user.type(within(rest).getByLabelText(/شناسه \(رستوران ۳\)/), 'tech');
    await user.type(within(rest).getByLabelText(/عنوان \(رستوران ۳\)/), 'مشکل فنی');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await confirm(user);
    await waitFor(() => expect(mockSupportSettings().reasons.RESTAURANT ?? []).toHaveLength(3));
    expect(mockSupportSettings().reasons.RESTAURANT?.[2]).toMatchObject({
      code: 'tech',
      label: 'مشکل فنی',
      active: true,
    });
    expect(mockSupportSettings().reasons.CUSTOMER?.find((r) => r.code === 'old')?.active).toBe(false);
  });

  it('a reject reason has a fault (D-251) that is saved with the settings', async () => {
    const user = userEvent.setup();
    await open();
    const fault = screen.getByLabelText('تقصیر (رد ۱)');
    expect(fault).toHaveValue('RESTAURANT');
    await user.selectOptions(fault, 'LOGHMECHI');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await confirm(user);
    await waitFor(() => expect(supportMock.lastPut).not.toBeNull());
    expect(mockSupportSettings().rejectReasons?.[0]).toMatchObject({ id: 'busy', fault: 'LOGHMECHI' });
  });

  it('a reject reason must apply to delivery or pickup', async () => {
    const user = userEvent.setup();
    await open();
    const block = screen.getByRole('group', { name: /دلیل‌های رد سفارش/ });
    await user.click(within(block).getByLabelText('ارسال'));
    await user.click(within(block).getByLabelText('حضوری'));
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    expect(await screen.findByText(/دست‌کم یکی از «ارسال» یا «حضوری»/)).toBeInTheDocument();
    expect(supportMock.lastPut).toBeNull();
  });

  it('a city admin can read but not edit', async () => {
    signIn('a2');
    const phone = await open();
    expect(phone).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'ذخیره‌ی تنظیمات' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'دلیل تازه برای رستوران' })).toBeNull();
    expect(screen.getByText(/شما فقط می‌توانید ببینید/)).toBeInTheDocument();
  });
});
