import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';
import { mockCodes, previewFor } from '../mocks/marketing';
import { BRAND } from '@/brand';

describe('discount codes (mock API)', () => {
  let uninstall: () => void;
  const open = async () => {
    history.replaceState(null, '', '/discount-codes');
    render(<AdminApp />);
    return screen.findByRole('table', { name: 'کدهای تخفیف' });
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
  const rowOf = (table: HTMLElement, code: string) => within(table).getByText(code).closest('tr')!;

  it('lists payer, usage and a status from the server fields', async () => {
    const table = await open();
    await within(table).findByText('YALDA20');
    expect(within(rowOf(table, 'YALDA20')).getByText(BRAND.name)).toBeInTheDocument();
    expect(within(rowOf(table, 'YALDA20')).getByText('فعال', { selector: 'span' })).toBeInTheDocument();
    expect(within(rowOf(table, 'NAPEL15')).getByText(/رستوران: پیتزا ناپل/)).toBeInTheDocument();
    expect(within(rowOf(table, 'NAPEL15')).getByText('تمام‌شده')).toBeInTheDocument();
    expect(within(rowOf(table, 'AZAR10')).getByText('منقضی')).toBeInTheDocument();
  });

  it('a personal refund code shows customer, linked order and creator, and has no on/off switch', async () => {
    const user = userEvent.setup();
    const table = await open();
    const row = rowOf(table, 'REF8K2QX');
    expect(within(row).getByText(/مریم احمدی/)).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'سفارش ۱۰۴۲' })).toHaveAttribute('href', '/order?id=o1042');
    expect(within(row).queryByRole('button', { name: /فعال کردن|غیرفعال کردن/ })).toBeNull();
    // filter «کد شخصی بازپرداخت»
    await user.selectOptions(screen.getByLabelText('نمایش'), 'PERSONAL_REFUND');
    await waitFor(() =>
      expect(within(screen.getByRole('table', { name: 'کدهای تخفیف' })).queryByText('YALDA20')).toBeNull(),
    );
    expect(screen.getByText('REF8K2QX')).toBeInTheDocument();
  });

  it('shows the usage report of a code', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'مصرف YALDA20' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('table', { name: 'مصرف کد' })).toBeInTheDocument();
    expect(within(dialog).getAllByRole('link')).toHaveLength(3);
  });

  it('switches a campaign code off', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'غیرفعال کردن YALDA20' }));
    await waitFor(() => expect(mockCodes().find((c) => c.code === 'YALDA20')?.enabled).toBe(false));
  });

  it('the preview numbers come from the server for both payers (§6.B rows)', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'کد جدید' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('مقدار'), '10');
    const box = await within(dialog).findByRole('table', { name: 'پیش‌نمایش سهم‌ها' });
    // Dokoon pays 10 % of 500 000: restaurant share 550 000 − 66 000 = 484 000
    expect(within(box).getByText(/۴۸۴٬۰۰۰/)).toBeInTheDocument();
    expect(within(box).getAllByText(/۵۰٬۰۰۰/).length).toBeGreaterThan(0);
    await user.selectOptions(within(dialog).getByLabelText(/تخفیف از حساب/), 'RESTAURANT');
    // the restaurant pays: gross 500 000 → commission 60 000 → share 440 000
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'پیش‌نمایش سهم‌ها' })).getByText(/۴۴۰٬۰۰۰/),
      ).toBeInTheDocument(),
    );
    expect(previewFor({ payer: 'LOGHMECHI', type: 'PERCENT', value: 10 })).toMatchObject({
      restaurantShare: 484_000,
      loghmechiCost: 50_000,
    });
    expect(previewFor({ payer: 'RESTAURANT', type: 'PERCENT', value: 10 })).toMatchObject({
      restaurantShare: 440_000,
      loghmechiCost: 0,
    });
  });

  it('refuses a bad code and sends nothing', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'کد جدید' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('کد'), 'A-1');
    await user.click(within(dialog).getByRole('button', { name: 'ساخت کد' }));
    expect(await within(dialog).findByText(/کد را با ۴ تا ۲۰ حرف/)).toBeInTheDocument();
    expect(within(dialog).getByText('روز انقضا را انتخاب کنید.')).toBeInTheDocument();
    expect(mockCodes()).toHaveLength(4);
  });

  it('creates a campaign code, and says so when the code is taken', async () => {
    const user = userEvent.setup();
    await open();
    const fill = async (code: string) => {
      await user.click(await screen.findByRole('button', { name: 'کد جدید' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText('کد'), code);
      await user.type(within(dialog).getByLabelText('مقدار'), '15');
      const days = within(within(dialog).getByRole('group', { name: 'روز انقضا' }))
        .getAllByRole('button')
        .filter((b) => !(b as HTMLButtonElement).disabled && !/ماه/.test(b.getAttribute('aria-label') ?? ''));
      await user.click(days[days.length - 1]);
      await user.click(within(dialog).getByRole('button', { name: 'ساخت کد' }));
      return dialog;
    };
    const dialog = await fill('nowruz15');
    await waitFor(() =>
      expect(mockCodes()[0]).toMatchObject({ code: 'NOWRUZ15', payer: 'LOGHMECHI', value: 15 }),
    );
    expect(mockAudit()[0]).toMatchObject({ action: 'CODE_CREATED' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(dialog).not.toBeInTheDocument();
    expect(await screen.findByText('NOWRUZ15')).toBeInTheDocument();
    const again = await fill('YALDA20');
    await waitFor(() => expect(mockCodes().filter((c) => c.code === 'YALDA20')).toHaveLength(1));
    expect(await within(again).findByText(/قبلاً ساخته شده/)).toBeInTheDocument();
    expect(mockCodes().filter((c) => c.code === 'YALDA20')).toHaveLength(1);
  });
});
