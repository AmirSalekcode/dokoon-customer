import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { cityMock, mockCities } from '../mocks/cities';

const REASON = 'باز کردن شهر جدید برای سفارش‌گیری';

describe('cities & zones (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/cities');
    render(<AdminApp />);
    return screen.findByRole('table', { name: 'شهرها' });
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

  it('lists the cities with status, radius and counts', async () => {
    const table = await open();
    expect(within(table).getByText('شهرضا')).toBeInTheDocument();
    expect(within(table).getAllByText('به‌زودی')).toHaveLength(2);
    expect(within(table).getByText('۱۲ کیلومتر')).toBeInTheDocument();
  });

  it('a city admin cannot open it (403) and has no menu item', async () => {
    signIn('a2');
    history.replaceState(null, '', '/cities');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByRole('table', { name: 'شهرها' })).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'شهرها و محدوده‌ها' })).not.toBeInTheDocument();
  });

  it('shows form errors and sends nothing', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'شهر جدید' }));
    await user.type(screen.getByLabelText('عرض جغرافیایی مرکز'), '10');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    expect(screen.getByText(/عرض جغرافیایی باید عددی/)).toBeInTheDocument();
    expect(screen.getByText(/نام شهر را بین/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/رمز عبور/)).not.toBeInTheDocument();
  });

  it('creates an inactive city through the risky dialog and audits it', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'شهر جدید' }));
    await user.type(screen.getByLabelText('نام شهر'), 'کاشان');
    await user.type(screen.getByLabelText('عرض جغرافیایی مرکز'), '33.98');
    await user.type(screen.getByLabelText('طول جغرافیایی مرکز'), '51.44');
    await user.type(screen.getByLabelText('شعاع محدوده‌ی ارسال'), '10');
    await user.type(screen.getByLabelText('شروع شنبه (بازه‌ی ۱)'), '09:00');
    await user.type(screen.getByLabelText('پایان شنبه (بازه‌ی ۱)'), '22:00');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ساخت شهر');
    await waitFor(() => expect(mockCities().some((c) => c.name === 'کاشان')).toBe(true));
    const made = mockCities().find((c) => c.name === 'کاشان');
    expect(made).toMatchObject({ active: false, center: { lat: 33.98, lng: 51.44 }, radiusKm: 10 });
    expect(cityMock.lastBody).not.toHaveProperty('password');
    expect(mockAudit()[0]).toMatchObject({ action: 'CITY_CREATED', reason: REASON });
    expect(await screen.findByText('کاشان')).toBeInTheDocument();
  });

  it('a city switches off with reason + password; activating one without hours is refused', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'فعال‌سازی نائین' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'فعال‌سازی' }));
    expect(mockCities().find((c) => c.id === 'nain')?.active).toBe(false);
    expect(within(dialog).getAllByRole('alert').length).toBeGreaterThan(0);
    await confirm(user, 'فعال‌سازی');
    // the mock refuses to activate a city without working hours (no hours yet) — the server rule
    await waitFor(() => expect(mockCities().find((c) => c.id === 'nain')?.active).toBe(false));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'غیرفعال‌سازی شهرضا' }));
    await confirm(user, 'غیرفعال‌سازی');
    await waitFor(() => expect(mockCities().find((c) => c.id === 'shahreza')?.active).toBe(false));
    expect(mockAudit()[0]).toMatchObject({ action: 'CITY_STATUS_CHANGED' });
  });

  it('editing the zone saves the new radius and keeps the status', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'ویرایش شهرضا' }));
    const radius = screen.getByLabelText('شعاع محدوده‌ی ارسال');
    await user.clear(radius);
    await user.type(radius, '15');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ذخیره');
    await waitFor(() => expect(mockCities().find((c) => c.id === 'shahreza')?.radiusKm).toBe(15));
    expect(mockCities().find((c) => c.id === 'shahreza')?.active).toBe(true);
    expect(mockAudit()[0]).toMatchObject({ action: 'CITY_UPDATED' });
  });
});
