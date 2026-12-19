import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, DEMO_PASSWORD, mockAudit, mockCouriers, resetAdminMock } from '../mocks/handlers';

const REASON = 'گزارش تخلف از چند مشتری';

describe('admin couriers (mock API)', () => {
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

  it('online filter lists only couriers on shift, kept in the URL', async () => {
    history.replaceState(null, '', '/couriers?status=online');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('رضا کاظمی')).toBeInTheDocument();
    expect(within(table).queryByText('مهدی صالحی')).toBeNull();
    expect(within(table).queryByText('امید توکلی')).toBeNull();
  });

  it('a city admin only sees its own city', async () => {
    signIn('a2');
    history.replaceState(null, '', '/couriers');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('رضا کاظمی')).toBeInTheDocument();
    expect(within(table).queryByText('پیمان نوری')).toBeNull();
  });

  it('suspends through the risky dialog and writes the audit entry', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/couriers');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'تعلیق رضا کاظمی' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), 'wrong-password');
    await user.click(within(dialog).getByRole('button', { name: 'تعلیق پیک' }));
    expect(await within(dialog).findByText('رمز عبور نادرست است.')).toBeInTheDocument();
    expect(mockCouriers()[0].status).toBe('ACTIVE');
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'تعلیق پیک' }));
    await waitFor(() => expect(mockCouriers()[0]).toMatchObject({ status: 'SUSPENDED', online: false }));
    expect(mockAudit()[0]).toMatchObject({ action: 'COURIER_SUSPENDED', reason: REASON });
  });

  it('profile: masked Sheba, documents with expiry badges from their dates', async () => {
    history.replaceState(null, '', '/courier?id=c2');
    render(<AdminApp />);
    await screen.findByRole('heading', { level: 2, name: 'مهدی صالحی' });
    expect(screen.getByText('IR38**************************47')).toBeInTheDocument();
    const docs = within(screen.getByRole('list', { name: 'مدارک' }));
    const row = (label: string) => docs.getByText(label).closest('li') as HTMLElement;
    expect(within(row('کارت ملی')).getByText('بدون تاریخ انقضا')).toBeInTheDocument();
    expect(within(row('گواهینامه')).getByText('منقضی')).toBeInTheDocument();
    expect(within(row('بیمه‌ی موتور')).getByText(/رو به انقضا|منقضی|معتبر/)).toBeInTheDocument();
  });

  it("a city admin cannot open another city's courier", async () => {
    signIn('a2');
    history.replaceState(null, '', '/courier?id=c4');
    render(<AdminApp />);
    expect(await screen.findByText(/پیدا نشد یا به آن دسترسی ندارید/)).toBeInTheDocument();
  });
});
