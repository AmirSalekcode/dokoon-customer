import { toFaDigits } from '@/lib/format';
import type { RestaurantSettings } from '../api/types';
import { BRAND } from '@/brand';

/** Only a restaurant that delivers with its own courier has the «پیک من امروز نیست» switch (D-248). */
export const hasOwnCourier = (s: RestaurantSettings | null): s is RestaurantSettings =>
  s?.deliveryProvider === 'RESTAURANT';
/** The switch is ON while the own courier is unavailable (ownCourierAvailableToday === false). */
export const courierOff = (s: RestaurantSettings | null) =>
  hasOwnCourier(s) && s.ownCourierAvailableToday === false;

export const COURIER_OFF_TITLE = 'پیک خودم امروز در دسترس نیست';
export const COURIER_ID_FAILED = 'وضعیت پیک ذخیره نشد؛ دوباره تلاش کنید';

/** «تا ساعت ۰۰:۰۰ فردا» from the server's reset time (Tehran), or a plain «تا پایان امروز». */
export function untilText(until: string | null | undefined): string {
  if (!until) return 'تا پایان امروز';
  const d = new Date(until);
  if (Number.isNaN(d.getTime())) return 'تا پایان امروز';
  const time = new Intl.DateTimeFormat('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tehran',
  }).format(d);
  return `تا ساعت ${toFaDigits(time)}`;
}

/** What turning it off does to NEW orders (D-248); running orders are not affected. */
export const offConsequence = (fallback: boolean) =>
  fallback
    ? `تا ساعت اعلام‌شده سفارش‌های جدید با پیک ${BRAND.name} ارسال می‌شوند و مشتری می‌تواند حضوری تحویل بگیرد. سفارش‌های در جریان تغییری نمی‌کنند.`
    : 'تا ساعت اعلام‌شده مشتری برای سفارش‌های جدید فقط گزینه‌ی تحویل حضوری را می‌بیند. سفارش‌های در جریان تغییری نمی‌کنند.';
export const FALLBACK_TITLE = `جایگزینی با پیک ${BRAND.name}`;
export const FALLBACK_SUB = `وقتی پیک شما در دسترس نیست، سفارش‌های جدید با پیک ${BRAND.name} ارسال شوند. اگر خاموش باشد، فقط تحویل حضوری ارائه می‌شود.`;
