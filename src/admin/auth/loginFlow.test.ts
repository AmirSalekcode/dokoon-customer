import { createAdminApi } from '../api/client';
import { inlineAuthStatus, login, resendCode, verifyCode } from './loginFlow';

const reply = (status: number, body?: object) => {
  const fetchImpl: typeof fetch = async () =>
    new Response(body ? JSON.stringify(body) : null, {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  return createAdminApi({
    baseUrl: 'http://localhost/api/v1',
    fetchImpl,
    inlineStatus: inlineAuthStatus,
    retries: 0,
  });
};
const CHALLENGE = { challengeId: 'c1', resendAfterSec: 60, codeLength: 6 };

describe('admin sign-in flow', () => {
  it('password accepted → SMS challenge', async () => {
    expect(await login(reply(200, CHALLENGE), 'a@b.ir', 'password1')).toEqual({ ok: true, data: CHALLENGE });
  });

  it('401 → the same message for an unknown account and a wrong password, with the tries left', async () => {
    const r = await login(
      reply(401, { code: 'INVALID_CREDENTIALS', message: 'x', attemptsLeft: 3 }),
      'a@b.ir',
      'password1',
    );
    expect(r).toEqual({
      ok: false,
      kind: 'invalid',
      message: 'شناسه یا رمز عبور نادرست است (۳ تلاش باقی مانده).',
    });
  });

  it('401 on the code → wrong-code message', async () => {
    const r = await verifyCode(reply(401, { code: 'OTP_INVALID', message: 'x' }), 'c1', '123456');
    expect(r).toEqual({ ok: false, kind: 'invalid', message: 'کد نادرست است.' });
  });

  it('423 → locked with the remaining time', async () => {
    const r = await verifyCode(
      reply(423, { code: 'LOCKED', message: 'x', retryAfterSec: 840 }),
      'c1',
      '123456',
    );
    expect(r).toEqual({ ok: false, kind: 'locked', retryAfterSec: 840 });
  });

  it('423 without a time → 15 minutes', async () => {
    const r = await login(reply(423, { code: 'LOCKED', message: 'x' }), 'a@b.ir', 'password1');
    expect(r).toEqual({ ok: false, kind: 'locked', retryAfterSec: 900 });
  });

  it('429 → wait message', async () => {
    const r = await resendCode(reply(429, { code: 'RATE_LIMITED', message: 'x', retryAfterSec: 30 }), 'c1');
    expect(r).toEqual({
      ok: false,
      kind: 'rate',
      message: 'درخواست‌ها زیاد بود؛ ۳۰ ثانیه‌ی دیگر دوباره تلاش کنید.',
    });
  });

  it('a successful code returns the admin', async () => {
    const me = { id: 'a1', name: 'ن', email: 'a@b.ir', role: 'super', city: null };
    expect(await verifyCode(reply(200, me), 'c1', '123456')).toEqual({ ok: true, data: me });
  });

  it('only the sign-in calls handle 401 on the screen', () => {
    const req = (path: string) => new Request(`http://localhost/api/v1${path}`, { method: 'POST' });
    expect(inlineAuthStatus(401, req('/admin/auth/login'))).toBe(true);
    expect(inlineAuthStatus(401, req('/admin/auth/otp/verify'))).toBe(true);
    expect(inlineAuthStatus(401, req('/admin/me'))).toBe(false);
    expect(inlineAuthStatus(500, req('/admin/auth/login'))).toBe(false);
  });
});
