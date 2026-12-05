import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttp } from './http';
import { cookieSession, tokenSession } from './sessionAdapter';

// KAN-135 (D-150): the apps send a bearer token; the site only ever relies on cookies + CSRF.
const BASE = 'https://api.test/v1';
const ok = () => new Response('{}', { status: 200 });
const denied = () => new Response('{}', { status: 401 });

beforeEach(() => {
  document.cookie = 'dk_csrf=; Max-Age=0; Path=/';
});

function cookieHttp(answer: (req: Request) => Response) {
  const seen: Request[] = [];
  const onSignedOut = vi.fn();
  const fetchImpl: typeof fetch = async (input, init) => {
    const req = new Request(input, init);
    seen.push(req);
    return answer(req);
  };
  const session = cookieSession({ baseUrl: BASE, refreshPath: '/auth/refresh', onSignedOut, fetchImpl });
  return { http: createHttp(session.http), session, seen, onSignedOut };
}

describe('cookieSession', () => {
  it('sends cookies and no Authorization header; GET has no CSRF header', async () => {
    document.cookie = 'dk_csrf=abc';
    const { http, session, seen } = cookieHttp(ok);
    await http(`${BASE}/me`);
    expect(session.kind).toBe('cookie');
    expect(seen[0].credentials).toBe('include');
    expect(seen[0].headers.has('Authorization')).toBe(false);
    expect(seen[0].headers.has('X-CSRF-Token')).toBe(false);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s sends the CSRF cookie as X-CSRF-Token', async (method) => {
    document.cookie = 'dk_csrf=a%3Db';
    const { http, seen } = cookieHttp(ok);
    await http(`${BASE}/me`, { method });
    expect(seen[0].headers.get('X-CSRF-Token')).toBe('a=b');
  });

  // KAN-174: cookies and the CSRF value go to the API only, never to another origin.
  it.each(['GET', 'POST'])('%s to another origin carries no cookie and no CSRF header', async (method) => {
    document.cookie = 'dk_csrf=abc';
    const { http, seen } = cookieHttp(ok);
    await http('https://elsewhere.test/v1/x', { method });
    await http('https://api.test.evil.test/v1/x', { method });
    for (const req of seen) {
      expect(req.credentials).toBe('omit');
      expect(req.headers.has('X-CSRF-Token')).toBe(false);
    }
  });

  it('a write without the CSRF cookie is sent without a made-up header (the server answers 403)', async () => {
    const { http, seen } = cookieHttp(ok);
    await http(`${BASE}/me`, { method: 'PATCH' });
    expect(seen[0].headers.has('X-CSRF-Token')).toBe(false);
    expect(seen[0].credentials).toBe('include');
  });

  it('refreshes once on 401 (CSRF-protected, no body token) and retries', async () => {
    document.cookie = 'dk_csrf=abc';
    let expired = true;
    const { http, seen } = cookieHttp((req) => {
      if (req.url.endsWith('/auth/refresh')) {
        expired = false;
        return ok();
      }
      return expired ? denied() : ok();
    });
    const [a, b] = await Promise.all([http(`${BASE}/me`), http(`${BASE}/orders`)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const refreshes = seen.filter((r) => r.url.endsWith('/auth/refresh'));
    expect(refreshes).toHaveLength(1);
    expect(refreshes[0].method).toBe('POST');
    expect(refreshes[0].credentials).toBe('include');
    expect(refreshes[0].headers.get('X-CSRF-Token')).toBe('abc');
  });

  it('a failed refresh signs out and keeps the 401 error', async () => {
    const { http, onSignedOut } = cookieHttp(denied);
    await expect(http(`${BASE}/me`)).rejects.toMatchObject({ status: 401, kind: 'e401' });
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});

describe('tokenSession', () => {
  it('keeps the apps behaviour: bearer token and their own refresh', async () => {
    const refresh = vi.fn(async () => false);
    const session = tokenSession({ getAccessToken: () => 't1', refresh });
    expect(session.kind).toBe('token');
    expect(session.http.getAccessToken?.()).toBe('t1');
    await session.http.onUnauthorized?.();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
