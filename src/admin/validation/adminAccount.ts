import { normalizeDigits } from '@/lib/format';

/**
 * New admin account form (KAN-236, contract `AdminAccountInput`). There is no password field: the server
 * sends the new admin an SMS link/code to set their own. A city admin must have a city. The server validates
 * again.
 */
export type AdminRole = 'super' | 'city';
export interface AdminForm {
  name: string;
  mobile: string;
  email: string;
  role: AdminRole;
  cityId: string;
}
export type AdminErrors = Partial<Record<keyof AdminForm, string>>;

export const NAME_MSG = 'نام را بین ۲ تا ۶۰ نویسه بنویسید.';
export const MOBILE_MSG = 'شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.';
export const EMAIL_MSG = 'ایمیل معتبر وارد کنید.';
export const CITY_MSG = 'برای ادمین شهر، انتخاب شهر الزامی است.';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AdminPayload {
  name: string;
  mobile: string;
  email: string;
  role: AdminRole;
  cityId?: string;
}

export function parseAdmin(
  f: AdminForm,
): { ok: true; data: AdminPayload } | { ok: false; errors: AdminErrors } {
  const errors: AdminErrors = {};
  const name = f.name.trim();
  if (name.length < 2 || name.length > 60) errors.name = NAME_MSG;
  const mobile = normalizeDigits(f.mobile).replace(/[\s-]/g, '');
  if (!/^09\d{9}$/.test(mobile)) errors.mobile = MOBILE_MSG;
  const email = normalizeDigits(f.email).trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) errors.email = EMAIL_MSG;
  if (f.role === 'city' && !f.cityId) errors.cityId = CITY_MSG;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { name, mobile, email, role: f.role, ...(f.role === 'city' ? { cityId: f.cityId } : {}) },
  };
}
