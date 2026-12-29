import type { HttpOptions } from './http';

/**
 * How a client proves who it is (D-150). The apps keep their tokens (`tokenSession`, D-38); the public
 * site never holds one: the server's HttpOnly cookie is the session (`cookieSession`).
 */
export interface SessionAdapter {
  readonly kind: 'token' | 'cookie';
  /** The part of the shared HTTP layer that depends on the session. */
  readonly http: Pick<HttpOptions, 'getAccessToken' | 'onUnauthorized' | 'fetchImpl'>;
}

export function tokenSession(opts: {
  getAccessToken: () => string | null;
  /** Rotate the token pair; true = retry the request. */
  refresh: () => Promise<boolean>;
}): SessionAdapter {
  return { kind: 'token', http: { getAccessToken: opts.getAccessToken, onUnauthorized: opts.refresh } };
}

/** Double-submit CSRF: the server sets this readable cookie, every write echoes it in the header. */
export const CSRF_COOKIE = 'lc_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';
const SAFE = ['GET', 'HEAD', 'OPTIONS'];

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  if (!hit) return null;
  const value = hit.slice(name.length + 1);
  try {
    return decodeURIComponent(value) || null;
  } catch {
    return value || null;
  }
}

/** Writes carry the readable `lc_csrf` cookie back in `X-CSRF-Token` (site and courier web, D-193). */
export function addCsrf(headers: Headers, method: string): void {
  if (SAFE.includes(method.toUpperCase())) return;
  const csrf = readCookie(CSRF_COOKIE);
  if (csrf) headers.set(CSRF_HEADER, csrf);
}

export function cookieSession(opts: {
  baseUrl: string;
  /** e.g. `/auth/refresh`; the server reads the refresh cookie. */
  refreshPath: string;
  /**
   * e.g. `/auth/csrf`: a fresh CSRF token. The browser has one `lc_csrf` for every area and the server binds
   * it to the last sign-in, so a write refused with 403 asks for its own token and is sent once more.
   */
  csrfPath?: string;
  /** The server no longer accepts the session. */
  onSignedOut?: () => void;
  fetchImpl?: typeof fetch;
  /** Sent on every API request, the refresh included: `[X-Loghmechi-Client, customer-web]` (D-193, D-256). */
  client?: readonly [string, string];
}): SessionAdapter {
  // Cookies and the CSRF value belong to the API only (KAN-174): any other origin gets neither.
  const here = typeof location === 'undefined' ? 'http://localhost/' : location.href;
  const apiOrigin = new URL(opts.baseUrl, here).origin;
  const base = () => opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const own = (request: Request) => {
    const headers = new Headers(request.headers);
    if (opts.client) headers.set(opts.client[0], opts.client[1]);
    addCsrf(headers, request.method);
    return new Request(request, { headers, credentials: 'include' });
  };
  const send: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url, here).origin !== apiOrigin)
      return base()(new Request(request, { credentials: 'omit' }));
    const canRetry = !!opts.csrfPath && !SAFE.includes(request.method.toUpperCase());
    const spare = canRetry ? request.clone() : null;
    const res = await base()(own(request));
    if (!spare || res.status !== 403) return res;
    // The server refuses such a write before running it, so sending it again is safe.
    const token = await base()(own(new Request(new URL(`${opts.baseUrl}${opts.csrfPath}`, here)))).catch(
      () => null,
    );
    return token?.ok ? base()(own(spare)) : res;
  };

  // One refresh at a time: parallel 401s wait for the same answer.
  let refreshing: Promise<boolean> | null = null;
  const refresh = () =>
    (refreshing ??= (async () => {
      try {
        const res = await send(`${opts.baseUrl}${opts.refreshPath}`, {
          method: 'POST',
          // The backend takes a cookie refresh only as JSON (it forces a CORS preflight).
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!res.ok) opts.onSignedOut?.();
        return res.ok;
      } catch {
        return false; // network trouble is not a sign-out
      } finally {
        refreshing = null;
      }
    })());

  return { kind: 'cookie', http: { fetchImpl: send, onUnauthorized: refresh } };
}
