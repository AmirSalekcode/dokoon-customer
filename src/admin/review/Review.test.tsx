import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import {
  adminHandlers,
  DEMO_PASSWORD,
  mockAudit,
  mockPhotos,
  mockSheba,
  resetAdminMock,
} from '../mocks/handlers';

const REASON = 'مدارک بانکی بررسی و تطبیق داده شد';

describe('review queues (mock API)', () => {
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

  it('Sheba requests show old and new masked Sheba, holder, bank and the name match', async () => {
    history.replaceState(null, '', '/sheba-requests');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('IR64••••••••••••••••••5544')).toBeInTheDocument();
    expect(within(table).getByText('IR06••••••••••••••••••1234')).toBeInTheDocument();
    expect(within(table).getByText(/حامد احمدی · بانک ملت/)).toBeInTheDocument();
    expect(within(table).getByText('نامطابق')).toBeInTheDocument();
    expect(within(table).queryByText(/IR\d{24}/)).toBeNull();
  });

  it('approving a Sheba uses the risky dialog: wrong password refused, then it is approved and audited', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/sheba-requests');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'تأیید شبای کافه باغ' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), 'wrong-password');
    await user.click(within(dialog).getByRole('button', { name: 'تأیید تغییر شبا' }));
    expect(await within(dialog).findByText('رمز عبور نادرست است.')).toBeInTheDocument();
    expect(mockSheba()[0].status).toBe('PENDING');
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'تأیید تغییر شبا' }));
    await waitFor(() => expect(mockSheba()[0].status).toBe('APPROVED'));
    expect(mockAudit()[0]).toMatchObject({ action: 'SHEBA_APPROVED', reason: REASON });
    await waitFor(() => expect(screen.queryByText('کافه باغ')).toBeNull());
  });

  it('a mismatching holder name asks for a written reason; reject needs one too', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/sheba-requests');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'رد شبای مهدی احمدی' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'رد تغییر شبا' }));
    expect(await within(dialog).findByText(/دلیل را دست‌کم/)).toBeInTheDocument();
    expect(mockSheba()[1].status).toBe('PENDING');
    await user.click(within(dialog).getByRole('button', { name: 'انصراف' }));
    await user.click(screen.getByRole('button', { name: 'تأیید شبای مهدی احمدی' }));
    expect(await screen.findByText(/مطابق نیست؛ در دلیل بنویسید/)).toBeInTheDocument();
  });

  it('a city admin cannot open the Sheba queue (super only)', async () => {
    signIn('a2');
    history.replaceState(null, '', '/sheba-requests');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    expect(screen.queryByText('کافه باغ')).toBeNull();
  });

  it('dish photos: only the own city for a city admin, with no Sheba tab', async () => {
    signIn('a2');
    history.replaceState(null, '', '/dish-photos');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('چلوکباب برگ')).toBeInTheDocument();
    expect(within(table).queryByText('لاته')).toBeNull();
    expect(screen.queryByRole('group', { name: 'صف بررسی' })).toBeNull();
  });

  it('a photo can be approved, and a rejection needs a reason that is stored', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/dish-photos');
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'تأیید عکس چلوکباب برگ' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'تأیید عکس' }));
    await waitFor(() => expect(mockPhotos()[0].status).toBe('APPROVED'));
    expect(mockAudit()[0]).toMatchObject({ action: 'PHOTO_APPROVED' });

    await user.click(await screen.findByRole('button', { name: 'رد عکس پیتزا مخصوص' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'رد عکس' }));
    expect(await within(dialog).findByText(/دلیل رد را دست‌کم/)).toBeInTheDocument();
    expect(mockPhotos()[1].status).toBe('PENDING');
    await user.type(within(dialog).getByLabelText('دلیل رد'), 'عکس تار است');
    await user.click(within(dialog).getByRole('button', { name: 'رد عکس' }));
    await waitFor(() =>
      expect(mockPhotos()[1]).toMatchObject({ status: 'REJECTED', rejectReason: 'عکس تار است' }),
    );
  });
});
