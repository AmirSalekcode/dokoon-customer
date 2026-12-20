import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';
import { marketingMock, mockBanners } from '../mocks/marketing';
import BannersPage from './BannersPage';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('banners (mock API)', () => {
  let uninstall: () => void;
  const signIn = (id: 'a1' | 'a2') => {
    document.cookie = `dk_mock_admin=${id}; Path=/`;
  };
  const open = async () => {
    history.replaceState(null, '', '/banners');
    render(<AdminApp />);
    return screen.findByRole('table', { name: 'بنرها' });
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
  const rowOf = (table: HTMLElement, title: string) => within(table).getByText(title).closest('tr')!;

  it('derives active / scheduled / ended / off from the dates and the switch', async () => {
    const table = await open();
    await within(table).findByText('تخفیف شب یلدا');
    expect(within(rowOf(table, 'تخفیف شب یلدا')).getByText('فعال', { selector: 'span' })).toBeInTheDocument();
    expect(within(rowOf(table, 'جشنواره‌ی پیتزا')).getByText('زمان‌بندی‌شده')).toBeInTheDocument();
    expect(within(rowOf(table, 'منوی پاییزی')).getByText('پایان‌یافته')).toBeInTheDocument();
    expect(
      within(rowOf(table, 'ارسال رایگان اولین سفارش')).getByText('غیرفعال', { selector: 'span' }),
    ).toBeInTheDocument();
  });

  it('shows the destination as a name, never as a link, and an ended banner has no actions', async () => {
    const table = await open();
    expect(await within(table).findByText('رستوران رستوران سنتی شهرضا')).toBeInTheDocument();
    expect(within(table).getByText('دسته‌ی پیتزا')).toBeInTheDocument();
    expect(within(rowOf(table, 'منوی پاییزی')).queryByRole('button')).toBeNull();
    expect(within(table).queryByRole('link')).toBeNull();
  });

  it('the form has no free-text URL field — the destination comes from lists', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'بنر جدید' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('input[type="url"]')).toBeNull();
    expect(within(dialog).queryByLabelText(/آدرس|لینک|URL/i)).toBeNull();
    expect(within(dialog).getByLabelText('وقتی مشتری روی بنر می‌زند کجا برود؟')).toBeInstanceOf(
      HTMLSelectElement,
    );
  });

  it('refuses an incomplete form with Persian messages and sends nothing', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'بنر جدید' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'ساخت بنر' }));
    expect(await within(dialog).findByText('عکس بنر را بارگذاری کنید.')).toBeInTheDocument();
    expect(within(dialog).getByText(/عنوان را بین/)).toBeInTheDocument();
    expect(within(dialog).getByText('روز پایان را انتخاب کنید.')).toBeInTheDocument();
    expect(mockBanners()).toHaveLength(5);
  });

  it('creates a banner: uploads the checked image, then saves the day range and destination', async () => {
    const user = userEvent.setup();
    useAdminSession.setState({
      status: 'signedIn',
      me: { id: 'a1', name: 'امیر', email: 'a@b.ir', role: 'super', city: null },
    });
    render(<BannersPage readSize={async () => ({ width: 1200, height: 400 })} />);
    await screen.findByRole('table', { name: 'بنرها' });
    await user.click(screen.getByRole('button', { name: 'بنر جدید' }));
    const dialog = await screen.findByRole('dialog');
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File([PNG], 'x.png', { type: 'image/png' }));
    await user.type(within(dialog).getByLabelText(/عنوان/), 'تخفیف تازه');
    const end = within(dialog).getByRole('group', { name: 'روز پایان نمایش' });
    const days = within(end)
      .getAllByRole('button')
      .filter((b) => !(b as HTMLButtonElement).disabled && !/ماه/.test(b.getAttribute('aria-label') ?? ''));
    await user.click(days[days.length - 1]);
    await user.selectOptions(within(dialog).getByLabelText('وقتی مشتری روی بنر می‌زند کجا برود؟'), 'cat');
    await user.selectOptions(await within(dialog).findByLabelText('کدام دسته؟'), 'pizza');
    await user.click(within(dialog).getByRole('button', { name: 'ساخت بنر' }));
    await waitFor(() => expect(mockBanners()[0]).toMatchObject({ title: 'تخفیف تازه', enabled: true }));
    expect(mockBanners()[0].destination).toMatchObject({ kind: 'cat', id: 'pizza' });
    expect(marketingMock.uploads).toBe(1);
    expect(mockAudit()[0]).toMatchObject({ action: 'BANNER_CREATED' });
    expect(await screen.findByText('تخفیف تازه')).toBeInTheDocument();
  });

  it('a city admin sees only its own city (no city column)', async () => {
    signIn('a2');
    const table = await open();
    await within(table).findByText('تخفیف شب یلدا');
    expect(within(table).queryByText('بنر نائین')).toBeNull();
    expect(within(table).queryByRole('columnheader', { name: 'شهر' })).toBeNull();
  });

  it('switches a banner off and the list follows the server', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'غیرفعال کردن تخفیف شب یلدا' }));
    await waitFor(() => expect(mockBanners().find((b) => b.id === 'b1')?.enabled).toBe(false));
    expect(await screen.findByRole('button', { name: 'فعال کردن تخفیف شب یلدا' })).toBeInTheDocument();
  });
});
