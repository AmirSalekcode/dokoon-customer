import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { siteMockHandlers } from '../mocks/handlers';
import { initRouter } from '../router/router';
import { bindSession, loadSession, resetSiteSession, signIn, signOut, useSiteSession } from './session';

// KAN-135 (D-150): the site session lives in cookies only; nothing about it is stored by the page.
const clearCookies = () => {
  for (const c of document.cookie.split(';'))
    document.cookie = `${c.split('=')[0].trim()}=; Max-Age=0; Path=/`;
};
const storedKeys = () => [...Object.keys(localStorage), ...Object.keys(sessionStorage)];
const here = () => window.location.pathname + window.location.search;

beforeEach(() => {
  clearCookies();
  sessionStorage.clear();
  window.scrollTo = vi.fn();
  server.use(...siteMockHandlers);
  resetSiteSession();
});

describe('site session', () => {
  it('signs in without keeping any session value in web storage', async () => {
    await signIn('09121234567', '1234');
    expect(useSiteSession.getState().customer).toBe('in');
    expect(document.cookie).toContain('dk_csrf=');
    expect(storedKeys().filter((k) => /session|token|auth/i.test(k))).toEqual([]);
    const values = storedKeys().map((k) => localStorage.getItem(k) ?? sessionStorage.getItem(k));
    expect(values.join(' ')).not.toMatch(/mock-access|mock-refresh|accessToken/);
  });

  it('a visitor without the cookie is a guest, without asking the server', async () => {
    const seen = vi.fn();
    server.use(http.get('*/v1/me', () => (seen(), HttpResponse.json({}))));
    await loadSession('customer');
    expect(useSiteSession.getState().customer).toBe('out');
    expect(seen).not.toHaveBeenCalled();
  });

  it('reads the signed-in user from the cookie session after a reload', async () => {
    await signIn('09121234567', '1234');
    resetSiteSession();
    await loadSession('customer');
    expect(useSiteSession.getState().customer).toBe('in');
    expect(useSiteSession.getState().user?.phone).toBe('09121234567');
  });

  it('a customer cookie does not open the owner area', async () => {
    await signIn('09121234567', '1234');
    await loadSession('owner');
    expect(useSiteSession.getState().owner).toBe('out');
  });

  it('signs out: server cookies cleared, status out', async () => {
    await signIn('09121234567', '1234');
    await signOut('customer');
    expect(useSiteSession.getState().customer).toBe('out');
    expect(document.cookie).not.toContain('dk_csrf=');
  });

  it('keeps the error when the server cannot answer (not a silent guest)', async () => {
    await signIn('09121234567', '1234');
    resetSiteSession();
    server.use(http.get('*/v1/me', () => HttpResponse.json({}, { status: 500 })));
    await loadSession('customer');
    expect(useSiteSession.getState().customer).toBe('unknown');
    expect(useSiteSession.getState().error).toBe('e500');
  });

  it('the mock server rejects a write without the CSRF header', async () => {
    await signIn('09121234567', '1234');
    const res = await fetch(`${location.origin}/api/v1/auth/logout`, { method: 'POST' });
    expect(res.status).toBe(403);
  });
});

describe('router guard', () => {
  function open(url: string) {
    window.history.replaceState(null, '', url);
    const unbind = bindSession();
    const stop = initRouter();
    return () => {
      stop();
      unbind();
    };
  }

  it('keeps a signed-in customer on the protected deep link', async () => {
    await signIn('09121234567', '1234');
    resetSiteSession();
    const close = open('/orders');
    await vi.waitFor(() => expect(useSiteSession.getState().customer).toBe('in'));
    expect(here()).toBe('/orders');
    close();
  });

  it('sends a guest to login', async () => {
    const close = open('/orders');
    await vi.waitFor(() => expect(here()).toBe('/login?after=%2Forders'));
    close();
  });
});
