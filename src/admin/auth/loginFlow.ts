import { toFaDigits } from '@/lib/format';
import type { AdminApi } from '../api/client';
import type { components } from '../api/schema';

/** Sign-in calls of the three-step admin login (D-195, KAN-209) and how their errors read on screen. */
type Problem = components['schemas']['Problem'];
export type Outcome<T> =
  | { ok: true; data: T }
  | { ok: false; kind: 'invalid' | 'rate'; message: string }
  | { ok: false; kind: 'locked'; retryAfterSec: number };

const LOCK_SEC = 15 * 60;

/** 401 on the sign-in calls is «wrong password/code», shown on the screen (not the sign-in redirect). */
export function inlineAuthStatus(status: number, request: Request): boolean {
  return status === 401 && /\/admin\/auth\/(login|otp\/|verify|password)/.test(new URL(request.url).pathname);
}

async function run<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
  wrong: string,
): Promise<Outcome<T>> {
  const { data, error, response } = await call;
  // A 204 has no body; its caller does not read `data`.
  if (response.ok) return { ok: true, data: data as T };
  const p = (error ?? {}) as Partial<Problem>;
  if (response.status === 422) return { ok: false, kind: 'invalid', message: p.message ?? `${wrong}.` };
  if (response.status === 423)
    return { ok: false, kind: 'locked', retryAfterSec: p.retryAfterSec ?? LOCK_SEC };
  if (response.status === 429)
    return {
      ok: false,
      kind: 'rate',
      message: `درخواست‌ها زیاد بود؛ ${toFaDigits(p.retryAfterSec ?? 60)} ثانیه‌ی دیگر دوباره تلاش کنید.`,
    };
  // 401 never says whether the account exists (contract).
  const left = p.attemptsLeft == null ? '' : ` (${toFaDigits(p.attemptsLeft)} تلاش باقی مانده)`;
  return { ok: false, kind: 'invalid', message: `${wrong}${left}.` };
}

export const login = (api: AdminApi, identifier: string, password: string) =>
  run(api.POST('/admin/auth/login', { body: { identifier, password } }), 'شناسه یا رمز عبور نادرست است');

export const verifyCode = (api: AdminApi, challengeId: string, code: string) =>
  run(api.POST('/admin/auth/otp/verify', { body: { challengeId, code } }), 'کد نادرست است');

export const resendCode = (api: AdminApi, challengeId: string) =>
  run(api.POST('/admin/auth/otp/resend', { body: { challengeId } }), 'دوباره وارد شوید');

/** SMS code for the first password and for a password change (D-260); the answer never tells who is an admin. */
export const requestPhoneCode = (api: AdminApi, phone: string) =>
  run(api.POST('/admin/auth/otp/request', { body: { phone } }), 'کد ارسال نشد؛ دوباره تلاش کنید');

const FIRST_WRONG = 'کد درست نیست یا برای این شماره قبلاً رمز ساخته شده است';
/** Phone + code without a password → the one-time setup token. */
export async function verifyFirst(api: AdminApi, phone: string, code: string): Promise<Outcome<string>> {
  const r = await run(api.POST('/admin/auth/verify', { body: { phone, code } }), FIRST_WRONG);
  if (!r.ok) return r;
  if (!r.data.setupToken) return { ok: false, kind: 'invalid', message: `${FIRST_WRONG}.` };
  return { ok: true, data: r.data.setupToken };
}

export const setFirstPassword = (api: AdminApi, setupToken: string, newPassword: string) =>
  run(
    api.POST('/admin/auth/password', { body: { setupToken, newPassword } }),
    'مهلت تعیین رمز تمام شد؛ از اول شروع کنید',
  );

export async function changePassword(
  api: AdminApi,
  body: components['schemas']['ChangePasswordRequest'],
): Promise<Outcome<unknown>> {
  // 401 of the change itself means «wrong code or password», so an expired access cookie is renewed first.
  await api.GET('/admin/me');
  return run(api.POST('/admin/auth/password/change', { body }), 'کد پیامک یا رمز فعلی نادرست است');
}
