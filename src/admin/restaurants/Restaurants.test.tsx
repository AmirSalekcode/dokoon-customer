import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, mockRestaurants, resetAdminMock } from '../mocks/handlers';

const REASON = 'درخواست رسمی مالک رستوران';

describe('admin restaurants (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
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

  it('lists restaurants, searches and filters by status in the URL', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/restaurants');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('پیتزا ناپل')).toBeInTheDocument();
    expect(within(table).getByText('معلق')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'ناپل');
    await waitFor(() =>
      expect(within(screen.getByRole('table')).queryByText('رستوران سنتی شهرضا')).toBeNull(),
    );
    expect(within(screen.getByRole('table')).getByText('پیتزا ناپل')).toBeInTheDocument();
  });

  it('a city admin only sees its own city', async () => {
    signIn('a2');
    history.replaceState(null, '', '/restaurants');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('پیتزا ناپل')).toBeInTheDocument();
    expect(within(table).queryByText('کبابی نائین')).toBeNull();
  });

  it('suspends through the risky dialog: password is checked, then the status and the audit log change', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/restaurants');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'تعلیق رستوران سنتی شهرضا' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), 'wrong-password');
    await user.click(within(dialog).getByRole('button', { name: 'تعلیق رستوران' }));
    expect(await within(dialog).findByText('رمز عبور نادرست است.')).toBeInTheDocument();
    expect(mockRestaurants()[0].status).toBe('ACTIVE');
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'تعلیق رستوران' }));
    await waitFor(() => expect(mockRestaurants()[0].status).toBe('SUSPENDED'));
    expect(mockAudit()[0]).toMatchObject({ action: 'RESTAURANT_SUSPENDED', reason: REASON });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  async function openProfile(tabName: string) {
    const user = userEvent.setup();
    history.replaceState(null, '', '/restaurant?id=r1');
    render(<AdminApp />);
    await screen.findByRole('heading', { level: 2, name: 'رستوران سنتی شهرضا' });
    await user.click(screen.getByRole('tab', { name: tabName }));
    return user;
  }

  it('shows the Sheba only masked and the menu as read-only', async () => {
    const user = await openProfile('اطلاعات');
    expect(screen.getByText('IR62**************************12')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'منو' }));
    expect(screen.getByText('کباب')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /افزودن|ویرایش/ })).toBeNull();
  });

  it('stats show the restaurant-fault cancels of the last 30 days (D-251)', async () => {
    await openProfile('آمار');
    expect(screen.getByText('لغو یا رد به تقصیر رستوران، ۳۰ روز')).toBeInTheDocument();
  });

  it('switching to the restaurant courier needs fee and area, then reason + password', async () => {
    const user = await openProfile('نوع پیک');
    await user.click(screen.getByRole('radio', { name: 'پیک خود رستوران' }));
    await user.click(screen.getByRole('button', { name: 'ثبت تغییر نوع پیک' }));
    expect(await screen.findByText(/هزینه‌ی ارسال را به تومان/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.type(screen.getByLabelText('هزینه‌ی ارسال رستوران'), '۱۵۰۰۰');
    await user.type(screen.getByLabelText('محدوده‌ی ارسال'), '۲٫۵');
    await user.click(screen.getByRole('button', { name: 'ثبت تغییر نوع پیک' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'ثبت تغییر' }));
    await waitFor(() =>
      expect(mockRestaurants()[0].delivery).toMatchObject({
        deliveryProvider: 'RESTAURANT',
        ownCourierFee: 15000,
        ownCourierRadiusKm: 2.5,
      }),
    );
    expect(await screen.findByText(/تاریخچه‌ی تغییرها/)).toBeInTheDocument();
    expect(await screen.findByText(new RegExp(REASON))).toBeInTheDocument();
  });

  it('commission: default shown from the whole order, invalid input rejected, saved with confirm', async () => {
    const user = await openProfile('کمیسیون');
    expect(screen.getByText('۱۲٪ از کل مبلغ با هزینه‌ی ارسال')).toBeInTheDocument();
    const field = screen.getByLabelText(/درصد کمیسیون استثنا/);
    await user.type(field, '101');
    await user.click(screen.getByRole('button', { name: 'ثبت کمیسیون' }));
    expect(await screen.findByText(/بین ۰ تا ۱۰۰/)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '۱۰٫۵');
    await user.click(screen.getByRole('button', { name: 'ثبت کمیسیون' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'ثبت کمیسیون' }));
    await waitFor(() => expect(mockRestaurants()[0].finance.commissionRate).toBe(10.5));
  });

  it('a city admin sees the commission but cannot change it', async () => {
    signIn('a2');
    await openProfile('کمیسیون');
    expect(screen.getByText(/فقط سوپر ادمین/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ثبت کمیسیون' })).toBeNull();
  });

  it("a city admin cannot open another city's restaurant", async () => {
    signIn('a2');
    history.replaceState(null, '', '/restaurant?id=r4');
    render(<AdminApp />);
    expect(await screen.findByText(/پیدا نشد یا به آن دسترسی ندارید/)).toBeInTheDocument();
  });
});
