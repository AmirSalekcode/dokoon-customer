import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastHost } from '@/components/base/Toast';
import { http, HttpResponse } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, resetAdminMock } from '../mocks/handlers';
import { PayoutAccountDialog } from './PayoutAccountDialog';
import SettlementsPage from './SettlementsPage';

const SHEBA = 'IR820540102680020817909002';
const confirm = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
  const dialog = within(await screen.findByRole('dialog'));
  await user.type(dialog.getByLabelText(/دلیل/), 'بررسی در سامانه‌ی بانک');
  await user.type(dialog.getByLabelText(/رمز عبور/), DEMO_PASSWORD);
  await user.click(dialog.getByRole('button', { name: label }));
};

// D-260: the owner of a Sheba is checked by hand; a large payout needs two super admins.
describe('payout accounts and the second approver', () => {
  let uninstall = () => {};
  const mount = (...extra: Parameters<typeof installMockFetch>[0]) => {
    uninstall = installMockFetch([...extra, ...adminHandlers]);
  };
  beforeEach(() => {
    resetAdminMock();
    document.cookie = 'dk_mock_admin=a1; Path=/';
    history.replaceState(null, '', '/');
    useAdminSession.setState({
      status: 'signedIn',
      me: { id: 'a1', name: 'مدیر', email: 'a@b.ir', role: 'super', city: null },
    });
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('shows the full Sheba only on request and records the checked owner', async () => {
    let sent: Record<string, unknown> = {};
    const base = { kind: 'couriers', id: 'k3', name: 'امیر نوری' };
    mount(
      http.get('*/v1/admin/payout-accounts/couriers/k3', () =>
        HttpResponse.json({ ...base, shebaMasked: 'IR82••••02', bank: 'بانک پارسیان', verified: false }),
      ),
      http.post('*/v1/admin/payout-accounts/couriers/k3/reveal', () => HttpResponse.json({ value: SHEBA })),
      http.put('*/v1/admin/payout-accounts/couriers/k3', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...base, verified: true });
      }),
    );
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(
      <PayoutAccountDialog
        target={{ kind: 'couriers', id: 'k3', name: 'امیر نوری' }}
        onClose={() => {}}
        onDone={onDone}
      />,
    );
    expect(await screen.findByText('IR82••••02')).toBeInTheDocument();
    expect(screen.getByLabelText('شماره‌ی شبا')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: /نمایش شبای کامل/ }));
    await vi.waitFor(() => expect(screen.getByLabelText('شماره‌ی شبا')).toHaveValue(SHEBA));
    await user.type(screen.getByLabelText('نام صاحب حساب'), 'امیر نوری');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ثبت بررسی');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent).toMatchObject({ sheba: SHEBA, holderName: 'امیر نوری' });
  });

  it('a payout without a checked account stays in the form with the reason', async () => {
    mount(
      http.post('*/v1/admin/settlements/:id/payout', () =>
        HttpResponse.json(
          { code: 'PAYOUT_ACCOUNT_UNAVAILABLE', message: 'No verified account.' },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    render(
      <>
        <SettlementsPage kind="COURIER" />
        <ToastHost />
      </>,
    );
    expect(await screen.findByRole('button', { name: 'بررسی شبا امیر نوری' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'کپی شبا امیر نوری' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'ثبت واریز امیر نوری' }));
    await confirm(user, 'ثبت واریز');
    expect(await screen.findByRole('alert')).toHaveTextContent('اول صاحب شبا');
  });
});
