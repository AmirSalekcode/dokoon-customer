import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminCity } from '../auth/access';
import { useAdminSession } from '../auth/session';
import { adminHandlers, resetAdminMock } from '../mocks/handlers';

describe('admin shell (KAN-211)', () => {
  let uninstall: () => void;
  const renderAs = async (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
    history.replaceState(null, '', '/');
    render(<AdminApp />);
    await screen.findByRole('heading', { level: 1, name: 'داشبورد' });
  };
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    useAdminCity.setState({ cityId: null });
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('shows the menu of the role, the current page marked', async () => {
    await renderAs('a2');
    const nav = screen.getByRole('navigation', { name: 'منوی اصلی' });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current).toHaveTextContent('داشبورد');
    expect(current).toHaveAttribute('href', '/');
    expect(screen.queryByText('گزارش فعالیت')).toBeNull();
    expect(screen.getByText('شهرضا')).toBeInTheDocument();
  });

  it('the drawer takes focus, traps Tab and closes on Escape with focus back on the menu button', async () => {
    const user = userEvent.setup();
    await renderAs('a1');
    const opener = screen.getByRole('button', { name: 'باز کردن منو' });
    expect(screen.queryByRole('dialog', { name: 'منوی اصلی' })).toBeNull();

    await user.click(opener);
    const drawer = screen.getByRole('dialog', { name: 'منوی اصلی' });
    expect(opener).toHaveAttribute('aria-expanded', 'true');
    const close = screen.getByRole('button', { name: 'بستن منو' });
    expect(close).toHaveFocus();
    expect(history.state).toMatchObject({ dkAdminDrawer: true });

    // Tab from the last item wraps to the first; Shift+Tab from the first wraps to the last.
    const links = drawer.querySelectorAll('a');
    (links[links.length - 1] as HTMLElement).focus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(links[links.length - 1]).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'منوی اصلی' })).toBeNull();
    expect(opener).toHaveFocus();
    await waitFor(() => expect(history.state).toBeNull());
  });

  it('«back» closes the drawer and stays on the page', async () => {
    const user = userEvent.setup();
    await renderAs('a1');
    await user.click(screen.getByRole('button', { name: 'باز کردن منو' }));
    expect(screen.getByRole('dialog', { name: 'منوی اصلی' })).toBeInTheDocument();
    history.back();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'منوی اصلی' })).toBeNull());
    expect(location.pathname).toBe('/');
  });

  it('a menu link in the drawer closes it and replaces the drawer history entry', async () => {
    const user = userEvent.setup();
    await renderAs('a1');
    await user.click(screen.getByRole('button', { name: 'باز کردن منو' }));
    const drawer = screen.getByRole('dialog', { name: 'منوی اصلی' });
    await user.click(drawer.querySelector('a[aria-current="page"]') as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'منوی اصلی' })).toBeNull());
    await waitFor(() => expect(history.state).toBeNull());
    expect(location.pathname).toBe('/');
  });

  it('header: city switcher for the super admin only, account menu with sign-out', async () => {
    const user = userEvent.setup();
    await renderAs('a1');
    expect(screen.getByRole('combobox', { name: 'شهر' })).toBeInTheDocument();
    const account = screen.getByRole('button', { name: 'حساب کاربری امیر (مؤسس)' });
    await user.click(account);
    expect(screen.getByRole('menuitem', { name: 'تغییر رمز عبور' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(account).toHaveFocus();

    await user.click(account);
    await user.click(screen.getByRole('menuitem', { name: 'تغییر رمز عبور' }));
    expect(screen.getByRole('dialog', { name: 'تغییر رمز عبور' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(account);
    await user.click(screen.getByRole('menuitem', { name: 'خروج از حساب' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'ورود به پنل مدیریت' })).toBeInTheDocument();
  });
});
