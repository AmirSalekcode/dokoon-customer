import createClient from 'openapi-fetch';
import { createHttp, type HttpOptions } from '@/api/http';
import { idempotencyMiddleware } from '@/api/idempotency';
import { cookieSession } from '@/api/sessionAdapter';
import { apiBaseUrl } from '@/lib/apiBase';
import { isNative } from '@/lib/platform';
import type { paths } from './schema';
import { markSignedOut, useCourierSession } from './session';
import type { CourierStatus, VerifyResult } from './types';

/**
 * Which client is calling (contract-notes 30): the server sets the HttpOnly session cookie for
 * `courier-web` and returns the token in the verify body only for `courier-android`. A custom header
 * also makes every cross-site write need a CORS preflight (CSRF guard next to SameSite).
 */
export const CLIENT_HEADER = 'X-Loghmechi-Client';
export const clientKind = (): 'courier-android' | 'courier-web' =>
  isNative() ? 'courier-android' : 'courier-web';

/** Offer and order actions that must be safe to retry (Idempotency-Key, contract-notes 30). */
const IDEMPOTENT =
  /^\/c\/(offers\/\{id\}\/(accept|reject)|orders\/\{id\}\/(stage|withdraw|issue|unreachable|deliver))$/;

/** A wrong OTP is `401` in the courier contract; it stays on the login screen (contract-notes 37). */
const inlineStatus = (status: number, request: Request) =>
  status === 401 && new URL(request.url).pathname.endsWith('/c/auth/verify');

/**
 * Typed courier client (courier contract) on the shared HTTP layer: timeout, GET retry, error kinds
 * (offline / 401 → login / 403 / 404 / 5xx pages). On the web a 401 renews the cookie session once
 * (`/c/auth/refresh`, D-256); the app does the same with its one-time refresh token (D-261).
 */
export function createCourierApi(
  baseUrl = apiBaseUrl(),
  opts: Pick<HttpOptions, 'retries' | 'fetchImpl' | 'isOnline' | 'timeoutMs'> = {},
) {
  const clear = () => useCourierSession.getState().clear();
  // The web session is a cookie: writes echo the CSRF token (D-193). The app sends a bearer token instead.
  const web = cookieSession({
    baseUrl,
    refreshPath: '/c/auth/refresh',
    csrfPath: '/c/auth/csrf',
    onSignedOut: clear,
    fetchImpl: opts.fetchImpl,
    client: [CLIENT_HEADER, 'courier-web'],
  }).http;
  const isWeb = () => clientKind() === 'courier-web';
  // Requests that fail together share one renewal: using a refresh token twice ends the whole session.
  let renewing: Promise<boolean> | null = null;
  const renew = async () => {
    const { refreshToken, setSession } = useCourierSession.getState();
    if (refreshToken) {
      const res = await (opts.fetchImpl ?? globalThis.fetch)(`${baseUrl}/c/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: 'courier-android' },
        body: JSON.stringify({ refreshToken }),
      });
      // A server error is not a sign-out: keep the tokens and let the request fail this time.
      if (res.status >= 500) return false;
      const t = (res.ok ? await res.json() : {}) as Partial<VerifyResult>;
      if (t.accessToken && t.refreshToken) {
        setSession({ accessToken: t.accessToken, refreshToken: t.refreshToken });
        return true;
      }
    }
    clear();
    return false;
  };
  const client = createClient<paths>({
    baseUrl,
    credentials: 'include',
    headers: { [CLIENT_HEADER]: clientKind() },
    fetch: createHttp({
      ...opts,
      fetchImpl: (input, init) =>
        (isWeb() ? web.fetchImpl! : (opts.fetchImpl ?? globalThis.fetch.bind(globalThis)))(input, init),
      getAccessToken: () => useCourierSession.getState().accessToken,
      onUnauthorized: () =>
        isWeb() ? web.onUnauthorized!() : (renewing ??= renew().finally(() => (renewing = null))),
      inlineStatus,
    }),
  });
  client.use(idempotencyMiddleware(IDEMPOTENT));
  return client;
}

export type CourierApi = ReturnType<typeof createCourierApi>;

let shared: CourierApi | null = null;
/** The app-wide client, created on first use (after mocks/config are ready). */
export const courierApi = (): CourierApi => (shared ??= createCourierApi());

/**
 * OTP verify → session. The app keeps the returned token in the Keystore; the web keeps nothing (its
 * session is the cookie the same response set). `error` (wrong code 401, 429) is for the screen.
 */
export async function verifyOtp(api: CourierApi, phone: string, code: string) {
  const res = await api.POST('/c/auth/verify', { body: { phone, code } });
  if (res.data) {
    const data = res.data as VerifyResult;
    useCourierSession.getState().setSession({
      accessToken: data.accessToken ?? null,
      refreshToken: data.refreshToken ?? null,
      status: (data.status ?? 'new') as CourierStatus,
      name: data.name ?? '',
    });
    markSignedOut(false);
  }
  return res;
}

/**
 * Sign out: the app forgets its token; on the web only the server can remove the HttpOnly cookies, so it is
 * told too. If it cannot be reached, the signed-out mark still keeps the next start on the login page.
 */
export async function signOut(api: CourierApi = courierApi()): Promise<void> {
  const ended = clientKind() === 'courier-web' ? api.POST('/c/auth/logout').catch(() => undefined) : undefined;
  useCourierSession.getState().clear();
  markSignedOut(true);
  await ended;
}

export type OfferAction = 'accept' | 'reject';

/** Atomic offer answer (first courier wins). `409` = taken or expired → `isOfferGone(error)`. */
export function offerAction(api: CourierApi, id: string, action: OfferAction) {
  const params = { path: { id } };
  return action === 'accept'
    ? api.POST('/c/offers/{id}/accept', { params })
    : api.POST('/c/offers/{id}/reject', { params });
}
