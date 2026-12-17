import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from './AdminApp';
import { useAdminCity } from './auth/access';
import { useAdminSession } from './auth/session';
import { adminHandlers, resetAdminMock } from './mocks/handlers';
import { ROUTES } from './router/router';

describe('roles and city in the app', () => {
  let uninstall: () => void;
  const signedInAs = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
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

  it('a city admin on a super-only route sees the 403 page', async () => {
    const saved = ROUTES.forbidden.roles;
    (ROUTES.forbidden as { roles: readonly string[] }).roles = ['super'];
    try {
      signedInAs('a2');
      history.replaceState(null, '', '/403');
      render(<AdminApp />);
      expect(await screen.findByRole('heading', { name: 'اجازه‌ی دسترسی ندارید' })).toBeInTheDocument();
    } finally {
      (ROUTES.forbidden as { roles: typeof saved }).roles = saved;
    }
  });

  it('a super admin picks a city or «همه‌ی شهرها»; a city admin has no picker', async () => {
    signedInAs('a1');
    history.replaceState(null, '', '/');
    const { unmount } = render(<AdminApp />);
    const picker = await screen.findByRole('combobox', { name: 'شهر' });
    expect(screen.getByRole('option', { name: 'همه‌ی شهرها' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'نائین (به‌زودی)' })).toBeInTheDocument();
    await userEvent.selectOptions(picker, 'shahreza');
    expect(useAdminCity.getState().cityId).toBe('shahreza');
    unmount();

    useAdminSession.setState({ status: 'unknown', me: null });
    signedInAs('a2');
    render(<AdminApp />);
    await userEvent.click(await screen.findByRole('button', { name: 'حساب کاربری نماینده‌ی شهرضا' }));
    expect(screen.getByText('ادمین شهر · shahreza@dokoon.app')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'شهر' })).toBeNull();
  });
});
