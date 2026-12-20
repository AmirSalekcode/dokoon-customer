import { normalizeDigits } from '@/lib/format';

/**
 * City form (KAN-235, contract `AdminCityInput`). Coordinates are stored as numbers (never a map-provider id);
 * the zone is a circle around the centre. Hours: per weekday up to two ranges, `from < to`, no overlap. The
 * server validates again.
 */
export const LAT = { min: 24.5, max: 40.5 } as const;
export const LNG = { min: 43.5, max: 63.5 } as const;
export const RADIUS = { min: 1, max: 100 } as const;
/** 0 = Saturday … 6 = Friday (Persian week). */
export const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'] as const;

export interface RangeForm {
  from: string;
  to: string;
}
export interface CityForm {
  name: string;
  lat: string;
  lng: string;
  radius: string;
  /** Per weekday two slots; an empty slot is unused, a day with both empty is closed. */
  hours: [RangeForm, RangeForm][];
  supportPhone: string;
}
export type CityErrors = Record<string, string>;

export const NAME_MSG = 'نام شهر را بین ۲ تا ۴۰ نویسه بنویسید.';
export const LAT_MSG = 'عرض جغرافیایی باید عددی بین ۲۴٫۵ تا ۴۰٫۵ باشد.';
export const LNG_MSG = 'طول جغرافیایی باید عددی بین ۴۳٫۵ تا ۶۳٫۵ باشد.';
export const RADIUS_MSG = 'شعاع محدوده را بین ۱ تا ۱۰۰ کیلومتر بنویسید.';
export const TIME_MSG = 'ساعت را به‌صورت ۲۴ ساعته (مثل ۰۹:۰۰) و با پایان بعد از شروع بنویسید.';
export const OVERLAP_MSG = 'بازه‌های این روز روی هم افتاده‌اند.';
export const PHONE_MSG = 'شماره را با کد شهر و فقط رقم بنویسید (مثل ۰۲۱۱۲۳۴۵۶۷۸) یا خالی بگذارید.';
export const HOURS_ACTIVE_MSG = 'برای فعال‌سازی دست‌کم یک روز کاری لازم است.';

export const emptyHours = (): [RangeForm, RangeForm][] =>
  Array.from({ length: 7 }, () => [
    { from: '', to: '' },
    { from: '', to: '' },
  ]);

const norm = (s: string) => normalizeDigits(s).trim();
const time = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** Accepts «۳۲٫۰۱» and «32.01». */
const num = (s: string): number | null => {
  const t = norm(s).replace(/[٫,]/g, '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

export interface CityPayload {
  name: string;
  center: { lat: number; lng: number };
  radiusKm: number;
  hours: { days: { day: number; ranges: { from: string; to: string }[] }[] };
  supportPhone: string | null;
}

export function parseCity(
  f: CityForm,
  opts: { needHours?: boolean } = {},
): { ok: true; data: CityPayload } | { ok: false; errors: CityErrors } {
  const errors: CityErrors = {};
  const name = f.name.trim();
  if (name.length < 2 || name.length > 40) errors.name = NAME_MSG;
  const lat = num(f.lat);
  if (lat === null || lat < LAT.min || lat > LAT.max) errors.lat = LAT_MSG;
  const lng = num(f.lng);
  if (lng === null || lng < LNG.min || lng > LNG.max) errors.lng = LNG_MSG;
  const radius = num(f.radius);
  if (radius === null || radius < RADIUS.min || radius > RADIUS.max) errors.radius = RADIUS_MSG;

  const days: CityPayload['hours']['days'] = [];
  f.hours.forEach((slots, day) => {
    const ranges: { from: string; to: string }[] = [];
    slots.forEach((r, i) => {
      const from = norm(r.from);
      const to = norm(r.to);
      if (!from && !to) return;
      if (!time(from) || !time(to) || to <= from) errors[`hours${day}-${i}`] = TIME_MSG;
      else ranges.push({ from, to });
    });
    ranges.sort((a, b) => (a.from < b.from ? -1 : 1));
    if (ranges.length === 2 && ranges[1].from < ranges[0].to) errors[`hours${day}`] = OVERLAP_MSG;
    if (ranges.length) days.push({ day, ranges });
  });
  if (opts.needHours && days.length === 0) errors.hours = HOURS_ACTIVE_MSG;

  const t = norm(f.supportPhone).replace(/[\s-]/g, '');
  if (t !== '' && !/^0[0-9]{2,10}$/.test(t)) errors.supportPhone = PHONE_MSG;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      center: { lat: lat as number, lng: lng as number },
      radiusKm: radius as number,
      hours: { days },
      supportPhone: t === '' ? null : t,
    },
  };
}
