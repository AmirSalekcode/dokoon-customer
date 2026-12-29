import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';

// D-262: public texts, review queue, hand-paid refunds and closing a statement.
describe('content, reviews, refunds and statements (mock API)', () => {
  let uninstall: () => void;
  const open = (path: string, id = 'a1') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
    history.replaceState(null, '', path);
    render(<AdminApp />);
    return userEvent.setup();
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), 'طبق تصمیم جلسه‌ی مدیریت');
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: label }));
  };
  beforeEach(() => {
    resetAdminMock();
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('publishes the partner terms with a reason and the password', async () => {
    const user = open('/content');
    expect(await screen.findByText(/این متن هنوز منتشر نشده است/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'انتشار نسخه‌ی تازه' }));
    expect(screen.getByRole('alert')).toHaveTextContent('عنوان و متن را بنویسید');
    await user.type(screen.getByLabelText('متن'), 'شرایط همکاری');
    await user.click(screen.getByRole('button', { name: 'انتشار نسخه‌ی تازه' }));
    await confirm(user, 'انتشار');
    await vi.waitFor(() => expect(screen.queryByText(/هنوز منتشر نشده/)).toBeNull());
    expect(screen.getByLabelText('متن')).toHaveValue('شرایط همکاری');
    expect(JSON.stringify(mockAudit())).toContain('partner_terms_published');
  });

  it('edits the customer questions; a city admin has no access to the texts', async () => {
    const user = open('/content');
    await user.click(await screen.findByRole('button', { name: 'پرسش‌های مشتری' }));
    await user.click(await screen.findByRole('button', { name: 'پرسش تازه' }));
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(screen.getByRole('alert')).toHaveTextContent('خالی نباشد');
    await user.type(screen.getByLabelText('سؤال ۲'), 'پرداخت نقدی دارید؟');
    await user.type(screen.getByLabelText('پاسخ ۲'), 'بله');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await screen.findByText('پرسش‌ها ذخیره شد.')).toBeInTheDocument();
  });

  it('keeps a city admin away from the public texts', async () => {
    open('/content', 'a2');
    expect(await screen.findByRole('heading', { name: 'اجازه‌ی دسترسی ندارید' })).toBeInTheDocument();
  });

  it('publishes a waiting review and saves the banned words', async () => {
    const user = open('/reviews');
    expect(await screen.findByText('غذا سرد بود')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'تأیید و انتشار' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('دلیل'), 'نظر محترمانه است');
    await user.click(within(dialog).getByRole('button', { name: 'تأیید و انتشار' }));
    expect(await screen.findByText('نظری در این وضعیت نیست')).toBeInTheDocument();
    const words = await screen.findByLabelText(/کلمه‌های ممنوع/);
    await user.clear(words);
    await user.type(words, 'الف، ب');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    await vi.waitFor(() => expect(words).toHaveValue('الف\nب'));
  });

  it('records the bank reference of a refund paid by hand', async () => {
    const user = open('/payments/refunds');
    await user.click(await screen.findByRole('button', { name: 'ثبت انجام' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('شماره‌ی پیگیری بانک'), '12');
    await user.click(dialog.getByRole('button', { name: 'ثبت بازپرداخت' }));
    expect(dialog.getByText('شماره‌ی پیگیری بانک را کامل بنویسید.')).toBeInTheDocument();
    await user.type(dialog.getByLabelText('شماره‌ی پیگیری بانک'), '3456');
    await user.click(dialog.getByRole('button', { name: 'ثبت بازپرداخت' }));
    expect(await screen.findByText('بازپرداختی در این وضعیت نیست')).toBeInTheDocument();
  });

  it('closes a finished period of a fleet once', async () => {
    const user = open('/fleets');
    const close = async () => {
      await user.click(await screen.findByRole('button', { name: 'بستن تسویه ناوگان مرکز' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByLabelText('دوره')).toHaveTextContent('تا');
      await user.click(within(dialog).getByRole('button', { name: 'ادامه' }));
      await confirm(user, 'بستن تسویه');
    };
    await close();
    expect(await screen.findByText(/صورت‌حساب بسته شد/)).toBeInTheDocument();
    await close();
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
  });
});
