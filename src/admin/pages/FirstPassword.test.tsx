import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastHost } from '@/components/base/Toast';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, DEMO_PHONE_CODE, resetAdminMock } from '../mocks/handlers';

// D-260: the first password of a new admin, and a password change with a fresh SMS code.
describe('admin passwords with an SMS code (mock API)', () => {
  let uninstall: () => void;
  const signOutCookie = () => (document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/');
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    signOutCookie();
  });
  afterEach(() => {
    uninstall();
    signOutCookie();
  });

  it('phone → code → password signs a new admin in', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/login');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'تعیین رمز ورود اول' }));
    await user.type(screen.getByLabelText('شماره‌ی موبایل'), '0913');
    await user.click(screen.getByRole('button', { name: 'ارسال کد' }));
    expect(screen.getByRole('alert')).toHaveTextContent('۱۱ رقم');
    await user.type(screen.getByLabelText('شماره‌ی موبایل'), '1112233');
    await user.click(screen.getByRole('button', { name: 'ارسال کد' }));
    const code = await screen.findByLabelText('کد پیامک (۴ رقم)');
    await user.type(code, '9999');
    await user.click(screen.getByRole('button', { name: 'تأیید کد' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('کد درست نیست');
    await user.clear(code);
    await user.type(code, DEMO_PHONE_CODE);
    await user.click(screen.getByRole('button', { name: 'تأیید کد' }));
    await user.type(await screen.findByLabelText('رمز جدید'), 'newPassword12');
    await user.type(screen.getByLabelText('تکرار رمز جدید'), 'newPassword13');
    await user.click(screen.getByRole('button', { name: 'ثبت رمز و ورود' }));
    expect(screen.getByRole('alert')).toHaveTextContent('یکی نیست');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('setup-token');
    await user.clear(screen.getByLabelText('تکرار رمز جدید'));
    await user.type(screen.getByLabelText('تکرار رمز جدید'), 'newPassword12');
    await user.click(screen.getByRole('button', { name: 'ثبت رمز و ورود' }));
    await vi.waitFor(() => expect(useAdminSession.getState().status).toBe('signedIn'));
  });

  it('a password change asks for a code; a wrong code keeps the session', async () => {
    const { ChangePasswordDialog } = await import('./ChangePasswordDialog');
    const user = userEvent.setup();
    document.cookie = 'dk_mock_admin=a1; Path=/';
    const onClose = vi.fn();
    render(
      <>
        <ChangePasswordDialog onClose={onClose} />
        <ToastHost />
      </>,
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('شماره‌ی موبایل شما'), '09131112233');
    await user.click(dialog.getByRole('button', { name: 'ارسال کد' }));
    await user.type(await dialog.findByLabelText('کد پیامک (۴ رقم)'), '9999');
    await user.type(dialog.getByLabelText('رمز فعلی'), DEMO_PASSWORD);
    await user.type(dialog.getByLabelText('رمز جدید'), 'newPassword12');
    await user.type(dialog.getByLabelText('تکرار رمز جدید'), 'newPassword12');
    await user.click(dialog.getByRole('button', { name: 'تغییر رمز' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('کد پیامک یا رمز فعلی نادرست است');
    await user.clear(dialog.getByLabelText('کد پیامک (۴ رقم)'));
    await user.type(dialog.getByLabelText('کد پیامک (۴ رقم)'), DEMO_PHONE_CODE);
    await user.click(dialog.getByRole('button', { name: 'تغییر رمز' }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
