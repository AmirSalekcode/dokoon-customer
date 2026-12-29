import { ICONS } from '@/components/primitives/Icon';
import { formatDecimal, formatNumber, normalizeDigits, toFaDigits } from '@/lib/format';
import type { RestaurantSettings } from '../api/types';
import { BRAND } from '@/brand';

/** The restaurant's courier (D-207): own courier or Dokoon courier; pickup is always offered too. */
export type Provider = 'RESTAURANT' | 'LOGHMECHI';
/** Admin limits for the own-courier fee/radius (D-214, D-221); null = only the server checks. */
export type OwnCourierLimits = NonNullable<RestaurantSettings['ownCourierLimits']>;

/** Form state: digits as typed (ASCII), so an empty field stays empty. */
export interface DeliveryForm {
  provider: Provider | null;
  fee: string;
  km: string;
}

export type DeliveryField = 'deliveryProvider' | 'ownCourierFee' | 'ownCourierRadiusKm';
export type DeliveryErrors = Partial<Record<DeliveryField, string>>;

/** Which request field a form key maps to (to clear its server error once it changes). */
export const FIELD_OF: Record<keyof DeliveryForm, DeliveryField> = {
  provider: 'deliveryProvider',
  fee: 'ownCourierFee',
  km: 'ownCourierRadiusKm',
};

export const PROVIDER_CARDS: { value: Provider; title: string; sub: string; icon: string }[] = [
  {
    value: 'RESTAURANT',
    title: 'پیک رستوران',
    sub: 'ارسال با پیک خودتان؛ هزینه و محدوده را شما تعیین می‌کنید.',
    icon: ICONS.home,
  },
  {
    value: 'LOGHMECHI',
    title: `پیک ${BRAND.name}`,
    sub: `پیک ${BRAND.name} سفارش را از رستوران تحویل می‌گیرد.`,
    icon: ICONS.bag,
  },
];

export const CHOOSE_PROVIDER = 'روش ارسال را انتخاب کنید';
export const NEW_ORDERS_ONLY = 'این تغییر فقط روی سفارش‌های جدید اعمال می‌شود.';

export const feeHint = (l: OwnCourierLimits | null) =>
  l ? `حداکثر ${formatNumber(l.maxFee)} تومان` : 'مبلغ ثابت هر سفارش';
export const kmHint = (l: OwnCourierLimits | null) =>
  l ? `حداکثر ${formatDecimal(l.maxRadiusKm)} کیلومتر از محل رستوران` : 'فاصله از محل رستوران';

/** Radius as typed → ASCII «12.5» (Persian/Arabic digits and «٫» accepted, one decimal place, ≤ 3 digits). */
export function parseKm(raw: string): string {
  const v = normalizeDigits(raw)
    .replace(/[٫,/]/g, '.')
    .replace(/[^\d.]/g, '');
  const [int = '', ...rest] = v.split('.');
  const head = int.slice(0, 3);
  return rest.length ? `${head}.${rest.join('').slice(0, 1)}` : head;
}
/** ASCII radius → Persian digits with the Persian decimal separator. */
export const kmDisplay = (km: string) => toFaDigits(km).replace('.', '٫');

/** Client-side rules; the upper bounds only when the server sent them (otherwise its 422 decides). */
export function deliveryFormErrors(f: DeliveryForm, limits: OwnCourierLimits | null): DeliveryErrors {
  if (!f.provider) return { deliveryProvider: CHOOSE_PROVIDER };
  if (f.provider !== 'RESTAURANT') return {};
  const e: DeliveryErrors = {};
  const fee = f.fee === '' ? NaN : Number(f.fee);
  const km = f.km === '' ? NaN : Number(f.km);
  if (!Number.isInteger(fee) || fee < 0) e.ownCourierFee = 'هزینه‌ی ارسال را بنویسید';
  else if (limits && fee > limits.maxFee) e.ownCourierFee = `حداکثر ${formatNumber(limits.maxFee)} تومان`;
  if (!(km > 0)) e.ownCourierRadiusKm = 'شعاع ارسال را بنویسید';
  else if (limits && km > limits.maxRadiusKm)
    e.ownCourierRadiusKm = `حداکثر ${formatDecimal(limits.maxRadiusKm)} کیلومتر`;
  return e;
}

/** Request fields; fee/radius exist only for the own courier. */
export function deliveryBody(f: DeliveryForm & { provider: Provider }) {
  const own = f.provider === 'RESTAURANT';
  return {
    deliveryProvider: f.provider,
    ownCourierFee: own ? Number(f.fee) : null,
    ownCourierRadiusKm: own ? Number(f.km) : null,
  };
}

/** Form state from the server settings. */
export const formOf = (s: RestaurantSettings): DeliveryForm => ({
  provider: s.deliveryProvider ?? null,
  fee: s.ownCourierFee == null ? '' : String(s.ownCourierFee),
  km: s.ownCourierRadiusKm == null ? '' : String(s.ownCourierRadiusKm),
});

/** Who collects cash depends on the method (D-207, D-210); pickup is always the restaurant. */
export function cashSub(provider: Provider | null): string {
  if (provider === 'RESTAURANT')
    return 'پیک خودتان مبلغ را از مشتری می‌گیرد؛ در مراجعهٔ حضوری هم خودتان دریافت می‌کنید.';
  if (provider === 'LOGHMECHI')
    return `پیک ${BRAND.name} مبلغ را از مشتری می‌گیرد؛ در مراجعهٔ حضوری خودتان دریافت می‌کنید.`;
  return 'در مراجعهٔ حضوری مبلغ را خودتان از مشتری می‌گیرید.';
}
