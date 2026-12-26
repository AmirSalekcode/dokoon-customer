import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { MOCK_LIMITS } from '../mocks/orders';
import { mockDispatch, mockFaultCosts, mockGeneral, mockPauses, settingsMock } from '../mocks/settings';
import { usePauses } from './pauseStore';
import { BRAND } from '@/brand';

const REASON = 'تنظیم تازه بعد از بررسی هفته‌ی گذشته';

describe('settings (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/settings');
    render(<AdminApp />);
    return screen.findByLabelText('رستوران پاسخ نداده');
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>, title: RegExp, label: string) => {
    const dialog = await screen.findByRole('dialog', { name: title });
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: label }));
  };
  beforeEach(() => {
    resetAdminMock();
    usePauses.setState({ items: [] });
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    signIn('a1');
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('shows the server limits, no card field, and a masked Sheba', async () => {
    const field = await open();
    expect(field).toHaveValue('۳');
    expect(screen.queryByLabelText(/کارت/)).not.toBeInTheDocument();
    expect(screen.getByText(/IR76\*+9887766/)).toBeInTheDocument();
  });

  it('a city admin cannot open it', async () => {
    signIn('a2');
    history.replaceState(null, '', '/settings');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByLabelText('رستوران پاسخ نداده')).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'تنظیمات عمومی' })).not.toBeInTheDocument();
  });

  it('limits out of bounds are refused; valid ones need the risky dialog and are saved', async () => {
    const user = userEvent.setup();
    const field = await open();
    await user.clear(field);
    await user.type(field, '500');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی سقف‌ها' }));
    expect(screen.getByText(/بین ۱ تا ۲۴۰ دقیقه/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '8');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی سقف‌ها' }));
    await confirm(user, /سقف گیرکردن/, 'ذخیره');
    await waitFor(() => expect(MOCK_LIMITS.restaurantMin).toBe(8));
    expect(mockAudit()[0]).toMatchObject({ action: 'ORDER_LIMITS_CHANGED', reason: REASON });
  });

  it('saves general settings; the Sheba is write-only and kept when left empty', async () => {
    const user = userEvent.setup();
    await open();
    const brand = screen.getByLabelText('نام برند');
    await user.clear(brand);
    await user.type(brand, `${BRAND.name} غذا`);
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await confirm(user, /تنظیمات عمومی/, 'ذخیره');
    await waitFor(() => expect(mockGeneral().brand).toBe(`${BRAND.name} غذا`));
    expect(settingsMock.lastBody).not.toHaveProperty('settlementSheba');
    expect(mockGeneral().settlementShebaMasked).toMatch(/9887766$/);
  });

  it('courier search: shows the server waves, refuses bad values, saves with the risky dialog (D-245)', async () => {
    const user = userEvent.setup();
    await open();
    expect(screen.getByLabelText('شروع جست‌وجو پیش از آماده شدن غذا')).toHaveValue('۴');
    expect(screen.getByLabelText('شعاع موج ۱ (خالی = کل شهر)')).toHaveValue('۳');
    expect(screen.getByLabelText('شعاع موج ۳ (خالی = کل شهر)')).toHaveValue('');
    const secs = screen.getByLabelText('مدت موج ۱');
    await user.clear(secs);
    await user.type(secs, '5');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی جست‌وجوی پیک' }));
    expect(screen.getByText(/بین ۱۵ تا ۶۰۰ ثانیه/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.clear(secs);
    await user.type(secs, '45');
    await user.click(screen.getByRole('button', { name: 'حذف موج ۲' }));
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی جست‌وجوی پیک' }));
    await confirm(user, /جست‌وجوی پیک/, 'ذخیره');
    await waitFor(() =>
      expect(mockDispatch().waves).toEqual([
        { radiusKm: 3, seconds: 45 },
        { radiusKm: null, seconds: 60 },
      ]),
    );
    expect(mockAudit()[0]).toMatchObject({ action: 'DISPATCH_SETTINGS_CHANGED', reason: REASON });
  });

  it('fault-cancel fee: empty = commission rate; a number is saved (D-251)', async () => {
    const user = userEvent.setup();
    await open();
    const field = screen.getByLabelText(/درصد هزینه‌ی لغو/);
    expect(field).toHaveValue('');
    await user.type(field, '150');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی هزینه‌ی لغو' }));
    expect(screen.getByText(/بین ۰ تا ۱۰۰/)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '۱۵');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی هزینه‌ی لغو' }));
    await confirm(user, /هزینه‌ی لغو/, 'ذخیره');
    await waitFor(() => expect(mockFaultCosts().faultCancelFeePercent).toBe(15));
  });

  it('partner terms are part of the general settings and raise the version when changed (D-250)', async () => {
    const user = userEvent.setup();
    await open();
    const terms = screen.getByLabelText('قوانین همکاری رستوران‌ها');
    await user.clear(terms);
    await user.type(terms, 'متن تازه‌ی قوانین');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await confirm(user, /تنظیمات عمومی/, 'ذخیره');
    await waitFor(() => expect(mockGeneral().partnerTermsVersion).toBe('v2'));
    expect(mockGeneral().partnerTerms).toBe('متن تازه‌ی قوانین');
  });

  it('pausing a city needs a message, shows the header banner, and resuming removes it', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'توقف سفارش‌گیری شهرضا' }));
    expect(screen.getByText(/بین ۵ تا ۲۰۰ نویسه/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/پیام به مشتری — شهرضا/), 'برای نگهداری تا ساعت ۱۸ بسته‌ایم');
    await user.click(screen.getByRole('button', { name: 'توقف سفارش‌گیری شهرضا' }));
    await confirm(user, /توقف سفارش‌گیری شهرضا/, 'توقف سفارش‌گیری');
    await waitFor(() => expect(mockPauses().shahreza?.paused).toBe(true));
    expect(await screen.findByText(/سفارش‌گیری در شهرضا متوقف است/)).toBeInTheDocument();
    expect(mockAudit()[0]).toMatchObject({ action: 'ORDER_PAUSE_CHANGED' });
    await user.click(await screen.findByRole('button', { name: 'ادامه‌ی سفارش‌گیری شهرضا' }));
    await confirm(user, /ادامه‌ی سفارش‌گیری شهرضا/, 'ادامه‌ی سفارش‌گیری');
    await waitFor(() => expect(mockPauses().shahreza?.paused).toBe(false));
    await waitFor(() => expect(screen.queryByText(/متوقف است/)).not.toBeInTheDocument());
  });

  it('a city admin sees the banner of its own city', async () => {
    const { mockPauses: pauses } = await import('../mocks/settings');
    pauses().shahreza = {
      cityId: 'shahreza',
      cityName: 'شهرضا',
      paused: true,
      message: 'بسته‌ایم',
      since: '2026-12-20T10:00:00.000Z',
    };
    signIn('a2');
    history.replaceState(null, '', '/');
    render(<AdminApp />);
    expect(await screen.findByText(/سفارش‌گیری در شهرضا متوقف است/)).toBeInTheDocument();
  });
});
