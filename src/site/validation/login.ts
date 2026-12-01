import { z } from 'zod';
import { normalizeDigits, normalizePhone } from '@/lib/format';

/** Rules of the sign-in forms (`/auth/otp/*`, `/r/auth/otp/*`, KAN-143); the server checks again. */
z.config({ jitless: true });

export const loginSchema = z.object({
  phone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(/^09\d{9}$/, 'شماره‌ی موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹).')),
  terms: z.literal(true),
});

/** The code the visitor typed, in ASCII digits; null while it is not `length` digits. */
export function parseCode(value: string, length: number): string | null {
  const code = normalizeDigits(value);
  return code.length === length && /^\d+$/.test(code) ? code : null;
}
