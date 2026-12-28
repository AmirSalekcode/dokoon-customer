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
export const CLIENT_HEADER = 'X-Dokoon-Client';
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
 * (`/c/auth/refresh`, D-256); the app's token cannot be renewed, so there it raises the e401 page.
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
  const client = createClient<paths>({
    baseUrl,
    credentials: 'include',
    headers: { [CLIENT_HEADER]: clientKind() },
    fetch: createHttp({
      ...opts,
      fetchImpl: (input, init) =>
        (isWeb() ? web.fetchImpl! : (opts.fetchImpl ?? globalThis.fetch.bind(globalThis)))(input, init),
      getAccessToken: () => useCourierSession.getState().accessToken,
      onUnauthorized: async () => {
        if (isWeb()) return web.onUnauthorized!();
        clear();
        return false;
      },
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
