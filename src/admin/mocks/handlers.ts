import { http, HttpResponse } from 'msw';
import { CSRF_COOKIE } from '@/api/sessionAdapter';
import type { components } from '../api/schema';

/**
 * The admin mock API (mock builds and tests only, ROADMAP-ADMIN §2 «Demo data»). These handlers run in the
 * page, so `dk_mock_admin` in `document.cookie` stands for the server's HttpOnly session cookie.
 * Demo sign-in (prototype): any identifier below, password Dokoon@1405, SMS code 123456.
 */
type Me = components['schemas']['AdminMe'];
type City = components['schemas']['AdminCity'];

export const DEMO_PASSWORD = 'Dokoon@1405';
export const DEMO_CODE = '123456';
const CITIES: City[] = [
  { id: 'shahreza', name: 'شهرضا', active: true },
  { id: 'nain', name: 'نائین', active: false },
  { id: 'jam', name: 'جم', active: false },
];
const DESTINATIONS: components['schemas']['BannerDestinations'] = {
  restaurants: [
    { id: 'r1', name: 'رستوران سنتی شهرضا' },
    { id: 'r2', name: 'پیتزا ناپل' },
  ],
  categories: [
    { id: 'kebab', name: 'کباب' },
    { id: 'pizza', name: 'پیتزا' },
  ],
};
const SUPER: Me = { id: 'a1', name: 'امیر (مؤسس)', email: 'founder@dokoon.app', role: 'super', city: null };
const CITY: Me = {
  id: 'a2',
  name: 'نماینده‌ی شهرضا',
  email: 'shahreza@dokoon.app',
  role: 'city',
  city: CITIES[0],
};
const ACCOUNTS: Record<string, Me> = {
  'founder@dokoon.app': SUPER,
  '09130000001': SUPER,
  'shahreza@dokoon.app': CITY,
  '09130000002': CITY,
};

const SID = 'dk_mock_admin';
const LOCK_SEC = 15 * 60;
const p = (path: string) => `*/v1/admin${path}`;
const state = { failures: 0, lockedUntil: 0, pending: null as Me | null };

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; Path=/; SameSite=Lax`;
};
const dropCookie = (name: string) => {
  document.cookie = `${name}=; Max-Age=0; Path=/`;
};
const signedIn = (): Me | null => {
  const id = document.cookie.match(/(?:^|; )dk_mock_admin=([^;]*)/)?.[1];
  return id === SUPER.id ? SUPER : id === CITY.id ? CITY : null;
};
const problem = (status: number, code: string, message: string, extra: object = {}) =>
  HttpResponse.json({ code, message, ...extra }, { status });
const locked = () =>
  problem(423, 'LOCKED', 'ورود برای ۱۵ دقیقه قفل شد.', {
    retryAfterSec: Math.ceil((state.lockedUntil - Date.now()) / 1000),
  });
/** One more wrong password or code: 423 after the fifth. */
const fail = (code: string, message: string) => {
  state.failures += 1;
  if (state.failures < 5) return problem(401, code, message, { attemptsLeft: 5 - state.failures });
  state.failures = 0;
  state.lockedUntil = Date.now() + LOCK_SEC * 1000;
  return locked();
};
const challenge = () => ({ challengeId: 'demo-challenge', resendAfterSec: 60, codeLength: 6 as const });

/** Back to a clean state (tests). */
export function resetAdminMock() {
  Object.assign(state, { failures: 0, lockedUntil: 0, pending: null });
}

export const adminHandlers = [
  http.post(p('/auth/login'), async ({ request }) => {
    if (state.lockedUntil > Date.now()) return locked();
    const body = (await request.json()) as components['schemas']['LoginRequest'];
    const me = ACCOUNTS[body.identifier];
    if (!me || body.password !== DEMO_PASSWORD)
      return fail('INVALID_CREDENTIALS', 'شناسه یا رمز عبور نادرست است.');
    state.pending = me;
    return HttpResponse.json({ ...challenge(), phoneMasked: '0913***0001' });
  }),
  http.post(p('/auth/otp/resend'), () =>
    state.pending ? HttpResponse.json(challenge()) : problem(401, 'OTP_EXPIRED', 'دوباره وارد شوید.'),
  ),
  http.post(p('/auth/otp/verify'), async ({ request }) => {
    if (state.lockedUntil > Date.now()) return locked();
    const body = (await request.json()) as components['schemas']['OtpVerifyRequest'];
    const me = state.pending;
    if (!me) return problem(401, 'OTP_EXPIRED', 'دوباره وارد شوید.');
    if (body.code !== DEMO_CODE) return fail('OTP_INVALID', 'کد نادرست است.');
    Object.assign(state, { failures: 0, pending: null });
    setCookie(SID, me.id);
    setCookie(CSRF_COOKIE, crypto.randomUUID());
    return HttpResponse.json(me);
  }),
  http.post(p('/auth/refresh'), () =>
    signedIn()
      ? new HttpResponse(null, { status: 204 })
      : problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.'),
  ),
  http.post(p('/auth/logout'), () => {
    dropCookie(SID);
    dropCookie(CSRF_COOKIE);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(p('/auth/password'), async ({ request }) => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    const body = (await request.json()) as components['schemas']['ChangePasswordRequest'];
    if (body.current !== DEMO_PASSWORD)
      return problem(400, 'PASSWORD_CURRENT_INVALID', 'رمز فعلی نادرست است.');
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(p('/me'), () => {
    const me = signedIn();
    return me ? HttpResponse.json(me) : problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
  }),
  http.get(p('/cities'), () => {
    const me = signedIn();
    if (!me) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(me.role === 'super' ? CITIES : [me.city]);
  }),
  http.get(p('/banner-destinations'), () => {
    if (!signedIn()) return problem(401, 'SESSION_EXPIRED', 'نشست شما تمام شد.');
    return HttpResponse.json(DESTINATIONS);
  }),
];
