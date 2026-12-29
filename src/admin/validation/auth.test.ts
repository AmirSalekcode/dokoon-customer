import { changePasswordSchema, codeSchema, identifierSchema, loginPasswordSchema } from './auth';

describe('identifierSchema (mobile or email)', () => {
  it.each([
    ['09123456789', '09123456789'],
    ['۰۹۱۲۳۴۵۶۷۸۹', '09123456789'],
    ['٠٩١٢٣٤٥٦٧٨٩', '09123456789'],
    [' 0912-345-6789 ', '09123456789'],
    ['Admin@Dokoon.App', 'admin@dokoon.app'],
  ])('accepts %s as %s', (input, out) => {
    expect(identifierSchema.parse(input)).toBe(out);
  });

  it.each([
    ['0912345678', 'شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'],
    ['091234567890', 'شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'],
    ['08123456789', 'شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'],
    ['admin@dokoon', 'ایمیل معتبر وارد کنید.'],
    ['admin', 'ایمیل معتبر وارد کنید.'],
    ['', 'ایمیل معتبر وارد کنید.'],
    [`${'a'.repeat(250)}@d.ir`, 'ایمیل معتبر وارد کنید.'],
  ])('rejects %s', (input, message) => {
    const r = identifierSchema.safeParse(input);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(message);
  });
});

describe('loginPasswordSchema and codeSchema', () => {
  it.each([
    ['1234567', false],
    ['12345678', true],
    ['x'.repeat(128), true],
    ['x'.repeat(129), false],
  ])('password %s', (pw, ok) => expect(loginPasswordSchema.safeParse(pw).success).toBe(ok));

  it.each([
    ['123456', '123456'],
    ['۱۲۳۴۵۶', '123456'],
    ['12345', null],
    ['1234567', null],
    ['12a456', null],
  ])('code %s', (code, out) => {
    const r = codeSchema.safeParse(code);
    expect(r.success ? r.data : null).toBe(out);
  });
});

describe('changePasswordSchema', () => {
  const ok = { code: '۱۲۳۴', current: 'old-password', next: 'newPassword12', repeat: 'newPassword12' };
  it('accepts a strong new password that is repeated', () => {
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
  });
  it.each([
    [{ ...ok, code: '123' }, 'کد ۴رقمی پیامک را وارد کنید.'],
    [{ ...ok, current: '' }, 'رمز فعلی را وارد کنید.'],
    [{ ...ok, next: 'short1', repeat: 'short1' }, 'رمز جدید باید حداقل ۱۲ نویسه و شامل حرف و عدد باشد.'],
    [
      { ...ok, next: 'onlyletterspassword', repeat: 'onlyletterspassword' },
      'رمز جدید باید حداقل ۱۲ نویسه و شامل حرف و عدد باشد.',
    ],
    [
      { ...ok, next: '123456789012', repeat: '123456789012' },
      'رمز جدید باید حداقل ۱۲ نویسه و شامل حرف و عدد باشد.',
    ],
    [{ ...ok, repeat: 'newPassword13' }, 'تکرار رمز با رمز جدید یکی نیست.'],
  ])('rejects %#', (form, message) => {
    const r = changePasswordSchema.safeParse(form);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(message);
  });
});
