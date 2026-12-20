import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { gatewayMock, mockGateways } from '../mocks/finance';
import { adminHandlers, DEMO_PASSWORD, mockAudit, resetAdminMock } from '../mocks/handlers';
import { parseGateway } from '../validation/gateway';

const REASON = 'طبق هماهنگی با پشتیبانی درگاه';

describe('payment gateways (mock API)', () => {
  let uninstall: () => void;
  const open = async () => {
    history.replaceState(null, '', '/gateways');
    render(<AdminApp />);
    return screen.findByRole('table', { name: 'درگاه‌های پرداخت' });
  };
  const confirm = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/دلیل/), REASON);
    await user.type(within(dialog).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: label }));
    return dialog;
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

  it('lists status, default, masked merchant and the in-flight count from the server', async () => {
    const table = await open();
    expect(await within(table).findByText(/درگاه اصلی/)).toBeInTheDocument();
    expect(within(table).getByText(/\(پیش‌فرض\)/)).toBeInTheDocument();
    expect(within(table).getByText('••••••••••3f9a')).toBeInTheDocument();
    expect(within(table).getByText('آزمایشی')).toBeInTheDocument();
    expect(within(table).queryByText(/secret|کلید/)).toBeNull();
  });

  it('«فعال» is disabled until a connection test passes, then it activates', async () => {
    const user = userEvent.setup();
    await open();
    const activate = await screen.findByRole('button', { name: 'فعال کردن درگاه آزمایشی' });
    expect(activate).toBeDisabled();
    gatewayMock.testOk = false;
    await user.click(screen.getByRole('button', { name: 'تست اتصال درگاه آزمایشی' }));
    expect(await screen.findByText('درگاه پاسخ نداد.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'فعال کردن درگاه آزمایشی' })).toBeDisabled();
    gatewayMock.testOk = true;
    mockGateways()[2].tested = true; // a passing test sets this on the server
    await user.click(screen.getByRole('button', { name: 'تست اتصال درگاه آزمایشی' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'فعال کردن درگاه آزمایشی' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'فعال کردن درگاه آزمایشی' }));
    await confirm(user, 'فعال‌سازی');
    await waitFor(() => expect(mockGateways()[2].status).toBe('ACTIVE'));
    expect(mockAudit()[0]).toMatchObject({ action: 'GATEWAY_STATUS', reason: REASON });
  });

  it('the default gateway cannot be deactivated or archived (client guard)', async () => {
    await open();
    expect(await screen.findByRole('button', { name: 'غیرفعال کردن درگاه اصلی' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'بایگانی درگاه اصلی' })).toBeDisabled();
  });

  it('the server 409 wins when the client was out of date (last default)', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'غیرفعال کردن درگاه پشتیبان' }));
    // the only other active gateway got deactivated elsewhere: the server refuses
    mockGateways()[0].status = 'OFF';
    const dialog = await confirm(user, 'غیرفعال‌سازی');
    expect(await within(dialog).findByText(/همیشه باید یک درگاه فعال/)).toBeInTheDocument();
    expect(mockGateways()[1].status).toBe('ACTIVE');
  });

  it('archive is refused while payments or refunds are in flight, with the server message and count', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'بایگانی درگاه پشتیبان' }));
    const dialog = await confirm(user, 'بایگانی');
    expect(await within(dialog).findByText(/2 پرداخت یا بازپرداخت در جریان/)).toBeInTheDocument();
    expect(mockGateways()).toHaveLength(3);
  });

  it('an idle gateway can be archived', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'بایگانی درگاه آزمایشی' }));
    await confirm(user, 'بایگانی');
    await waitFor(() => expect(mockGateways().map((g) => g.id)).toEqual(['g1', 'g2']));
  });

  it('the secret field is empty on edit and an empty secret sends nothing', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'ویرایش درگاه اصلی' }));
    const form = await screen.findByRole('dialog');
    expect(within(form).getByLabelText('کلید خصوصی')).toHaveValue('');
    expect(within(form).getByLabelText(/شناسه‌ی پذیرنده/)).toHaveValue('');
    const fee = within(form).getByLabelText('کارمزد درگاه');
    await user.clear(fee);
    await user.type(fee, '1.5');
    await user.click(within(form).getByRole('button', { name: 'ادامه' }));
    const dialog = await confirm(user, 'ثبت ویرایش');
    await waitFor(() => expect(mockGateways()[0].feePercent).toBe(1.5));
    expect(dialog).toBeTruthy();
    expect(gatewayMock.lastBody).not.toHaveProperty('secret');
    expect(gatewayMock.lastBody).not.toHaveProperty('merchantId');
  });

  it('a new gateway is created as TEST with write-only keys', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'درگاه جدید' }));
    const form = await screen.findByRole('dialog');
    await user.type(within(form).getByLabelText('نام نمایشی'), 'درگاه سوم');
    await user.type(within(form).getByLabelText(/شناسه‌ی پذیرنده/), 'MERCHANT-1234');
    await user.type(within(form).getByLabelText('کلید خصوصی'), 'super-secret-key');
    await user.click(within(form).getByRole('button', { name: 'ادامه' }));
    await confirm(user, 'ساخت درگاه');
    await waitFor(() => expect(mockGateways()).toHaveLength(4));
    expect(mockGateways()[3]).toMatchObject({ status: 'TEST', tested: false, merchantMasked: '••••••1234' });
    expect(JSON.stringify(mockGateways())).not.toContain('super-secret-key');
    expect(await screen.findByText('درگاه سوم')).toBeInTheDocument();
  });

  it('a city admin cannot open the page', async () => {
    document.cookie = 'dk_mock_admin=a2; Path=/';
    history.replaceState(null, '', '/gateways');
    render(<AdminApp />);
    await waitFor(() => expect(screen.queryByRole('table', { name: 'درگاه‌های پرداخت' })).toBeNull());
  });
});

describe('gateway form bounds', () => {
  const f = { name: 'درگاه', provider: 'zibal', merchantId: 'ABC-123456', secret: 'longenough', fee: '1' };
  it('create needs both keys; edit lets them stay empty', () => {
    expect(parseGateway({ ...f, secret: '' }, 'create')).toMatchObject({ ok: false });
    expect(parseGateway({ ...f, merchantId: '', secret: '' }, 'edit')).toMatchObject({ ok: true });
  });
  it.each(['-1', '10.5', '11', 'x', '1.234'])('rejects fee %s', (fee) => {
    expect(parseGateway({ ...f, fee }, 'create')).toMatchObject({ ok: false });
  });
  it('rejects a short secret and a bad merchant id', () => {
    expect(parseGateway({ ...f, secret: 'short' }, 'create')).toMatchObject({ ok: false });
    expect(parseGateway({ ...f, merchantId: 'bad id!' }, 'create')).toMatchObject({ ok: false });
  });
});
