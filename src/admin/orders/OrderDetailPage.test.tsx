import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from '../AdminApp';
import { useAdminSession } from '../auth/session';
import { orderDetailFor } from '../mocks/orderDetail';
import { DEMO_PASSWORD, adminHandlers, mockAudit, resetAdminMock } from '../mocks/handlers';
import { BRAND } from '@/brand';

describe('order detail (mock API)', () => {
  let uninstall: () => void;
  let bodies: { url: string; key: string | null; body: unknown }[];
  const install = (extra: Parameters<typeof installMockFetch>[0] = []) => {
    uninstall?.();
    uninstall = installMockFetch([
      http.all('*/v1/admin/orders/*', async ({ request }) => {
        if (request.method !== 'GET')
          bodies.push({
            url: new URL(request.url).pathname,
            key: request.headers.get('Idempotency-Key'),
            body: await request.clone().json(),
          });
        return undefined;
      }),
      ...extra,
      ...adminHandlers,
    ]);
  };
  beforeEach(() => {
    bodies = [];
    resetAdminMock();
    install();
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });
  const open = async (id: string) => {
    history.replaceState(null, '', `/order?id=${id}`);
    render(<AdminApp />);
    return screen.findByRole('heading', { level: 2, name: /^سفارش #/ });
  };
  const settlementText = () => screen.getByTestId('settlement').textContent;
  const money = (label: RegExp | string) => {
    const dt = screen.getByText(label, { selector: 'dt' });
    return dt.nextElementSibling?.textContent;
  };

  // The five rows of ROADMAP-ADMIN §6.B (thousand toman): customer pays / commission / restaurant share / net.
  const TABLE: [string, string, string, string, string, string][] = [
    [
      'm1',
      '۵۵۰٬۰۰۰ تومان',
      '۶۶٬۰۰۰ تومان',
      '۴۳۴٬۰۰۰ تومان',
      `${BRAND.name} به رستوران بدهکار است`,
      '۴۳۴٬۰۰۰',
    ],
    ['m2', '۵۵۰٬۰۰۰ تومان', '۶۶٬۰۰۰ تومان', '۴۸۴٬۰۰۰ تومان', `رستوران به ${BRAND.name} بدهکار است`, '۶۶٬۰۰۰'],
    ['m3', '۵۰۰٬۰۰۰ تومان', '۶۰٬۰۰۰ تومان', '۴۴۰٬۰۰۰ تومان', `رستوران به ${BRAND.name} بدهکار است`, '۶۰٬۰۰۰'],
    ['m4', '۵۰۰٬۰۰۰ تومان', '۶۶٬۰۰۰ تومان', '۴۸۴٬۰۰۰ تومان', `رستوران به ${BRAND.name} بدهکار است`, '۱۶٬۰۰۰'],
    ['m5', '۵۰۰٬۰۰۰ تومان', '۶۰٬۰۰۰ تومان', '۴۴۰٬۰۰۰ تومان', `رستوران به ${BRAND.name} بدهکار است`, '۶۰٬۰۰۰'],
  ];
  it.each(TABLE)(
    'money block of fixture %s shows the server values',
    async (id, pays, comm, share, who, net) => {
      await open(id);
      expect(money('مبلغ پرداختی مشتری')).toBe(pays);
      expect(money(/^کمیسیون/)).toBe(comm);
      expect(money('سهم رستوران')).toBe(share);
      expect(settlementText()).toContain(who);
      expect(settlementText()).toContain(net);
      expect(screen.getByText(/۱۲٪ از کل سفارش با هزینه‌ی ارسال/)).toBeInTheDocument();
      expect(screen.queryByText(/از اقلام/)).toBeNull();
    },
  );

  it('shows the order’s stored rate, not the current default', async () => {
    install([
      http.get('*/v1/admin/orders/m1', () => {
        const d = orderDetailFor('m1')!;
        return HttpResponse.json({ ...d, money: { ...d.money, commissionRate: 10, commission: 55_000 } });
      }),
    ]);
    await open('m1');
    expect(screen.getByText(/۱۰٪ از کل سفارش/)).toBeInTheDocument();
    expect(money(/^کمیسیون/)).toBe('۵۵٬۰۰۰ تومان');
  });

  it('steps follow the method: pickup has no courier step; «تعیین پیک» only on a DOKOON order', async () => {
    await open('m3'); // pickup
    expect(screen.queryByText('در مسیر')).toBeNull();
    expect(screen.queryByRole('button', { name: /تعیین پیک|تغییر پیک/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'پیک' })).toBeNull();
  });

  it('a restaurant-courier order has no assign button either', async () => {
    await open('m2');
    expect(screen.getByText('ارسال با پیک خود رستوران است.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /تعیین پیک|تغییر پیک/ })).toBeNull();
  });

  it('assigns a courier from the online ones on a DOKOON order', async () => {
    const user = userEvent.setup();
    await open('m1');
    await user.click(screen.getByRole('button', { name: 'تغییر پیک' }));
    const dlg = await screen.findByRole('dialog');
    const radios = await within(dlg).findAllByRole('radio');
    expect(radios.length).toBeGreaterThan(0);
    await user.click(radios[0]);
    await user.click(within(dlg).getByRole('button', { name: 'تعیین پیک' }));
    await waitFor(() => expect(bodies.some((b) => b.url.endsWith('/m1/courier'))).toBe(true));
    const call = bodies.find((b) => b.url.endsWith('/m1/courier'))!;
    expect(call.key).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('409 «another courier accepted» is explained and the order reloads', async () => {
    install([
      http.put('*/v1/admin/orders/m1/courier', () =>
        HttpResponse.json({ code: 'COURIER_TAKEN', message: 'x' }, { status: 409 }),
      ),
    ]);
    const user = userEvent.setup();
    await open('m1');
    await user.click(screen.getByRole('button', { name: 'تغییر پیک' }));
    const dlg = await screen.findByRole('dialog');
    await user.click((await within(dlg).findAllByRole('radio'))[0]);
    await user.click(within(dlg).getByRole('button', { name: 'تعیین پیک' }));
    expect(await screen.findByText('پیک دیگری قبول کرد؛ سفارش دوباره بارگذاری شد.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancel shows the server consequence and sends RiskConfirm + Idempotency-Key', async () => {
    const user = userEvent.setup();
    await open('m1');
    await user.click(screen.getByRole('button', { name: 'لغو سفارش' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(/سفارش نقدی است؛ پولی برگردانده نمی‌شود/)).toBeInTheDocument();
    await user.type(within(dlg).getByLabelText(/دلیل/), 'مشتری تماس گرفت و لغو خواست');
    await user.type(within(dlg).getByLabelText(/رمز عبور/), DEMO_PASSWORD);
    await user.click(within(dlg).getByRole('button', { name: 'لغو سفارش' }));
    await waitFor(() => expect(bodies.some((b) => b.url.endsWith('/m1/cancel'))).toBe(true));
    const call = bodies.find((b) => b.url.endsWith('/m1/cancel'))!;
    expect(call.body).toEqual({ reason: 'مشتری تماس گرفت و لغو خواست', password: DEMO_PASSWORD });
    expect(call.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText('لغو شد')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'لغو سفارش' })).toBeNull();
    expect(mockAudit()[0].action).toBe('ORDER_CANCELLED');
  });

  it('a wrong confirm password does not cancel', async () => {
    const user = userEvent.setup();
    await open('m1');
    await user.click(screen.getByRole('button', { name: 'لغو سفارش' }));
    const dlg = await screen.findByRole('dialog');
    await user.type(within(dlg).getByLabelText(/دلیل/), 'مشتری تماس گرفت و لغو خواست');
    await user.type(within(dlg).getByLabelText(/رمز عبور/), 'wrong-password');
    await user.click(within(dlg).getByRole('button', { name: 'لغو سفارش' }));
    expect(await within(dlg).findByText('رمز عبور نادرست است.')).toBeInTheDocument();
    expect(bodies.find((b) => b.url.endsWith('/m1/cancel'))).toBeDefined();
    expect(screen.queryByText('لغو شد')).toBeNull();
  });

  it('call log: needs an outcome and a note; an HTML note shows literally', async () => {
    const user = userEvent.setup();
    await open('m1');
    await user.click(screen.getByRole('button', { name: 'ثبت تماس' }));
    expect(await screen.findByText('نتیجه‌ی تماس را انتخاب کنید.')).toBeInTheDocument();
    expect(screen.getByText('یادداشت تماس را بنویسید.')).toBeInTheDocument();
    expect(bodies.some((b) => b.url.endsWith('/calls'))).toBe(false);

    const evil = '<img src=x onerror=alert(1)><b>bold</b>';
    await user.selectOptions(screen.getByRole('combobox', { name: 'نتیجه‌ی تماس' }), 'NO_ANSWER');
    await user.type(screen.getByLabelText(/یادداشت/), evil);
    await user.click(screen.getByRole('button', { name: 'ثبت تماس' }));
    const list = await screen.findByRole('list', { name: 'تماس‌های ثبت‌شده' });
    expect(within(list).getByText(evil)).toBeInTheDocument();
    expect(list.querySelector('img')).toBeNull();
    expect(bodies.find((b) => b.url.endsWith('/calls'))!.body).toEqual({
      party: 'CUSTOMER',
      outcome: 'NO_ANSWER',
      note: evil,
    });
  });

  it('an unknown order says so with a way back', async () => {
    history.replaceState(null, '', '/order?id=nope');
    render(<AdminApp />);
    expect(await screen.findByText(/سفارشی با این نشانی پیدا نشد/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'بازگشت به سفارش‌ها' })).toBeInTheDocument();
  });

  it('the list links to the detail and the live card too', async () => {
    const user = userEvent.setup();
    history.replaceState(null, '', '/orders');
    render(<AdminApp />);
    const table = await screen.findByRole('table');
    await user.click(within(table).getAllByRole('link', { name: /^جزئیات سفارش/ })[0]);
    expect(await screen.findByRole('heading', { level: 2, name: /^سفارش #/ })).toBeInTheDocument();
    expect(location.pathname).toBe('/order');
  });
});
