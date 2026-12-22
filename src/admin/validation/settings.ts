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
  /** Partner terms for restaurants (D-250); a changed text raises the version on the server. */
  partnerTerms: string;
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
  partnerTerms: string;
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
  if (f.partnerTerms.length > 20000) errors.partnerTerms = TEXT_MSG;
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
      partnerTerms: f.partnerTerms,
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

/** Courier search (D-245, contract `DispatchSettings`): waves of radius + seconds, then the last wave repeats. */
export const DISPATCH = {
  leadMax: 30,
  waves: { min: 1, max: 5 },
  radius: { min: 1, max: 100 },
  seconds: { min: 15, max: 600 },
} as const;
export interface WaveForm {
  /** Empty = the whole city. */
  radiusKm: string;
  seconds: string;
}
export interface DispatchForm {
  leadMinutes: string;
  waves: WaveForm[];
  repeatSeconds: string;
}
export interface DispatchPayload {
  leadMinutes: number;
  waves: { radiusKm: number | null; seconds: number }[];
  repeatSeconds: number;
}
export type DispatchErrors = Record<string, string>;
export const LEAD_MSG = 'عدد صحیح بین ۰ تا ۳۰ دقیقه بنویسید.';
export const RADIUS_MSG = 'شعاع را بین ۱ تا ۱۰۰ کیلومتر بنویسید، یا برای کل شهر خالی بگذارید.';
export const SECONDS_MSG = 'مدت را با عدد صحیح بین ۱۵ تا ۶۰۰ ثانیه بنویسید.';
export const WAVES_MSG = 'تعداد موج‌ها باید بین ۱ تا ۵ باشد.';

const int = (v: string) => {
  const t = normalizeDigits(v).trim();
  return /^\d{1,4}$/.test(t) ? Number(t) : NaN;
};
export function parseDispatch(
  f: DispatchForm,
): { ok: true; data: DispatchPayload } | { ok: false; errors: DispatchErrors } {
  const errors: DispatchErrors = {};
  const lead = int(f.leadMinutes);
  if (!(lead >= 0 && lead <= DISPATCH.leadMax)) errors.leadMinutes = LEAD_MSG;
  const repeat = int(f.repeatSeconds);
  if (!(repeat >= DISPATCH.seconds.min && repeat <= DISPATCH.seconds.max)) errors.repeatSeconds = SECONDS_MSG;
  if (f.waves.length < DISPATCH.waves.min || f.waves.length > DISPATCH.waves.max) errors.waves = WAVES_MSG;
  const waves = f.waves.map((w, i) => {
    const raw = normalizeDigits(w.radiusKm).replace(/٫/g, '.').trim();
    let radiusKm: number | null = null;
    if (raw !== '') {
      radiusKm = /^\d{1,3}(\.\d)?$/.test(raw) ? Number(raw) : NaN;
      if (!(radiusKm >= DISPATCH.radius.min && radiusKm <= DISPATCH.radius.max))
        errors[`wave-${i}-radius`] = RADIUS_MSG;
    }
    const seconds = int(w.seconds);
    if (!(seconds >= DISPATCH.seconds.min && seconds <= DISPATCH.seconds.max))
      errors[`wave-${i}-seconds`] = SECONDS_MSG;
    return { radiusKm, seconds };
  });
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, data: { leadMinutes: lead, waves, repeatSeconds: repeat } };
}

/** Fault-cancel fee (D-251, contract `FaultCostSettings`): empty = each restaurant's own commission rate. */
export const FAULT_PERCENT_MSG =
  'درصد را بین ۰ تا ۱۰۰ بنویسید، یا برای نرخ کمیسیون خود رستوران خالی بگذارید.';
export function parseFaultPercent(
  v: string,
): { ok: true; data: number | null } | { ok: false; error: string } {
  const t = normalizeDigits(v).replace(/٫/g, '.').trim();
  if (t === '') return { ok: true, data: null };
  const n = /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
  return n >= 0 && n <= 100 ? { ok: true, data: n } : { ok: false, error: FAULT_PERCENT_MSG };
}
