import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { mockFinanceSettings, putFinanceHits, reportHits } from '../mocks/finance';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { BRAND } from '@/brand';

const REASON = 'هماهنگی با قرارداد جدید';

describe('commission & fee settings (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/finance');
    render(<AdminApp />);
    return screen.findByLabelText('کمیسیون پیش‌فرض');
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

  it('every field renders from the server values, with the whole-order and DOKOON-only notes', async () => {
    const rate = await open();
    expect(rate).toHaveValue('12');
    expect(screen.getByLabelText(/سقف بدهی پیش‌فرض/)).toHaveValue('3000000');
    expect(screen.getByLabelText('درصد هشدار سقف بدهی')).toHaveValue('80');
    expect(screen.getByLabelText('سقف مجاز هزینه‌ی ارسال')).toHaveValue('60000');
    expect(screen.getByLabelText('پله‌ی ۱ · تا کیلومتر')).toHaveValue('2');
    expect(screen.getByLabelText('پله‌ی ۲ · هزینه')).toHaveValue('50000');
    expect(screen.getByText(/کل مبلغ سفارش \(با هزینه‌ی ارسال\)/)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`فقط برای سفارش‌های «پیک ${BRAND.name}» اعمال می‌شود`)),
    ).toBeInTheDocument();
    expect(screen.queryByText(/از اقلام/)).toBeNull();
  });

  it('out-of-range values are refused before any dialog opens', async () => {
    const user = userEvent.setup();
    const rate = await open();
    await user.clear(rate);
    await user.type(rate, '101');
    await user.click(screen.getByRole('button', { name: 'ثبت تنظیمات' }));
    expect(await screen.findByText(/بین ۰ تا ۱۰۰/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(putFinanceHits.count).toBe(0);
  });

  it('saving shows only the changed line before/after, then writes once and audits it', async () => {
    const user = userEvent.setup();
    const rate = await open();
    await user.clear(rate);
    await user.type(rate, '10');
    await user.click(screen.getByRole('button', { name: 'ثبت تنظیمات' }));
    const dialog = await screen.findByRole('dialog');
    const changes = within(dialog).getByLabelText('تغییرات');
    expect(within(changes).getAllByText(/کمیسیون پیش‌فرض/)).toHaveLength(1);
    expect(changes).toHaveTextContent('۱۲٪');
    expect(changes).toHaveTextContent('۱۰٪');
    expect(changes).not.toHaveTextContent('سقف بدهی');
    expect(within(dialog).getByText(/فقط برای سفارش‌های بعدی/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'ثبت تنظیمات مالی' }));
    await waitFor(() => expect(mockFinanceSettings().defaultCommissionRate).toBe(10));
    expect(putFinanceHits.count).toBe(1);
    expect(mockAudit()[0]).toMatchObject({ action: 'FINANCE_SETTINGS_CHANGED', reason: REASON });
  });

  it('no change opens no dialog', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: 'ثبت تنظیمات' }));
    expect(await screen.findByText('تغییری برای ثبت نیست.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the restaurant exceptions list renders from the server', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'استثناهای مالی رستوران‌ها' });
    const row = (await within(table).findByText('پیتزا ناپل')).closest('tr')!;
    expect(within(row).getByText('۱۰٪')).toBeInTheDocument();
    const other = within(table).getByText('کبابی نائین').closest('tr')!;
    expect(within(other).getByText(/۱٬۵۰۰٬۰۰۰/)).toBeInTheDocument();
  });

  it('the commission report shows the server rows per delivery method and sends the date filter', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'گزارش کمیسیون' });
    for (const label of [`پیک ${BRAND.name}`, 'پیک رستوران', 'حضوری'])
      expect(within(table).getByText(label)).toBeInTheDocument();
    expect(within(table).getByText(/۷٬۹۲۰٬۰۰۰/)).toBeInTheDocument();
    expect(reportHits).toHaveLength(1);
    const q = new URLSearchParams(reportHits[0]);
    expect(q.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(q.get('to')! >= q.get('from')!).toBe(true);
  });

  it('the report export is audited', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await open();
    await screen.findByRole('table', { name: 'گزارش کمیسیون' });
    await user.click(screen.getByRole('button', { name: 'خروجی اکسل' }));
    expect(await screen.findByText('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.')).toBeInTheDocument();
    expect(mockAudit()[0]).toMatchObject({ action: 'EXPORT', target: 'list:commission' });
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('a city admin cannot open it (super only)', async () => {
    signIn('a2');
    history.replaceState(null, '', '/finance');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByLabelText('کمیسیون پیش‌فرض')).toBeNull());
    expect(screen.queryByRole('table', { name: 'گزارش کمیسیون' })).toBeNull();
  });
});
