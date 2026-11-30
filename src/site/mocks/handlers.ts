import { http, HttpResponse } from 'msw';
import { CSRF_COOKIE, CSRF_HEADER, readCookie } from '@/api/sessionAdapter';
import { handlers as customerHandlers } from '@/mocks/handlers';

/**
 * The site's mock API (mock builds and tests only): the customer mock handlers behind a cookie session
 * (D-150, docs/contract-notes.md 43). These handlers run in the page, so they read and write
 * `document.cookie`; `dk_mock_sid` stands for the server's HttpOnly session cookie.
 */
const SID = 'dk_mock_sid';
const p = (path: string) => `*/v1${path}`;

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; Path=/; SameSite=Lax`;
};
const dropCookie = (name: string) => {
  document.cookie = `${name}=; Max-Age=0; Path=/`;
};
const endSession = () => {
  dropCookie(SID);
  dropCookie(CSRF_COOKIE);
  return new HttpResponse(null, { status: 204 });
};
const denied = () => HttpResponse.json({ code: 'UNAUTHORIZED', message: 'وارد شوید' }, { status: 401 });
const refresh = (role: string) => () =>
  readCookie(SID) === role ? new HttpResponse(null, { status: 204 }) : denied();

/** Checks that run before the customer handlers; returning nothing passes the request on. */
export const siteMockHandlers = [
  http.all(p('/*'), ({ request }) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !readCookie(SID)) return undefined;
    if (/\/auth\/(otp\/(request|verify))$/.test(new URL(request.url).pathname)) return undefined;
    if (request.headers.get(CSRF_HEADER) === readCookie(CSRF_COOKIE)) return undefined;
    return HttpResponse.json({ code: 'CSRF', message: 'درخواست نامعتبر است' }, { status: 403 });
  }),
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    const { code } = (await request.clone().json()) as { code?: string };
    if (code === '1234') {
      setCookie(SID, 'customer');
      setCookie(CSRF_COOKIE, crypto.randomUUID());
    }
    return undefined;
  }),
  http.post(p('/auth/refresh'), refresh('customer')),
  http.post(p('/auth/logout'), endSession),
  http.get(p('/me'), () => (readCookie(SID) === 'customer' ? undefined : denied())),
  // The owner's sign-in and pages arrive with the panel epics.
  http.post(p('/r/auth/refresh'), refresh('owner')),
  http.post(p('/r/auth/logout'), endSession),
  http.get(p('/r/me'), () =>
    readCookie(SID) === 'owner' ? HttpResponse.json({ status: 'approved' }) : denied(),
  ),
];

export const handlers = [...siteMockHandlers, ...customerHandlers];
