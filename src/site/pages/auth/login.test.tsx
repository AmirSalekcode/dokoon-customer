import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { resetLoginFlow } from '../../auth/loginFlow';
import { bindSession, resetSiteSession, useSiteSession } from '../../auth/session';
import { siteMockHandlers } from '../../mocks/handlers';
import { goUrl, initRouter, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import LoginPage from './LoginPage';
import OtpPage from './OtpPage';
import { BRAND } from '@/brand';

// KAN-143 (S4.1): phone + OTP on the site, against the mock cookie session.
const here = () => window.location.pathname + window.location.search;
let stop: () => void;
let unbind: () => void;

function Pages() {
  const name = useRouter((s) => s.match?.name);
  if (name === 'login') return <LoginPage />;
  if (name === 'otp') return <OtpPage />;
  return <p data-testid="away">{name}</p>;
}

function open(url = '/login') {
  window.history.replaceState(null, '', url);
  unbind = bindSession();
  stop = initRouter();
  return render(<Pages />);
}

const clearCookies = () => {
  for (const c of document.cookie.split(';'))
    document.cookie = `${c.split('=')[0].trim()}=; Max-Age=0; Path=/`;
};

beforeEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = vi.fn();
  resetSiteSession();
  resetLoginFlow();
  server.use(...siteMockHandlers);
});
afterEach(() => {
  cleanup();
  stop();
  unbind();
  vi.useRealTimers();
});

const phoneBox = () => screen.getByLabelText('شماره‌ی موبایل');
const sendButton = () => screen.getByRole('button', { name: 'دریافت کد تأیید' });
const codeBox = () => screen.getByLabelText('کد تأیید');
const terms = () => screen.getByRole('checkbox');

async function requestCode(phone = '۰۹۱۲۱۲۳۴۵۶۷') {
  await userEvent.type(phoneBox(), phone);
  await userEvent.click(terms());
  await userEvent.click(sendButton());
  await screen.findByRole('heading', { name: 'کد تأیید' });
}

describe('login page', () => {
  it('accepts Persian digits and sends the code in ASCII', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post('*/v1/auth/otp/request', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ resendAfterSec: 120, codeLength: 4 });
      }),
    );
    open();
    // KAN-189 (design): the logo above the role switch; KAN-195: one logo, inside the brand panel.
    expect(screen.getAllByRole('img', { name: BRAND.name })).toHaveLength(1);
    expect(screen.getByRole('complementary', { name: BRAND.name })).toHaveTextContent(
      'سفارش غذا از رستوران‌های شهر شما',
    );
    expect(sendButton()).toBeDisabled();
    await requestCode();
    expect(bodies).toEqual([{ phone: '09121234567' }]);
    expect(here()).toBe('/login/otp');
    expect(screen.getByText('۰۹۱۲ ۱۲۳ ۴۵۶۷')).toBeInTheDocument();
  });

  it('refuses a number that is not a mobile and needs the terms', async () => {
    open();
    await userEvent.type(phoneBox(), '02112345678');
    await userEvent.click(terms());
    expect(screen.getByRole('alert')).toHaveTextContent('شماره‌ی موبایل معتبر نیست');
    expect(sendButton()).toBeDisabled();
    await userEvent.clear(phoneBox());
    await userEvent.type(phoneBox(), '09121234567');
    expect(sendButton()).toBeEnabled();
    await userEvent.click(terms());
    expect(sendButton()).toBeDisabled();
  });

  it('says only generic things when the code cannot be sent', async () => {
    server.use(
      http.post('*/v1/auth/otp/request', () =>
        HttpResponse.json({ code: 'RATE', message: 'internal detail' }, { status: 429 }),
      ),
    );
    open();
    await userEvent.type(phoneBox(), '09121234567');
    await userEvent.click(terms());
    await userEvent.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('تعداد تلاش‌ها زیاد است');
    expect(screen.queryByText(/internal detail/)).toBeNull();
    expect(here()).toBe('/login');
  });

  it('an owner asks the restaurant endpoint for the code', async () => {
    const seen = vi.fn();
    server.use(
      http.post('*/v1/r/auth/otp/request', () => {
        seen();
        return HttpResponse.json({ resendAfterSec: 120, codeLength: 4 });
      }),
    );
    open('/login?after=%2Fpanel');
    expect(screen.getByRole('radio', { name: 'رستوران‌دار هستم' })).toBeChecked();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ورود رستوران‌دار');
    await requestCode('09130000001');
    expect(seen).toHaveBeenCalledOnce();
  });

  it('shows the sample owner account in demo builds, only for the owner', async () => {
    open();
    expect(screen.queryByText('حساب آزمایشی رستوران‌دار')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'رستوران‌دار هستم' }));
    expect(await screen.findByText('حساب آزمایشی رستوران‌دار')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'پر کردن شماره' }));
    expect(phoneBox()).toHaveValue('۰۹۱۳۰۰۰۰۰۰۱');
  });

  it('has no accessibility violations', async () => {
    const { container } = open();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('code page', () => {
  it('sends a visitor without a pending number back to login', async () => {
    open('/login/otp');
    await waitFor(() => expect(here()).toBe('/login'));
  });

  it('a wrong code shows a message and clears the field', async () => {
    open();
    await requestCode();
    await userEvent.type(codeBox(), '0000');
    expect(await screen.findByRole('alert')).toHaveTextContent('کد واردشده درست نیست.');
    expect(codeBox()).toHaveValue('');
    expect(useSiteSession.getState().customer).not.toBe('in');
  });

  it('too many attempts say so, as the server answers', async () => {
    server.use(
      http.post('*/v1/auth/otp/verify', () => HttpResponse.json({ code: 'LOCKED' }, { status: 429 })),
    );
    open();
    await requestCode();
    await userEvent.type(codeBox(), '1234');
    expect(await screen.findByRole('alert')).toHaveTextContent('تعداد تلاش‌ها زیاد است');
  });

  it('a customer signs in and lands where they were going; back does not return to the code', async () => {
    window.history.replaceState(null, '', '/');
    unbind = bindSession();
    stop = initRouter();
    render(<Pages />);
    act(() => goUrl('/login?after=%2Fcart'));
    await requestCode('09131234567');
    await userEvent.type(codeBox(), '۱۲۳۴');
    await waitFor(() => expect(here()).toBe('/cart'));
    expect(useSiteSession.getState().customer).toBe('in');
    act(() => window.history.back());
    await waitFor(() => expect(here()).toBe('/'));
  });

  it('a new customer goes to setup', async () => {
    open();
    await requestCode('09121234567');
    await userEvent.type(codeBox(), '1234');
    await waitFor(() => expect(here()).toBe('/setup'));
  });

  it('an approved owner goes to the panel', async () => {
    open('/login?after=%2Fpanel%2Fmenu');
    await requestCode('09130000001');
    await userEvent.type(codeBox(), '1234');
    await waitFor(() => expect(here()).toBe('/panel/menu'));
    expect(useSiteSession.getState().owner).toBe('in');
  });

  it('a number without an approved restaurant goes to «no owner»', async () => {
    open('/login?after=%2Fpanel');
    await requestCode('09121234567');
    await userEvent.type(codeBox(), '1234');
    await waitFor(() => expect(here()).toBe('/setup/no-owner'));
    expect(useSiteSession.getState().owner).toBe('out');
  });

  it('sends the code again once the countdown is over', async () => {
    const sent = vi.fn();
    server.use(
      http.post('*/v1/auth/otp/request', () => {
        sent();
        return HttpResponse.json({ resendAfterSec: 60, codeLength: 4 });
      }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    fireEvent.change(phoneBox(), { target: { value: '09121234567' } });
    fireEvent.click(terms());
    fireEvent.click(sendButton());
    await screen.findByRole('heading', { name: 'کد تأیید' });
    const again = screen.getByRole('button', { name: 'ارسال مجدد کد' });
    expect(again).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(again).toBeEnabled();
    fireEvent.click(again);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(again).toBeDisabled());
  });

  it('«edit the number» goes back to the phone, still filled', async () => {
    open();
    await requestCode('09121234567');
    await userEvent.click(screen.getByRole('button', { name: 'ویرایش شماره' }));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(phoneBox()).toHaveValue('۰۹۱۲۱۲۳۴۵۶۷');
  });
});
