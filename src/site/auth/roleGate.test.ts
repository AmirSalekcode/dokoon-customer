import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { siteMockHandlers } from '../mocks/handlers';
import { initRouter } from '../router/router';
import { bindSession, resetSiteSession } from './session';

// KAN-144 (S4.2): the server decides who may open the owner's panel; the client only shows the answer.
const here = () => window.location.pathname + window.location.search;
const cookie = (name: string, value: string) => (document.cookie = `${name}=${value}; Path=/`);
const clearCookies = () => {
  for (const c of document.cookie.split(';'))
    document.cookie = `${c.split('=')[0].trim()}=; Max-Age=0; Path=/`;
};
let close: () => void;

function open(url: string) {
  window.history.replaceState(null, '', url);
  const unbind = bindSession();
  const stop = initRouter();
  close = () => {
    stop();
    unbind();
  };
}

beforeEach(() => {
  clearCookies();
  window.scrollTo = vi.fn();
  server.use(...siteMockHandlers);
  resetSiteSession();
});
afterEach(() => close());

describe('owner panel gate', () => {
  it('a guest is asked to sign in, keeping the panel page', async () => {
    open('/panel/menu');
    await vi.waitFor(() => expect(here()).toBe('/login?after=%2Fpanel%2Fmenu'));
  });

  it('a signed-in owner stays on the panel page', async () => {
    cookie('dk_csrf', 'x');
    cookie('dk_mock_sid', 'owner');
    open('/panel/menu');
    await vi.waitFor(() => expect(document.querySelector('[data-route]') ?? true).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(here()).toBe('/panel/menu');
  });

  it('a signed-in customer opening the panel gets the role-mismatch page', async () => {
    cookie('dk_csrf', 'x');
    cookie('dk_mock_sid', 'customer');
    open('/panel');
    await vi.waitFor(() => expect(here()).toBe('/setup/role-mismatch'));
  });

  it('a 403 from the owner API gets the role-mismatch page, whatever the client believes', async () => {
    cookie('dk_csrf', 'x');
    cookie('dk_mock_sid', 'owner');
    server.use(http.get('*/v1/r/me', () => HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })));
    open('/panel');
    await vi.waitFor(() => expect(here()).toBe('/setup/role-mismatch'));
  });
});
