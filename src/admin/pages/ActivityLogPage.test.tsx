import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';

describe('activity log (mock API)', () => {
  let uninstall: () => void;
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

  it('shows who did what with the changed values, and filters by admin and action in the URL', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/log');
    render(<AdminApp />);
    expect(await screen.findByRole('heading', { level: 1, name: 'گزارش فعالیت' })).toBeInTheDocument();
    const table = await screen.findByRole('table');
    const first = within(table).getAllByRole('row')[1];
    expect(within(first).getByText('تغییر تنظیمات مالی')).toBeInTheDocument();
    // Only the changed key is listed: commission 12 → 10; the unchanged debt cap is not.
    expect(within(first).getAllByText('commissionPercent')).toHaveLength(2);
    expect(within(first).getByText('۱۲')).toBeInTheDocument();
    expect(within(first).getByText('۱۰')).toBeInTheDocument();
    expect(within(first).queryByText('debtCap')).toBeNull();
    expect(within(first).getByText('192.168.1.20')).toBeInTheDocument();

    await user.selectOptions(await screen.findByRole('combobox', { name: 'ادمین' }), 'a2');
    expect(location.search).toBe('?actor=a2');
    await waitFor(() =>
      within(screen.getByRole('table'))
        .getAllByRole('row')
        .slice(1)
        .forEach((r) => expect(within(r).getAllByText('نماینده‌ی شهرضا').length).toBeGreaterThan(0)),
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'اقدام' }), 'EXPORT');
    expect(location.search).toBe('?action=EXPORT&actor=a2');
  });

  it('filters by a date range', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/log?from=2026-12-16&to=2026-12-17');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    // Entries every 7 hours back from 17 Dec 13:00 Tehran: two on the 17th, four on the 16th.
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(1 + 6));
    await user.click(screen.getByRole('button', { name: 'حذف بازه‌ی تاریخ' }));
    expect(location.search).toBe('');
    await user.click(screen.getByRole('button', { name: 'بازه‌ی تاریخ' }));
    expect(screen.getByRole('group', { name: 'بازه‌ی تاریخ گزارش' })).toBeInTheDocument();
  });

  it('«خروجی اکسل» logs the export once and the new entry appears', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    history.replaceState(null, '', '/log?action=EXPORT');
    render(<AdminApp />);
    await screen.findByRole('table');
    const before = mockAudit().filter((e) => e.action === 'EXPORT').length;
    await user.click(screen.getByRole('button', { name: 'خروجی اکسل' }));
    expect(await screen.findByText('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.')).toBeInTheDocument();
    expect(mockAudit().filter((e) => e.action === 'EXPORT')).toHaveLength(before + 1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('گزارش فعالیت', { selector: 'td' })).toBeInTheDocument();
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('a city admin cannot open it (403) and has no menu item', async () => {
    document.cookie = 'dk_mock_admin=a2; Path=/';
    history.replaceState(null, '', '/log');
    render(<AdminApp />);
    expect(await screen.findByText('۴۰۳')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'گزارش فعالیت' })).toBeNull();
  });
});
