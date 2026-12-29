import { BRAND } from '@/brand';
import { normalizeDigits } from '@/lib/format';

/** Discount-code form (KAN-233, contract `DiscountCodeInput`); the server validates again. */
export interface CodeForm {
  code: string;
  payer: 'LOGHMECHI' | 'RESTAURANT';
  restaurantId: string;
  type: 'PERCENT' | 'AMOUNT';
  value: string;
  cap: string;
  minOrder: string;
  usageLimit: string;
  perUserLimit: string;
  expiresDay: string;
}
export type CodeErrors = Partial<Record<keyof CodeForm, string>>;

export const CODE_MSG = `کد را با ۴ تا ۲۰ حرف انگلیسی یا عدد بنویسید (مثل ${BRAND.slug.toUpperCase()}10).`;
export const RESTAURANT_MSG = 'رستورانی را که تخفیف از سهمش کم می‌شود انتخاب کنید.';
export const PERCENT_MSG = 'درصد تخفیف را بین ۱ تا ۹۰ بنویسید.';
export const AMOUNT_MSG = 'مبلغ تخفیف را به تومان و دست‌کم ۱٬۰۰۰ بنویسید.';
export const CAP_MSG = 'سقف را به تومان بنویسید (خالی = بدون سقف).';
export const MIN_MSG = 'حداقل سفارش را به تومان بنویسید (خالی = ندارد).';
export const LIMIT_MSG = 'تعداد کل استفاده را بین ۱ تا ۱٬۰۰۰٬۰۰۰ بنویسید.';
export const PER_USER_MSG = 'تعداد برای هر مشتری را بین ۱ و کل استفاده (حداکثر ۱۰۰۰) بنویسید.';
export const EXPIRY_MSG = 'روز انقضا را انتخاب کنید.';
export const PAST_EXPIRY_MSG = 'انقضا نمی‌تواند قبل از امروز باشد.';

export interface CodeValues {
  code: string;
  payer: CodeForm['payer'];
  restaurantId?: string;
  type: CodeForm['type'];
  value: number;
  cap: number | null;
  minOrder: number | null;
  usageLimit: number;
  perUserLimit: number;
  expiresDay: string;
}

/** Code text as typed: Persian digits → ASCII, upper case, no spaces. */
export const normalizeCode = (s: string) => normalizeDigits(s).replace(/\s+/g, '').toUpperCase();
const int = (s: string): number | null => {
  const t = normalizeDigits(s).replace(/[,٬\s]/g, '');
  return /^\d{1,12}$/.test(t) ? Number(t) : null;
};

export function parseCode(
  f: CodeForm,
  today: string,
): { ok: true; data: CodeValues } | { ok: false; errors: CodeErrors } {
  const errors: CodeErrors = {};
  const code = normalizeCode(f.code);
  if (!/^[A-Z0-9]{4,20}$/.test(code)) errors.code = CODE_MSG;
  if (f.payer === 'RESTAURANT' && !f.restaurantId) errors.restaurantId = RESTAURANT_MSG;
  const value = int(f.value);
  if (f.type === 'PERCENT' ? value === null || value < 1 || value > 90 : value === null || value < 1000)
    errors.value = f.type === 'PERCENT' ? PERCENT_MSG : AMOUNT_MSG;
  const cap = f.cap.trim() === '' ? null : int(f.cap);
  if (f.cap.trim() !== '' && (cap === null || cap < 1)) errors.cap = CAP_MSG;
  const minOrder = f.minOrder.trim() === '' ? null : int(f.minOrder);
  if (f.minOrder.trim() !== '' && minOrder === null) errors.minOrder = MIN_MSG;
  const usageLimit = int(f.usageLimit);
  if (usageLimit === null || usageLimit < 1 || usageLimit > 1_000_000) errors.usageLimit = LIMIT_MSG;
  const perUser = int(f.perUserLimit);
  if (perUser === null || perUser < 1 || perUser > 1000 || (usageLimit !== null && perUser > usageLimit))
    errors.perUserLimit = PER_USER_MSG;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.expiresDay)) errors.expiresDay = EXPIRY_MSG;
  else if (f.expiresDay < today) errors.expiresDay = PAST_EXPIRY_MSG;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      code,
      payer: f.payer,
      ...(f.payer === 'RESTAURANT' ? { restaurantId: f.restaurantId } : {}),
      type: f.type,
      value: value as number,
      cap: f.type === 'PERCENT' ? cap : null,
      minOrder,
      usageLimit: usageLimit as number,
      perUserLimit: perUser as number,
      expiresDay: f.expiresDay,
    },
  };
}

export type CodeStatus = 'active' | 'off' | 'expired' | 'exhausted';
export const CODE_STATUS: Record<CodeStatus, { text: string; tone: 'ink' | 'red' }> = {
  active: { text: 'فعال', tone: 'ink' },
  off: { text: 'غیرفعال', tone: 'red' },
  expired: { text: 'منقضی', tone: 'red' },
  exhausted: { text: 'تمام‌شده', tone: 'red' },
};
/** List status from the fields the server sends (the expiry day is inclusive). */
export function codeStatus(
  c: { enabled: boolean; expiresDay: string; used: number; usageLimit: number },
  today: string,
): CodeStatus {
  if (c.expiresDay < today) return 'expired';
  if (c.used >= c.usageLimit) return 'exhausted';
  return c.enabled ? 'active' : 'off';
}
