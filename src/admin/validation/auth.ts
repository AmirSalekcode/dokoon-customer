import { z } from 'zod';
import { normalizeDigits } from '@/lib/format';

/**
 * Rules of the admin sign-in and change-password forms (KAN-208/209, prototype texts). The same rules are in
 * contract/dokoon-admin-openapi.yaml (checked by contract.test.ts); the server checks again.
 */
z.config({ jitless: true });

const MOBILE = /^09\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_MSG = 'شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.';
const EMAIL_MSG = 'ایمیل معتبر وارد کنید.';
const NEW_PASSWORD_MSG = 'رمز جدید باید حداقل ۱۲ نویسه و شامل حرف و عدد باشد.';

/** Mobile (Persian/Arabic digits, spaces and dashes allowed) or email → the value sent to the server. */
export const identifierSchema = z.string().transform((raw, ctx) => {
  const value = normalizeDigits(raw.trim());
  const digits = value.replace(/[\s-]/g, '');
  if (/^\d+$/.test(digits)) {
    if (MOBILE.test(digits)) return digits;
    ctx.addIssue({ code: 'custom', message: MOBILE_MSG });
    return z.NEVER;
  }
  const email = value.toLowerCase();
  if (email.length <= 254 && EMAIL.test(email)) return email;
  ctx.addIssue({ code: 'custom', message: EMAIL_MSG });
  return z.NEVER;
});

export const loginPasswordSchema = z.string().min(8).max(128);

/** The 6-digit SMS code in ASCII digits. */
export const codeSchema = z
  .string()
  .transform(normalizeDigits)
  .pipe(z.string().regex(/^\d{6}$/));

/** The mobile alone (first password, password change). */
export const mobileSchema = z
  .string()
  .transform((v) => normalizeDigits(v).replace(/[\s-]/g, ''))
  .pipe(z.string().regex(MOBILE, MOBILE_MSG));

/** The 4-digit code of those two flows (D-260). */
export const phoneCodeSchema = z
  .string()
  .transform(normalizeDigits)
  .pipe(z.string().regex(/^\d{4}$/, 'کد ۴رقمی پیامک را وارد کنید.'));

const newPassword = z.object({
  next: z
    .string()
    .min(12, NEW_PASSWORD_MSG)
    .max(128, NEW_PASSWORD_MSG)
    .regex(/[A-Za-z]/, NEW_PASSWORD_MSG)
    .regex(/\d/, NEW_PASSWORD_MSG),
  repeat: z.string(),
});
const same = (f: { next: string; repeat: string }) => f.next === f.repeat;
const SAME = { message: 'تکرار رمز با رمز جدید یکی نیست.', path: ['repeat'] };
export const newPasswordSchema = newPassword.refine(same, SAME);
export const changePasswordSchema = z
  .object({
    code: phoneCodeSchema,
    current: z.string().min(1, 'رمز فعلی را وارد کنید.').max(128),
    ...newPassword.shape,
  })
  .refine(same, SAME);
