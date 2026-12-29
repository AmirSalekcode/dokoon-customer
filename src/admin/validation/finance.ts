import { normalizeDigits } from '@/lib/format';
import type { components } from '../api/schema';

/**
 * Global finance form (KAN-229, contract `FinanceSettings`). Fields are strings as typed; Persian digits and the
 * Arabic decimal mark are normalized, bounds mirror the contract (the server validates again). No money is
 * computed here: values go to the server as typed.
 */
export type FinanceSettings = components['schemas']['FinanceSettings'];
export interface TierForm {
  upToKm: string;
  fee: string;
}
export interface FinanceForm {
  rate: string;
  courierRate: string;
  debtCap: string;
  warn: string;
  ownMaxFee: string;
  ownMaxRadiusKm: string;
  tiers: TierForm[];
}
export type FinanceErrors = Partial<
  Record<'rate' | 'courierRate' | 'debtCap' | 'warn' | 'own' | 'tiers', string>
>;

export const MAX_TIERS = 12;
const clean = (s: string) => normalizeDigits(s).replace(/[٫,]/g, '.').trim();

export const RATE_MSG = 'درصد کمیسیون را بین ۰ تا ۱۰۰ و با حداکثر یک رقم اعشار وارد کنید.';
export const COURIER_RATE_MSG = 'کمیسیون پیک را بین ۰ تا ۱۰۰ و با حداکثر دو رقم اعشار وارد کنید.';
/** Courier commission percent (shared or of one fleet); null = not a valid rate. */
export function parseCourierRate(raw: string): number | null {
  const v = clean(raw);
  return /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100 ? Number(v) : null;
}
export const CAP_MSG = 'سقف بدهی را به تومان و به‌صورت عدد صحیح وارد کنید (خالی = بدون سقف).';
export const WARN_MSG = 'درصد هشدار را عددی صحیح بین ۱ تا ۱۰۰ وارد کنید.';
export const OWN_MSG =
  'سقف هزینه (تومان) و سقف محدوده (کیلومتر، بزرگ‌تر از صفر) را هر دو وارد کنید یا هر دو را خالی بگذارید.';
export const TIERS_MSG =
  'پله‌ها را به‌ترتیب کیلومتر صعودی وارد کنید؛ فقط پله‌ی آخر می‌تواند کیلومتر خالی (بدون سقف) داشته باشد و هزینه‌ها عدد صحیح‌اند.';

export function formFrom(s: FinanceSettings): FinanceForm {
  const t = (n: number | null | undefined) => (n == null ? '' : String(n));
  return {
    rate: String(s.defaultCommissionRate),
    courierRate: t(s.courierCommissionRate),
    debtCap: t(s.defaultDebtCap),
    warn: String(s.debtWarnPercent),
    ownMaxFee: t(s.ownCourierLimits?.maxFee),
    ownMaxRadiusKm: t(s.ownCourierLimits?.maxRadiusKm),
    tiers: (s.courierFeeTiers ?? []).map((x) => ({ upToKm: t(x.upToKm), fee: String(x.fee) })),
  };
}

export type ParseResult = { ok: true; data: FinanceSettings } | { ok: false; errors: FinanceErrors };

export function parseFinanceForm(f: FinanceForm): ParseResult {
  const errors: FinanceErrors = {};
  const rate = clean(f.rate);
  if (!/^\d{1,3}(\.\d)?$/.test(rate) || Number(rate) > 100) errors.rate = RATE_MSG;
  // Empty only when the server did not send one; it is then left out, which keeps the saved rate.
  const courierRate = f.courierRate.trim() === '' ? undefined : parseCourierRate(f.courierRate);
  if (courierRate === null) errors.courierRate = COURIER_RATE_MSG;
  const cap = clean(f.debtCap);
  if (cap !== '' && !/^\d{1,12}$/.test(cap)) errors.debtCap = CAP_MSG;
  const warn = clean(f.warn);
  if (!/^\d{1,3}$/.test(warn) || Number(warn) < 1 || Number(warn) > 100) errors.warn = WARN_MSG;

  const fee = clean(f.ownMaxFee);
  const km = clean(f.ownMaxRadiusKm);
  let own: FinanceSettings['ownCourierLimits'] = null;
  if (fee !== '' || km !== '') {
    if (!/^\d{1,9}$/.test(fee) || !/^\d{1,3}(\.\d{1,2})?$/.test(km) || Number(km) <= 0) errors.own = OWN_MSG;
    else own = { maxFee: Number(fee), maxRadiusKm: Number(km) };
  }

  const tiers: NonNullable<FinanceSettings['courierFeeTiers']> = [];
  let last = 0;
  if (f.tiers.length > MAX_TIERS) errors.tiers = TIERS_MSG;
  f.tiers.forEach((t, i) => {
    const up = clean(t.upToKm);
    const fe = clean(t.fee);
    const isLast = i === f.tiers.length - 1;
    const upOk =
      up === '' ? isLast : /^\d{1,3}(\.\d{1,2})?$/.test(up) && Number(up) > last && Number(up) <= 100;
    if (!upOk || !/^\d{1,7}$/.test(fe) || Number(fe) > 1_000_000) errors.tiers = TIERS_MSG;
    else {
      tiers.push({ upToKm: up === '' ? null : Number(up), fee: Number(fe) });
      if (up !== '') last = Number(up);
    }
  });
  if (f.tiers.length && clean(f.tiers[f.tiers.length - 1].upToKm) !== '') errors.tiers = TIERS_MSG;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      defaultCommissionRate: Number(rate),
      ...(courierRate == null ? {} : { courierCommissionRate: courierRate }),
      defaultDebtCap: cap === '' ? null : Number(cap),
      debtWarnPercent: Number(warn),
      ownCourierLimits: own,
      courierFeeTiers: tiers,
    },
  };
}
