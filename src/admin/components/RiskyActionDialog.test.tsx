import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastHost } from '@/components/base/Toast';
import { useAdminSession } from '../auth/session';
import { RiskyActionDialog, type RiskResult, type RiskyActionDialogProps } from './RiskyActionDialog';

const REASON = 'مشتری سفارش را دریافت نکرد';
const answer = (status: number, error?: unknown): RiskResult => ({
  response: new Response(null, { status: status === 204 ? 204 : status }),
  error,
});

function setup(submit: RiskyActionDialogProps['submit']) {
  const props = {
    title: 'بازپرداخت سفارش',
    text: 'مبلغ به همان کارت پرداخت برمی‌گردد.',
    changes: [{ label: 'وضعیت پرداخت', before: 'پرداخت‌شده', after: 'بازپرداخت‌شده' }],
    confirmLabel: 'ثبت بازپرداخت',
    submit: vi.fn(submit),
    successMessage: 'بازپرداخت ثبت شد.',
    onDone: vi.fn(),
    onClose: vi.fn(),
    onReload: vi.fn(),
  };
  render(
    <>
      <RiskyActionDialog {...props} />
      <ToastHost />
    </>,
  );
  return props;
}

async function fill(user: ReturnType<typeof userEvent.setup>, reason = REASON, password = 'Dokoon@1405') {
  if (reason) await user.type(screen.getByLabelText('دلیل (در گزارش فعالیت ثبت می‌شود)'), reason);
  if (password)
    await user.type(screen.getByLabelText('برای تأیید، رمز عبور خود را دوباره وارد کنید'), password);
}
const confirm = () => screen.getByRole('button', { name: 'ثبت بازپرداخت' });

describe('RiskyActionDialog', () => {
  it('shows the before/after summary passed in as data', () => {
    setup(async () => answer(204));
    const dialog = screen.getByRole('dialog', { name: 'بازپرداخت سفارش' });
    expect(dialog).toHaveTextContent('وضعیت پرداخت');
    expect(dialog).toHaveTextContent('پرداخت‌شده');
    expect(dialog).toHaveTextContent('بازپرداخت‌شده');
  });

  it('a reason under 10 characters or no password sends nothing', async () => {
    const user = userEvent.setup();
    const p = setup(async () => answer(204));
    await fill(user, 'کوتاه     ', '');
    await user.click(confirm());
    expect(screen.getByText('دلیل را دست‌کم با ۱۰ نویسه بنویسید.')).toBeInTheDocument();
    expect(screen.getByText('برای تأیید، رمز عبور خود را وارد کنید.')).toBeInTheDocument();
    expect(p.submit).not.toHaveBeenCalled();
  });

  it('a double click sends one request; the same key is kept for a retry', async () => {
    const user = userEvent.setup();
    let release!: (r: RiskResult) => void;
    const p = setup(
      () =>
        new Promise<RiskResult>((r) => {
          release = r;
        }),
    );
    await fill(user);
    await user.dblClick(confirm());
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(confirm()).toBeDisabled();
    release(answer(500, { message: 'خطای سرور' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('خطای سرور');

    await user.click(confirm());
    expect(p.submit).toHaveBeenCalledTimes(2);
    const [first, second] = p.submit.mock.calls;
    expect(first[0]).toEqual({ reason: REASON, password: 'Dokoon@1405' });
    expect(first[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(second[1]).toBe(first[1]);
  });

  it('success → toast and done', async () => {
    const user = userEvent.setup();
    const p = setup(async () => answer(204));
    await fill(user);
    await user.click(confirm());
    await waitFor(() => expect(p.onDone).toHaveBeenCalledOnce());
  });

  it('wrong password → inline error on the password field, which is cleared', async () => {
    const user = userEvent.setup();
    const p = setup(async () => answer(400, { code: 'CONFIRM_PASSWORD_INVALID', message: 'x' }));
    await fill(user);
    await user.click(confirm());
    expect(await screen.findByText('رمز عبور نادرست است.')).toBeInTheDocument();
    expect(screen.getByLabelText('برای تأیید، رمز عبور خود را دوباره وارد کنید')).toHaveValue('');
    expect(p.onDone).not.toHaveBeenCalled();
  });

  it.each([409, 412])('%i → «این مورد هم‌زمان تغییر کرد» and reload', async (status) => {
    const user = userEvent.setup();
    const p = setup(async () => answer(status, { code: 'CONFLICT' }));
    await fill(user);
    await user.click(confirm());
    expect(await screen.findByRole('alert')).toHaveTextContent('این مورد هم‌زمان تغییر کرد');
    expect(screen.queryByRole('button', { name: 'ثبت بازپرداخت' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'بارگذاری دوباره' }));
    expect(p.onReload).toHaveBeenCalledOnce();
    expect(p.onClose).toHaveBeenCalledOnce();
  });

  it('423 locked → signed out', async () => {
    const user = userEvent.setup();
    useAdminSession.setState({
      status: 'signedIn',
      me: { id: 'a1', name: 'الف', email: 'a@b.ir', role: 'super', city: null },
    });
    setup(async () => answer(423, { code: 'LOCKED' }));
    await fill(user);
    await user.click(confirm());
    await waitFor(() => expect(useAdminSession.getState().status).toBe('signedOut'));
  });

  it('a lost connection keeps the dialog open to try again', async () => {
    const user = userEvent.setup();
    setup(async () => {
      throw new TypeError('Failed to fetch');
    });
    await fill(user);
    await user.click(confirm());
    expect(await screen.findByRole('alert')).toHaveTextContent('اتصال برقرار نشد');
    expect(confirm()).toBeEnabled();
  });
});
