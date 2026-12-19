import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, mockRequests, resetAdminMock, viewUrlState } from '../mocks/handlers';

describe('registration requests (mock API)', () => {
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

  it('the kind tab switches between restaurant and courier requests', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/requests/restaurants');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('رستوران گل‌سرخ')).toBeInTheDocument();
    expect(within(table).queryByText('کیان صالحی')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'پیک‌ها' }));
    expect(await screen.findByRole('link', { name: 'بررسی مدارک کیان صالحی' })).toBeInTheDocument();
    expect(location.pathname).toBe('/requests/couriers');
  });

  it('a city admin only sees its own city', async () => {
    signIn('a2');
    history.replaceState(null, '', '/requests/couriers');
    render(<AdminApp />);
    expect(await screen.findByRole('link', { name: 'بررسی مدارک کیان صالحی' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'بررسی مدارک امید رحیمی' })).toBeNull();
  });

  async function open(id: string) {
    history.replaceState(null, '', `/request?id=${id}`);
    render(<AdminApp />);
    await screen.findByRole('heading', { level: 2 });
  }

  it('documents are rendered from the data, each request with its own list', async () => {
    await open('q2');
    const docs = within(screen.getByRole('list', { name: 'مدارک' }));
    expect(docs.getAllByRole('listitem')).toHaveLength(2);
    expect(docs.getByText('پروانه‌ی کسب')).toBeInTheDocument();
    expect(docs.getByText('IR••••••••••••••••••••42')).toBeInTheDocument();
    expect(docs.queryByText('عکس واحد')).toBeNull();
  });

  it('opening a document asks for a fresh signed URL and the view is logged by the server', async () => {
    const user = userEvent.setup();
    await open('q2');
    await user.click(screen.getByRole('button', { name: 'مشاهده‌ی پروانه‌ی کسب' }));
    const img = await screen.findByRole('img', { name: 'پروانه‌ی کسب' });
    expect(img).toHaveAttribute(
      'src',
      expect.stringMatching(/^https:\/\/files\.dokoon\.example\/doc\/q2-license\.svg/),
    );
    expect(viewUrlState.calls).toBe(1);
    expect(mockAudit()[0]).toMatchObject({ action: 'DOCUMENT_VIEWED' });
    await user.click(screen.getByRole('button', { name: 'بستن' }));
    await user.click(screen.getByRole('button', { name: 'مشاهده‌ی پروانه‌ی کسب' }));
    await waitFor(() => expect(viewUrlState.calls).toBe(2));
  });

  it('an already expired URL is replaced by a new one', async () => {
    viewUrlState.expireFirst = true;
    const user = userEvent.setup();
    await open('q2');
    await user.click(screen.getByRole('button', { name: 'مشاهده‌ی پروانه‌ی کسب' }));
    await waitFor(() => expect(viewUrlState.calls).toBe(2));
    expect(await screen.findByRole('img', { name: 'پروانه‌ی کسب' })).toHaveAttribute(
      'src',
      expect.stringContaining('sig=2'),
    );
  });

  it('a picture that fails to load (URL expired at the storage) is fetched again, then gives up with a retry', async () => {
    const user = userEvent.setup();
    await open('q2');
    await user.click(screen.getByRole('button', { name: 'مشاهده‌ی پروانه‌ی کسب' }));
    for (let i = 1; i <= 3; i++) {
      const img = await screen.findByRole('img', { name: 'پروانه‌ی کسب' });
      await waitFor(() => expect(img).toHaveAttribute('src', expect.stringContaining(`sig=${i}`)));
      fireEvent.error(img);
    }
    expect(await screen.findByRole('alert')).toHaveTextContent('مدرک باز نشد');
    await user.click(screen.getByRole('button', { name: 'دریافت لینک تازه' }));
    expect(await screen.findByRole('img', { name: 'پروانه‌ی کسب' })).toBeInTheDocument();
  });

  it('reject needs a reason; the reason is stored and the request leaves the pending list', async () => {
    const user = userEvent.setup();
    await open('q1');
    await user.click(screen.getByRole('button', { name: 'رد درخواست' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'رد درخواست' }));
    expect(await within(dialog).findByText(/دلیل رد را دست‌کم/)).toBeInTheDocument();
    expect(mockRequests()[0].status).toBe('PENDING');
    await user.type(within(dialog).getByLabelText('دلیل رد'), 'پروانه‌ی کسب خوانا نیست');
    await user.click(within(dialog).getByRole('button', { name: 'رد درخواست' }));
    await waitFor(() =>
      expect(mockRequests()[0]).toMatchObject({
        status: 'REJECTED',
        rejectReason: 'پروانه‌ی کسب خوانا نیست',
      }),
    );
    expect(mockAudit()[0]).toMatchObject({ action: 'REGISTRATION_REJECTED' });
    await waitFor(() => expect(location.pathname).toBe('/requests/restaurants'));
  });

  it('approve activates the applicant', async () => {
    const user = userEvent.setup();
    await open('q3');
    await user.click(screen.getByRole('button', { name: 'تأیید و فعال‌سازی' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'تأیید و فعال‌سازی' }));
    await waitFor(() => expect(mockRequests()[2].status).toBe('APPROVED'));
    await waitFor(() => expect(location.pathname).toBe('/requests/couriers'));
  });

  it("a city admin cannot open another city's request", async () => {
    signIn('a2');
    history.replaceState(null, '', '/request?id=q4');
    render(<AdminApp />);
    expect(await screen.findByText(/پیدا نشد یا به آن دسترسی ندارید/)).toBeInTheDocument();
  });
});
