import { render, screen } from '@testing-library/react';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from './AdminApp';
import { IDLE_MS, useAdminSession } from './auth/session';
import { adminHandlers, resetAdminMock } from './mocks/handlers';

describe('AdminApp (mock API)', () => {
  let uninstall: () => void;
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });
  afterEach(() => uninstall());

  it('sends a guest to the sign-in page and keeps where they were going', async () => {
    history.replaceState(null, '', '/');
    render(<AdminApp />);
    expect(await screen.findByRole('heading', { level: 1, name: 'ورود به پنل مدیریت' })).toBeInTheDocument();
    expect(location.pathname + location.search).toBe('/login?after=%2F');
  });

  it('shows «نشست شما منقضی شد» after 15 idle minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    document.cookie = 'dk_mock_admin=a1; Path=/';
    history.replaceState(null, '', '/');
    render(<AdminApp />);
    expect(await screen.findByRole('heading', { level: 1, name: 'پنل مدیریت دکون' })).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(IDLE_MS);
    expect(await screen.findByRole('alertdialog', { name: 'نشست شما منقضی شد' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('unknown address → 404 page', async () => {
    history.replaceState(null, '', '/nope');
    render(<AdminApp />);
    expect(await screen.findByText('۴۰۴')).toBeInTheDocument();
  });
});
