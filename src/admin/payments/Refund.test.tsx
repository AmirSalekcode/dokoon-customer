import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { mockPayments, refundMock } from '../mocks/payments';
import { DEFAULT_PAYER, parseRefund, type RefundForm } from '../validation/refund';
import { BRAND } from '@/brand';

const REASON = 'مشتری سفارش را دریافت نکرد';
const rules = { refundable: 550_000, canPartial: true, needsPayer: true };
const form = (o: Partial<RefundForm> = {}): RefundForm => ({
  mode: 'FULL',
  amount: '',
  payer: 'LOGHMECHI',
  reasonCode: 'late',
  ...o,
});

describe('parseRefund', () => {
  it.each([
    ['0', false],
    ['1', true],
    ['۵۵۰٬۰۰۰', true],
    ['550000', true],
    ['550001', false],
    ['12.5', false],
    ['abc', false],
  ])('partial amount %s → %s', (amount, ok) => {
    expect(parseRefund(form({ mode: 'PARTIAL', amount }), rules).ok).toBe(ok);
  });
  it('a full refund is the server refundable amount', () => {
    const r = parseRefund(form(), rules);
    expect(r.ok && r.data.amount).toBe(550_000);
  });
  it('partial is refused when the gateway cannot do it', () => {
    const r = parseRefund(form({ mode: 'PARTIAL', amount: '1000' }), { ...rules, canPartial: false });
    expect(r.ok).toBe(false);
  });
  it('the payer is required for an order payment, and fixed to LOGHMECHI without an order', () => {
    expect(parseRefund(form({ payer: '' }), rules).ok).toBe(false);
    const r = parseRefund(form({ payer: '' }), { ...rules, needsPayer: false });
    expect(r.ok && r.data.payer).toBe('LOGHMECHI');
    expect(DEFAULT_PAYER.other).toBe('');
  });
  it('a reason is required', () => {
    expect(parseRefund(form({ reasonCode: '' }), rules).ok).toBe(false);
  });
});

describe('refund dialog (mock API)', () => {
  let uninstall: () => void;
  const open = async (id: string) => {
    history.replaceState(null, '', `/payment?id=${id}`);
    render(<AdminApp />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^بازپرداخت/ }));
    return { user, dlg: await screen.findByRole('dialog') };
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>) => {
    const dlg = await screen.findByRole('dialog', { name: /بازپرداخت/ });
    await user.type(within(dlg).getByLabelText(/دلیل/), REASON);
    await user.type(within(dlg).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dlg).getByRole('button', { name: 'ثبت بازپرداخت' }));
  };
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

  it('shows the gateway, reference and card read-only; no input for another card, account or Sheba', async () => {
    const { dlg } = await open('P-1042');
    const dl = within(dlg).getByLabelText('مقصد بازپرداخت');
    expect(within(dl).getByText('ZB-884102')).toBeInTheDocument();
    expect(within(dl).getByText(/6219 86•• •••• 1102/)).toBeInTheDocument();
    const fields = [...dlg.querySelectorAll('input, select, textarea')];
    for (const f of fields) {
      const label = `${f.getAttribute('name') ?? ''} ${f.getAttribute('aria-label') ?? ''} ${f.closest('label')?.textContent ?? ''}`;
      expect(label).not.toMatch(/کارت|شبا|حساب|iban|card|account|sheba/i);
    }
    expect(dlg.querySelectorAll('input[type=text]').length).toBe(0);
  });

  it('partial option is hidden when the gateway capability says no', async () => {
    const { dlg } = await open('P-3001');
    expect(within(dlg).queryByRole('radio', { name: /جزئی/ })).toBeNull();
    expect(within(dlg).getByText(/بازپرداخت جزئی برای این پرداخت ممکن نیست/)).toBeInTheDocument();
  });

  it('payer and reason are required before the risky confirm', async () => {
    const { user, dlg } = await open('P-1042');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    expect(await within(dlg).findByText(/دلیل بازپرداخت را انتخاب کنید/)).toBeInTheDocument();
    expect(within(dlg).getByText(new RegExp(`رستوران است یا ${BRAND.name}`))).toBeInTheDocument();
    expect(refundMock.calls).toBe(0);
  });

  it('partial amount above the refundable value is refused in the form', async () => {
    const { user, dlg } = await open('P-1042');
    await user.click(within(dlg).getByRole('radio', { name: /جزئی/ }));
    await user.type(within(dlg).getByLabelText('مبلغ بازپرداخت'), '999999');
    await user.selectOptions(within(dlg).getByLabelText('دلیل بازپرداخت'), 'late');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    expect(await within(dlg).findByText(/بین ۱ تا/)).toBeInTheDocument();
  });

  it('a partial refund goes through the risky dialog once and is audited', async () => {
    const { user, dlg } = await open('P-1042');
    await user.click(within(dlg).getByRole('radio', { name: /جزئی/ }));
    await user.type(within(dlg).getByLabelText('مبلغ بازپرداخت'), '100000');
    await user.selectOptions(within(dlg).getByLabelText('دلیل بازپرداخت'), 'quality');
    expect(within(dlg).getByLabelText(/هزینه‌ی بازپرداخت با/)).toHaveValue('RESTAURANT');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    await confirm(user);
    await waitFor(() => expect(refundMock.calls).toBe(1));
    const p = mockPayments().find((x) => x.id === 'P-1042');
    expect(p).toMatchObject({ refundedAmount: 100_000, refundableAmount: 450_000, state: 'SUCCESS' });
    expect(mockAudit()[0]).toMatchObject({ action: 'PAYMENT_REFUND', reason: REASON });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a payment without an order is refunded by Dokoon through the payment path, in full', async () => {
    const { user, dlg } = await open('P-2001');
    expect(within(dlg).queryByLabelText(/هزینه‌ی بازپرداخت با/)).toBeNull();
    await user.selectOptions(within(dlg).getByLabelText('دلیل بازپرداخت'), 'other');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    await confirm(user);
    await waitFor(() => expect(refundMock.calls).toBe(1));
    const p = mockPayments().find((x) => x.id === 'P-2001');
    expect(p).toMatchObject({ state: 'REFUND_PENDING', refundableAmount: 0 });
    expect(p?.mismatch?.status).toBe('RESOLVED');
  });

  it('a cash order has no card fields; the result is a personal code shown once', async () => {
    const { user, dlg } = await open('P-1050');
    expect(within(dlg).queryByLabelText('مقصد بازپرداخت')).toBeNull();
    expect(within(dlg).getByText(/کد تخفیف شخصی/)).toBeInTheDocument();
    await user.selectOptions(within(dlg).getByLabelText('دلیل بازپرداخت'), 'late');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    await confirm(user);
    expect(await screen.findByText(/DK-1050-1/)).toBeInTheDocument();
    expect(screen.getByText(/فقط همین یک بار/)).toBeInTheDocument();
  });

  it('one request per key: a double click on the confirm sends a single refund', async () => {
    const { user, dlg } = await open('P-1042');
    await user.selectOptions(within(dlg).getByLabelText('دلیل بازپرداخت'), 'late');
    await user.click(within(dlg).getByRole('button', { name: 'ادامه' }));
    const risky = await screen.findByRole('dialog', { name: /بازپرداخت/ });
    await user.type(within(risky).getByLabelText(/دلیل/), REASON);
    await user.type(within(risky).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    const btn = within(risky).getByRole('button', { name: 'ثبت بازپرداخت' });
    await user.dblClick(btn);
    await waitFor(() => expect(refundMock.calls).toBe(1));
    expect(refundMock.calls).toBe(1);
  });
});
