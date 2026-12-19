import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { copyLog, mockSettlements, payoutHits } from '../mocks/finance';

const REASON = 'واریز از طریق پایا انجام شد';

describe('settlements (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async (url: string) => {
    history.replaceState(null, '', url);
    render(<AdminApp />);
    return screen.findByRole('table');
  };
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    signIn('a1');
  });
  afterEach(() => {
    uninstall();
    vi.unstubAllGlobals();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('restaurant rows show the server numbers as sent — nothing is computed in the panel', async () => {
    mockSettlements()[0].net = 123_456;
    const table = await open('/settlements');
    const row = (await within(table).findByText('رستوران سنتی شهرضا')).closest('tr')!;
    expect(within(row).getByText(/۱۲۳٬۴۵۶/)).toBeInTheDocument();
    expect(within(row).getByText(/۴٬۲۰۰٬۰۰۰/)).toBeInTheDocument(); // online sales
    expect(within(row).getByText(/۶۸۴٬۰۰۰/)).toBeInTheDocument(); // commission
    expect(within(row).getByText(/۵۵٬۰۰۰/)).toBeInTheDocument(); // reversing entry
    expect(within(row).getByText('IR62••••••••••••••••••••12')).toBeInTheDocument();
    expect(within(row).getByText('بانک ملی')).toBeInTheDocument();
    expect(within(table).queryByText(/IR\d{24}/)).toBeNull();
    expect(screen.queryByText(/هنوز نهایی نیست/)).toBeNull();
  });

  it('a debtor restaurant shows «بدهکار» and the carried amount, and has no payout button', async () => {
    const table = await open('/settlements');
    const row = (await within(table).findByText('پیتزا ناپل')).closest('tr')!;
    expect(within(row).getByText('بدهکار')).toBeInTheDocument();
    expect(within(row).getByText(/انتقال به تسویه‌ی بعد: ۱٬۰۵۰٬۰۰۰/)).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /ثبت واریز/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'ثبت واریز رستوران سنتی شهرضا' })).toBeInTheDocument();
  });

  it('the filter «رستوران‌های بدهکار» asks the server for DEBTOR rows only', async () => {
    const table = await open('/settlements?status=DEBTOR');
    expect(await within(table).findByText('پیتزا ناپل')).toBeInTheDocument();
    expect(within(table).queryByText('رستوران سنتی شهرضا')).toBeNull();
    expect(screen.getByRole('button', { name: 'رستوران‌های بدهکار' })).toBeInTheDocument();
  });

  it('each copy button calls the audit endpoint first, then the clipboard gets the full value', async () => {
    const user = userEvent.setup();
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    await open('/settlements');
    await user.click(await screen.findByRole('button', { name: 'کپی شبا رستوران سنتی شهرضا' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith('IR620170000000012345678912'));
    expect(copyLog).toEqual([{ id: 's1', field: 'SHEBA' }]);
    expect(mockAudit()[0]).toMatchObject({ action: 'SETTLEMENT_COPY' });
    await user.click(screen.getByRole('button', { name: 'کپی نام صاحب حساب رستوران سنتی شهرضا' }));
    await waitFor(() => expect(write).toHaveBeenLastCalledWith('حسین کریمی'));
    expect(copyLog).toHaveLength(2);
  });

  it('a payout double submit sends one request and records it once (risky dialog)', async () => {
    const user = userEvent.setup();
    await open('/settlements');
    await user.click(await screen.findByRole('button', { name: 'ثبت واریز رستوران سنتی شهرضا' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    const go = within(dialog).getByRole('button', { name: 'ثبت واریز' });
    await user.dblClick(go);
    await waitFor(() => expect(mockSettlements()[0].status).toBe('PAID'));
    expect(payoutHits.count).toBe(1);
    expect(mockAudit().filter((e) => e.action === 'SETTLEMENT_PAID')).toHaveLength(1);
  });

  it('a payout recorded elsewhere answers 409 and the dialog says it changed', async () => {
    const user = userEvent.setup();
    await open('/settlements');
    await user.click(await screen.findByRole('button', { name: 'ثبت واریز رستوران سنتی شهرضا' }));
    mockSettlements()[0].status = 'PAID';
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'ثبت واریز' }));
    expect(await within(dialog).findByText(/هم‌زمان تغییر کرد/)).toBeInTheDocument();
  });

  it('courier rows have no debtor state and carry only courier columns', async () => {
    const table = await open('/settlements/couriers');
    expect((await within(table).findAllByText('علی رضایی')).length).toBeGreaterThan(0);
    expect(within(table).queryByText('کمیسیون')).toBeNull();
    expect(screen.queryByRole('button', { name: 'رستوران‌های بدهکار' })).toBeNull();
  });

  it('the Excel export is audited and uses the settlement list key', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await open('/settlements');
    await user.click(await screen.findByRole('button', { name: 'خروجی اکسل' }));
    expect(await screen.findByText('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.')).toBeInTheDocument();
    expect(mockAudit()[0]).toMatchObject({ action: 'EXPORT', target: 'list:settlements-restaurant' });
    click.mockRestore();
  });

  it('a city admin sees only its own city', async () => {
    signIn('a2');
    const table = await open('/settlements');
    expect(await within(table).findByText('رستوران سنتی شهرضا')).toBeInTheDocument();
    expect(within(table).queryByText('کبابی نائین')).toBeNull();
  });

  it('cash debts: server state and cap, no payout button', async () => {
    const table = await open('/restaurant-debts');
    const row = (await within(table).findByText('پیتزا ناپل')).closest('tr')!;
    expect(within(row).getByText('به سقف رسیده')).toBeInTheDocument();
    expect(within(row).getByText('بسته')).toBeInTheDocument();
    expect(within(row).getByText(/۳٬۲۰۰٬۰۰۰/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ثبت واریز/ })).toBeNull();
  });
});
