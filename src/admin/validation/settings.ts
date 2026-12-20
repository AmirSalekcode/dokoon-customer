import { normalizeDigits } from '@/lib/format';

/** Platform settings forms (KAN-237, contract `OrderLimits`, `GeneralSettingsUpdate`, `CityPauseUpdate`). The server validates again. */
export const LIMIT = { min: 1, max: 240 } as const;
export const LIMIT_KEYS = ['paymentUnknownMin', 'restaurantMin', 'courierMin', 'customerMin'] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];
export type LimitsForm = Record<LimitKey, string>;
export type LimitsErrors = Partial<Record<LimitKey, string>>;
export const LIMIT_MSG = 'مهلت را با عدد صحیح بین ۱ تا ۲۴۰ دقیقه بنویسید.';

export function parseLimits(
  f: LimitsForm,
): { ok: true; data: Record<LimitKey, number> } | { ok: false; errors: LimitsErrors } {
  const errors: LimitsErrors = {};
  const data = {} as Record<LimitKey, number>;
  for (const k of LIMIT_KEYS) {
    const t = normalizeDigits(f[k]).trim();
    const n = Number(t);
    if (!/^\d{1,3}$/.test(t) || n < LIMIT.min || n > LIMIT.max) errors[k] = LIMIT_MSG;
    else data[k] = n;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

export interface GeneralForm {
  brand: string;
  minVersion: string;
  terms: string;
  privacy: string;
  settlementHolder: string;
  /** Empty = keep the saved one. */
  settlementSheba: string;
}
export type GeneralErrors = Partial<Record<keyof GeneralForm, string>>;
export const BRAND_MSG = 'نام برند را بین ۱ تا ۴۰ نویسه بنویسید.';
export const VERSION_MSG = 'نسخه را مثل ۱٫۰٫۰ (سه عدد با نقطه) بنویسید.';
export const HOLDER_MSG = 'نام صاحب حساب را بین ۱ تا ۸۰ نویسه بنویسید.';
export const SHEBA_MSG = 'شبا باید با IR شروع شود و ۲۴ رقم داشته باشد، یا خالی بماند.';
export const TEXT_MSG = 'متن حداکثر ۲۰٬۰۰۰ نویسه باشد.';

export interface GeneralPayload {
  brand: string;
  minVersion: string;
  terms: string;
  privacy: string;
  settlementHolder: string;
  settlementSheba?: string;
}

export function parseGeneral(
  f: GeneralForm,
): { ok: true; data: GeneralPayload } | { ok: false; errors: GeneralErrors } {
  const errors: GeneralErrors = {};
  const brand = f.brand.trim();
  if (brand.length < 1 || brand.length > 40) errors.brand = BRAND_MSG;
  const version = normalizeDigits(f.minVersion).replace(/[٫,]/g, '.').trim();
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)) errors.minVersion = VERSION_MSG;
  const holder = f.settlementHolder.trim();
  if (holder.length < 1 || holder.length > 80) errors.settlementHolder = HOLDER_MSG;
  if (f.terms.length > 20000) errors.terms = TEXT_MSG;
  if (f.privacy.length > 20000) errors.privacy = TEXT_MSG;
  const sheba = normalizeDigits(f.settlementSheba).replace(/\s/g, '').toUpperCase();
  if (sheba !== '' && !/^IR\d{24}$/.test(sheba)) errors.settlementSheba = SHEBA_MSG;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      brand,
      minVersion: version,
      terms: f.terms,
      privacy: f.privacy,
      settlementHolder: holder,
      ...(sheba ? { settlementSheba: sheba } : {}),
    },
  };
}

export const PAUSE_MSG = 'پیام به مشتری را بین ۵ تا ۲۰۰ نویسه بنویسید.';
export function parsePause(
  paused: boolean,
  message: string,
): { ok: true; data: { paused: boolean; message: string } } | { ok: false; error: string } {
  const m = message.trim();
  if (m.length > 200 || (paused && m.length < 5)) return { ok: false, error: PAUSE_MSG };
  return { ok: true, data: { paused, message: m } };
}
