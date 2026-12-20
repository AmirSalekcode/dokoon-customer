import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminsMock, mockAccounts } from '../mocks/admins';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';

const REASON = 'همکاری تازه در تیم شهر';

describe('admins & permissions (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/admins');
    render(<AdminApp />);
    return screen.findByRole('table', { name: 'ادمین‌ها' });
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    const dialog = await screen.findByRole('dialog', { name: new RegExp(label) });
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: label }));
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

  it('lists accounts with a masked mobile and no action on your own row', async () => {
    const table = await open();
    expect(within(table).getByText('0913***0002')).toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: /امیر/ })).not.toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'غیرفعال کردن نماینده‌ی شهرضا' })).toBeInTheDocument();
  });

  it('a city admin cannot open it', async () => {
    signIn('a2');
    history.replaceState(null, '', '/admins');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByRole('table', { name: 'ادمین‌ها' })).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'ادمین‌ها و دسترسی‌ها' })).not.toBeInTheDocument();
  });

  it('a city admin needs a city, and bad mobile/email are refused before any request', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'ادمین جدید' }));
    await user.type(screen.getByLabelText('نام'), 'سارا');
    await user.type(screen.getByLabelText('شماره‌ی موبایل'), '0812');
    await user.type(screen.getByLabelText('ایمیل'), 'bad');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    expect(screen.getByText(/۱۱ رقم باشد/)).toBeInTheDocument();
    expect(screen.getByText('ایمیل معتبر وارد کنید.')).toBeInTheDocument();
    expect(screen.getByText(/انتخاب شهر الزامی است/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/رمز عبور/)).not.toBeInTheDocument();
  });

  it('creates through the risky dialog; there is no password field and none is sent', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'ادمین جدید' }));
    expect(screen.queryByLabelText(/رمز/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('نام'), 'سارا احمدی');
    await user.type(screen.getByLabelText('شماره‌ی موبایل'), '۰۹۱۲۱۲۳۴۵۶۷');
    await user.type(screen.getByLabelText('ایمیل'), 'sara@dokoon.app');
    await user.selectOptions(within(screen.getByRole('dialog')).getByLabelText('شهر'), 'shahreza');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ساخت ادمین');
    await waitFor(() => expect(mockAccounts().some((a) => a.email === 'sara@dokoon.app')).toBe(true));
    expect(mockAccounts().at(-1)).toMatchObject({ role: 'city', city: { id: 'shahreza' }, active: true });
    expect(Object.keys(adminsMock.lastBody as object)).not.toContain('password');
    expect(mockAudit()[0]).toMatchObject({ action: 'ADMIN_CREATED', reason: REASON });
    expect(await screen.findByText('سارا احمدی')).toBeInTheDocument();
  });

  it('disables and re-enables an admin', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'غیرفعال کردن نماینده‌ی شهرضا' }));
    await confirm(user, 'غیرفعال کردن');
    await waitFor(() => expect(mockAccounts()[1].active).toBe(false));
    await user.click(await screen.findByRole('button', { name: 'فعال کردن نماینده‌ی شهرضا' }));
    await confirm(user, 'فعال کردن');
    await waitFor(() => expect(mockAccounts()[1].active).toBe(true));
    expect(mockAudit()[0]).toMatchObject({ action: 'ADMIN_STATUS_CHANGED' });
  });
});
