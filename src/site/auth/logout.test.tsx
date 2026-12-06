import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/api/types';
import { useCart } from '@/cart/cart';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { SiteHeader } from '../components/SiteHeader/SiteHeader';
import { siteMockHandlers } from '../mocks/handlers';
import { go, initRouter, openOverlay } from '../router/router';
import { bindSession, resetSiteSession, siteApi, useSiteSession } from './session';

// KAN-145 (S4.3): sign-out with a confirmation, and what happens when the session ends by itself.
const here = () => window.location.pathname + window.location.search;
const cookie = (name: string, value: string) => (document.cookie = `${name}=${value}; Path=/`);
const clearCookies = () => {
  for (const c of document.cookie.split(';'))
    document.cookie = `${c.split('=')[0].trim()}=; Max-Age=0; Path=/`;
};
const user = { id: 'u1', name: 'سارا', phone: '09120000000' } as unknown as User;
const line = { foodId: 'f1', title: 'f', unitPrice: 1000, options: [], qty: 2 };

/** Other browser tabs: every instance with the same name hears what the others post. */
class FakeChannel {
  static all: FakeChannel[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor(readonly name: string) {
    FakeChannel.all.push(this);
  }
  postMessage(data: unknown) {
    for (const c of FakeChannel.all) if (c !== this && c.name === this.name) c.onmessage?.({ data });
  }
  close() {
    FakeChannel.all = FakeChannel.all.filter((c) => c !== this);
  }
}

let teardown: Array<() => void> = [];
function start(url = '/') {
  window.history.replaceState(null, '', url);
  teardown.push(bindSession(), initRouter());
}

beforeEach(() => {
  clearCookies();
  FakeChannel.all = [];
  vi.stubGlobal('BroadcastChannel', FakeChannel);
  window.scrollTo = vi.fn();
  resetSiteSession();
  useCart.getState().clear();
  useToast.setState({ toasts: [] });
  server.use(...siteMockHandlers);
  cookie('dk_csrf', 'x');
  cookie('dk_mock_sid', 'customer');
});
afterEach(() => {
  cleanup();
  teardown.forEach((t) => t());
  teardown = [];
  vi.unstubAllGlobals();
});

async function openLogoutDialog() {
  useSiteSession.setState({ customer: 'in', user });
  act(() => useCart.getState().add({ id: 'r1', name: 'r' }, line));
  render(<SiteHeader />);
  // «خروج از حساب» of the account page opens this dialog (the header has no account menu since KAN-181).
  act(() => openOverlay('dlg', 'logout'));
  return screen.findByRole('alertdialog', { name: 'از حساب خارج می‌شوید؟' });
}

describe('sign-out', () => {
  it('asks first; «انصراف» keeps the session and the cart', async () => {
    start('/restaurants');
    await openLogoutDialog();
    await userEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(useSiteSession.getState().customer).toBe('in');
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('signs out on the server, empties the cart and goes to the home page', async () => {
    const seen = vi.fn();
    server.use(
      http.post('*/v1/auth/logout', () => {
        seen();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    start('/restaurants');
    await openLogoutDialog();
    await userEvent.click(within_dialog('خروج از حساب'));
    await waitFor(() => expect(useSiteSession.getState().customer).toBe('out'));
    expect(seen).toHaveBeenCalledOnce();
    expect(useCart.getState().lines).toEqual([]);
    expect(here()).toBe('/');
    expect(await screen.findByRole('link', { name: 'ورود / ثبت‌نام' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('when the server cannot be reached the session stays, and the user is told', async () => {
    server.use(http.post('*/v1/auth/logout', () => HttpResponse.json({}, { status: 500 })));
    start('/restaurants');
    await openLogoutDialog();
    await userEvent.click(within_dialog('خروج از حساب'));
    await waitFor(() => expect(useToast.getState().toasts[0]?.text).toContain('خروج ممکن نشد'));
    expect(useSiteSession.getState().customer).toBe('in');
    expect(useCart.getState().lines).toHaveLength(1);
  });

  it('«back» after signing out does not show the protected page again', async () => {
    useSiteSession.setState({ customer: 'in', user });
    start('/orders');
    go('restaurants');
    await openLogoutDialog();
    await userEvent.click(within_dialog('خروج از حساب'));
    await waitFor(() => expect(here()).toBe('/'));
    act(() => window.history.back());
    await waitFor(() => expect(here()).toBe('/restaurants'));
    act(() => window.history.back());
    await waitFor(() => expect(here()).toBe('/login?after=%2Forders'));
  });

  it('signing out in one tab signs the other tabs out too', async () => {
    useSiteSession.setState({ customer: 'in', user });
    act(() => useCart.getState().add({ id: 'r1', name: 'r' }, line));
    start('/orders');
    new FakeChannel('dk-site-session').postMessage('signed-out');
    await waitFor(() => expect(useSiteSession.getState().customer).toBe('out'));
    expect(useCart.getState().lines).toEqual([]);
    await waitFor(() => expect(here()).toBe('/login?after=%2Forders'));
  });
});

function within_dialog(name: string) {
  const dialog = screen.getByRole('alertdialog');
  return Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === name)!;
}

describe('a session that ends by itself', () => {
  it('a 401 is refreshed and the request is repeated', async () => {
    let calls = 0;
    server.use(
      http.get('*/v1/addresses', () =>
        ++calls === 1 ? new HttpResponse(null, { status: 401 }) : HttpResponse.json([]),
      ),
    );
    useSiteSession.setState({ customer: 'in', user });
    start('/');
    const { data } = await siteApi().GET('/addresses');
    expect(data).toEqual([]);
    expect(calls).toBe(2);
    expect(useSiteSession.getState().customer).toBe('in');
  });

  it('a refresh that fails sends the visitor to login, keeping the page', async () => {
    server.use(http.get('*/v1/addresses', () => new HttpResponse(null, { status: 401 })));
    server.use(http.post('*/v1/auth/refresh', () => new HttpResponse(null, { status: 401 })));
    useSiteSession.setState({ customer: 'in', user });
    start('/addresses');
    await siteApi()
      .GET('/addresses')
      .catch(() => undefined);
    await waitFor(() => expect(here()).toBe('/login?after=%2Faddresses'));
    expect(useSiteSession.getState().customer).toBe('out');
  });
});
