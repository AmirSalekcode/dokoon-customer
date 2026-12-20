import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, resetAdminMock } from '../mocks/handlers';
import { PAYMENT_RULES } from './rules';
import { MISMATCH_LABEL, MISMATCH_RULES, PAYMENT_STATE_ORDER, type MismatchType } from './states';

describe('mismatch type map and rules data', () => {
  const types = Object.keys(MISMATCH_LABEL) as MismatchType[];
  it('every type has a label, a rule and a next step', () => {
    expect(types).toHaveLength(3);
    for (const t of types) {
      expect(MISMATCH_LABEL[t]).not.toBe('');
      expect(MISMATCH_RULES[t].rule).not.toBe('');
      expect(MISMATCH_RULES[t].next).not.toBe('');
    }
  });
  it('the rules data explains every payment state and every mismatch type', () => {
    const rows = PAYMENT_RULES.flatMap((s) => s.rows);
    for (const st of PAYMENT_STATE_ORDER) expect(rows.some((r) => r.state === st)).toBe(true);
    for (const t of types) expect(rows.some((r) => r.mismatch === t)).toBe(true);
  });
});

describe('mismatches and rules pages (mock API)', () => {
  let uninstall: () => void;
  const open = (url: string) => {
    history.replaceState(null, '', url);
    render(<AdminApp />);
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

  it('lists the three mismatch types, each linked to its payment and order', async () => {
    open('/payments/mismatches');
    const table = await screen.findByRole('table', { name: 'مغایرت‌های پرداخت' });
    for (const label of Object.values(MISMATCH_LABEL))
      expect(await within(table).findByText(label)).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'پرداخت P-2001' })).toHaveAttribute(
      'href',
      '/payment?id=P-2001',
    );
    expect(within(table).getByRole('link', { name: 'سفارش 1043' })).toBeInTheDocument();
    expect(within(table).queryByText('ناموفق، پولی کسر نشد')).toBeNull();
  });

  it('offers only the server-listed actions per row', async () => {
    open('/payments/mismatches');
    const table = await screen.findByRole('table', { name: 'مغایرت‌های پرداخت' });
    await within(table).findByText(MISMATCH_LABEL.DUPLICATE);
    // only P-1043 lists INQUIRY; the other mismatch rows offer no inquiry
    expect(within(table).getAllByRole('button', { name: /^استعلام/ })).toHaveLength(1);
    expect(within(table).getByRole('button', { name: 'بازپرداخت پرداخت P-2001' })).toBeInTheDocument();
  });

  it('inquiry shows when the server lists it, and refreshes the row', async () => {
    const user = userEvent.setup();
    open('/payments/mismatches');
    const btn = await screen.findByRole('button', { name: 'استعلام پرداخت P-1043' });
    await user.click(btn);
    expect(await screen.findByText(/تسویه‌ی درگاه هنوز نرسیده/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'استعلام پرداخت P-1043' })).toBeEnabled());
  });

  it('the type filter narrows the list', async () => {
    open('/payments/mismatches?type=DUPLICATE');
    const table = await screen.findByRole('table', { name: 'مغایرت‌های پرداخت' });
    await within(table).findByText(MISMATCH_LABEL.DUPLICATE);
    expect(within(table).queryByText(MISMATCH_LABEL.CHARGED_WITHOUT_ORDER)).toBeNull();
  });

  it('«بازپرداخت» opens the refund form of that payment', async () => {
    const user = userEvent.setup();
    open('/payments/mismatches');
    await user.click(await screen.findByRole('button', { name: 'بازپرداخت پرداخت P-2001' }));
    expect(await screen.findByRole('dialog', { name: 'بازپرداخت به همان کارت' })).toBeInTheDocument();
  });

  it('the rules page renders every section and rule as text', async () => {
    open('/payments/rules');
    expect(await screen.findByText(/هر بازپرداخت فقط به همان کارتی برمی‌گردد/)).toBeInTheDocument();
    for (const sec of PAYMENT_RULES) {
      expect(screen.getByRole('heading', { name: sec.heading })).toBeInTheDocument();
      for (const r of sec.rows) expect(screen.getByText(r.title)).toBeInTheDocument();
    }
    expect(document.querySelector('.rules script, [data-html]')).toBeNull();
  });
});
