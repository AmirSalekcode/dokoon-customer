import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { resetFleetsMock } from '../mocks/fleets';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';

// D-257: fleets in the admin panel (create with a manager, suspend) — both risky and audited.
describe('fleets (mock API)', () => {
  let uninstall: () => void;
  const confirm = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), 'قرارداد تازه با ناوگان');
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: label }));
  };
  beforeEach(() => {
    resetAdminMock();
    resetFleetsMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
    history.replaceState(null, '', '/fleets');
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('creates a fleet with its manager and suspends one', async () => {
    const user = userEvent.setup();
    render(<AdminApp />);
    await screen.findByRole('table', { name: 'ناوگان‌ها' });
    await user.click(screen.getByRole('button', { name: 'ناوگان جدید' }));
    const form = await screen.findByRole('dialog', { name: 'ناوگان جدید' });
    await user.type(within(form).getByLabelText('نام ناوگان'), 'موتوری نایین');
    await user.click(within(form).getByRole('button', { name: 'ادامه' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('شماره‌ی موبایل مدیر');
    await user.type(within(form).getByLabelText('شماره‌ی موبایل مدیر'), '09131112233');
    const city = within(form).getByLabelText('شهر') as HTMLSelectElement;
    await user.selectOptions(city, city.options[1].value);
    await user.click(within(form).getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ساخت ناوگان');
    expect(await screen.findByText('موتوری نایین')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'تعلیق ناوگان مرکز' }));
    await confirm(user, 'تعلیق ناوگان');
    expect(await screen.findByRole('button', { name: 'فعال‌سازی ناوگان مرکز' })).toBeInTheDocument();
    expect(JSON.stringify(mockAudit())).toContain('fleet.create');
  });

  it('gives one fleet its own courier commission and returns it to the shared rate', async () => {
    const user = userEvent.setup();
    render(<AdminApp />);
    const table = await screen.findByRole('table', { name: 'ناوگان‌ها' });
    expect(within(table).getByText('نرخ مشترک پیک‌ها')).toBeInTheDocument();
    const setRate = async (value: string) => {
      await user.click(screen.getByRole('button', { name: 'کمیسیون ناوگان مرکز' }));
      const form = within(await screen.findByRole('dialog'));
      const field = form.getByLabelText(/کمیسیون ناوگان/);
      await user.clear(field);
      if (value) await user.type(field, value);
      await user.click(form.getByRole('button', { name: 'ادامه' }));
    };
    await setRate('۱۲۰');
    expect(screen.getByText(/بین ۰ تا ۱۰۰/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'انصراف' }));
    await setRate('۸٫۲۵');
    await confirm(user, 'ثبت کمیسیون');
    expect(await screen.findByText('۸.۲۵٪')).toBeInTheDocument();
    await setRate('');
    await confirm(user, 'ثبت کمیسیون');
    expect(await screen.findByText('نرخ مشترک پیک‌ها')).toBeInTheDocument();
  });
});
