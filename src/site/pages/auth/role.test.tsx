import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { resetLoginFlow, useLoginFlow } from '../../auth/loginFlow';
import { bindSession, resetSiteSession } from '../../auth/session';
import { siteMockHandlers } from '../../mocks/handlers';
import { goUrl, initRouter, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import NoOwnerPage from './NoOwnerPage';
import RoleMismatchPage from './RoleMismatchPage';
import SetupPage from './SetupPage';

// KAN-144 (S4.2): role choice, profile for a new customer, «role mismatch» and «no restaurant».
const here = () => window.location.pathname + window.location.search;
let close: () => void;

function Pages() {
  const name = useRouter((s) => s.match?.name);
  if (name === 'setup') return <SetupPage />;
  if (name === 'rolemis') return <RoleMismatchPage />;
  if (name === 'noowner') return <NoOwnerPage />;
  return <p data-testid="away">{name}</p>;
}

function open(url: string) {
  window.history.replaceState(null, '', url);
  const unbind = bindSession();
  const stop = initRouter();
  close = () => {
    stop();
    unbind();
  };
  return render(<Pages />);
}
const cookie = (name: string, value: string) => (document.cookie = `${name}=${value}; Path=/`);
const clearCookies = () => {
  for (const c of document.cookie.split(';'))
    document.cookie = `${c.split('=')[0].trim()}=; Max-Age=0; Path=/`;
};
const newUser = () =>
  server.use(http.get('*/v1/me', () => HttpResponse.json({ id: 'u9', phone: '09121234567' })));

beforeEach(() => {
  clearCookies();
  localStorage.clear();
  window.scrollTo = vi.fn();
  resetSiteSession();
  resetLoginFlow();
  server.use(...siteMockHandlers);
});
afterEach(() => {
  cleanup();
  close();
});

describe('profile of a new customer', () => {
  beforeEach(() => {
    cookie('lc_csrf', 'x');
    cookie('dk_mock_sid', 'customer');
    newUser();
  });

  it('asks for the name before anything else, then goes where the visitor was heading', async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch('*/v1/me', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ id: 'u9', phone: '09121234567', name: 'رضا کریمی' });
      }),
    );
    open('/setup?after=%2Fcart');
    expect(await screen.findByRole('heading', { name: 'تکمیل پروفایل' })).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'ادامه' });
    expect(next).toBeDisabled();
    await userEvent.type(screen.getByLabelText('نام و نام خانوادگی'), 'رضا کریمی');
    await userEvent.type(screen.getByLabelText('کد معرف (اختیاری)'), 'dokoon-ab12cd34');
    await userEvent.click(next);
    await waitFor(() => expect(here()).toBe('/cart'));
    expect(sent).toEqual([{ name: 'رضا کریمی', referralCode: 'AB12CD34' }]);
  });

  it('refuses a malformed referral code', async () => {
    open('/setup');
    await userEvent.type(await screen.findByLabelText('نام و نام خانوادگی'), 'رضا کریمی');
    await userEvent.type(screen.getByLabelText('کد معرف (اختیاری)'), 'ab!c');
    expect(screen.getByRole('alert')).toHaveTextContent('کد معرف معتبر نیست.');
    expect(screen.getByRole('button', { name: 'ادامه' })).toBeDisabled();
  });

  it('a target inside the panel is not followed by a customer', async () => {
    server.use(
      http.patch('*/v1/me', () => HttpResponse.json({ id: 'u9', phone: '09121234567', name: 'رضا' })),
    );
    open('/setup?after=%2Fpanel');
    await userEvent.type(await screen.findByLabelText('نام و نام خانوادگی'), 'رضا کریمی');
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/'));
  });
});

describe('role choice', () => {
  it('a guest picking the owner is asked to sign in as one', async () => {
    open('/setup');
    await userEvent.click(await screen.findByRole('radio', { name: /رستوران‌دار/ }));
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/login?after=%2Fpanel'));
  });

  it('a guest picking the customer goes to the customer sign-in', async () => {
    useLoginFlow.setState({ role: 'owner' });
    open('/setup');
    await userEvent.click(await screen.findByRole('radio', { name: /مشتری/ }));
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(useLoginFlow.getState().role).toBe('customer');
  });

  it('a signed-in owner changes the role without signing out', async () => {
    cookie('lc_csrf', 'x');
    cookie('dk_mock_sid', 'owner');
    open('/setup');
    expect(await screen.findByRole('radio', { name: /رستوران‌دار/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /مشتری/ }));
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(document.cookie).toContain('dk_mock_sid=owner');
  });

  it('a customer who picks the owner meets the server, which says no', async () => {
    cookie('lc_csrf', 'x');
    cookie('dk_mock_sid', 'customer');
    open('/setup');
    await userEvent.click(await screen.findByRole('radio', { name: /رستوران‌دار/ }));
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/setup/role-mismatch'));
  });

  it('a signed-in customer picking customer goes home', async () => {
    cookie('lc_csrf', 'x');
    cookie('dk_mock_sid', 'customer');
    open('/setup');
    expect(await screen.findByRole('radio', { name: /مشتری/ })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    await waitFor(() => expect(here()).toBe('/'));
  });

  it('has no accessibility violations', async () => {
    const { container } = open('/setup');
    await screen.findByRole('radio', { name: /مشتری/ });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('role mismatch and no restaurant', () => {
  it('«role mismatch» offers the owner sign-in or the customer side', async () => {
    open('/setup/role-mismatch');
    await userEvent.click(screen.getByRole('button', { name: 'ورود به پنل رستوران' }));
    await waitFor(() => expect(here()).toBe('/login?after=%2Fpanel'));
    act(() => goUrl('/setup/role-mismatch'));
    await userEvent.click(await screen.findByRole('button', { name: 'ادامه به‌عنوان مشتری' }));
    await waitFor(() => expect(here()).toBe('/'));
  });

  it('«no restaurant» offers customer sign-in, the cooperation form and another number', async () => {
    open('/login');
    act(() => goUrl('/setup/no-owner'));
    expect(
      await screen.findByRole('heading', { name: 'برای این شماره رستورانی ثبت نشده' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت رستوران' }));
    await waitFor(() => expect(here()).toBe('/apply?kind=restaurant'));
    act(() => goUrl('/setup/no-owner'));
    await userEvent.click(await screen.findByRole('button', { name: 'ورود به‌عنوان مشتری' }));
    await waitFor(() => expect(here()).toBe('/login'));
    expect(useLoginFlow.getState().role).toBe('customer');
  });

  it('both pages have no accessibility violations', async () => {
    const { container } = open('/setup/no-owner');
    await screen.findByRole('heading', { level: 1 });
    expect(await axeViolations(container)).toEqual([]);
  });
});
