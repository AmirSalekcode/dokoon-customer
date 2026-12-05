import { http, HttpResponse } from 'msw';
import { CSRF_COOKIE, CSRF_HEADER, readCookie } from '@/api/sessionAdapter';
import { handlers as customerHandlers } from '@/mocks/handlers';
import { panelHandlers, panelMockProfile } from '@/panel/publicMock';
import { loadSiteDemo } from '../config/demo';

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
const startSession = (role: 'customer' | 'owner') => {
  setCookie(SID, role);
  setCookie(CSRF_COOKIE, crypto.randomUUID());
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
  // The sample owner's number also signs in as a customer: the server says it owns a restaurant (note 46).
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    const { phone, code } = (await request.clone().json()) as { phone?: string; code?: string };
    const demo = await loadSiteDemo();
    if (code !== '1234' || !demo || phone !== demo.ownerAccount.phone) return undefined;
    startSession('customer');
    return HttpResponse.json({
      isNewUser: false,
      user: { id: 'u-owner', phone, name: 'مالک نمونه', hasRestaurant: true },
    });
  }),
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    const { code } = (await request.clone().json()) as { code?: string };
    if (code === '1234') startSession('customer');
    return undefined;
  }),
  http.post(p('/auth/refresh'), refresh('customer')),
  http.post(p('/auth/logout'), endSession),
  http.get(p('/me'), () => (readCookie(SID) === 'customer' ? undefined : denied())),
  // A field error the way the site reads it (`422 VALIDATION`, `details.fields`, docs/contract-notes.md 50).
  http.patch(p('/me'), async ({ request }) => {
    const { name } = (await request.clone().json()) as { name?: string };
    if (!name || !/[0-9۰-۹٠-٩]/.test(name)) return undefined;
    return HttpResponse.json(
      {
        code: 'VALIDATION',
        message: 'اطلاعات درست نیست',
        details: { fields: { name: 'نام نباید عدد داشته باشد' } },
      },
      { status: 422 },
    );
  }),
  // The owner's pages arrive with the panel epics; only the sample owner account has a restaurant.
  http.post(p('/r/auth/otp/request'), () => HttpResponse.json({ resendAfterSec: 120, codeLength: 4 })),
  http.post(p('/r/auth/otp/verify'), async ({ request }) => {
    const { phone, code } = (await request.clone().json()) as { phone?: string; code?: string };
    if (code !== '1234')
      return HttpResponse.json({ code: 'OTP_INVALID', message: 'کد واردشده درست نیست' }, { status: 400 });
    if (phone !== (await loadSiteDemo())?.ownerAccount.phone) return HttpResponse.json({ status: 'pending' });
    startSession('owner');
    return HttpResponse.json({ status: 'active' });
  }),
  http.post(p('/r/auth/refresh'), refresh('owner')),
  http.post(p('/r/auth/logout'), endSession),
  // Every other owner page comes from the panel's mock API (`panelHandlers`, mock builds).
  http.get(p('/r/me'), () =>
    readCookie(SID) === 'owner' ? HttpResponse.json({ ...panelMockProfile(), status: 'approved' }) : denied(),
  ),
];

export const handlers = [...siteMockHandlers, ...panelHandlers, ...customerHandlers];
