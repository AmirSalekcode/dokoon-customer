import type { Destination } from '../pickers/DestinationSelect';
import { isDestinationComplete } from '../pickers/DestinationSelect';

/** Banner form (KAN-232, contract `BannerInput`); the server validates again. */
export type BannerKind = 'MAIN' | 'PROMO';
export interface BannerForm {
  title: string;
  kind: BannerKind;
  cityId: string;
  startDay: string;
  endDay: string;
  destination: Destination;
  /** True when an image is already saved or a new one was picked. */
  hasImage: boolean;
}
export type BannerErrors = Partial<
  Record<'title' | 'cityId' | 'image' | 'startDay' | 'endDay' | 'destination', string>
>;

export const TITLE_MSG = 'عنوان را بین ۲ تا ۶۰ نویسه بنویسید.';
export const CITY_MSG = 'شهر را انتخاب کنید.';
export const IMAGE_MSG = 'عکس بنر را بارگذاری کنید.';
export const START_MSG = 'روز شروع را انتخاب کنید.';
export const END_MSG = 'روز پایان را انتخاب کنید.';
export const PAST_START_MSG = 'شروع نمایش نمی‌تواند قبل از امروز باشد.';
export const ORDER_MSG = 'پایان نمایش باید همان روز یا بعد از شروع باشد.';
export const DESTINATION_MSG = 'مقصد بنر را کامل انتخاب کنید.';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `create` also refuses a start day before `today` (an edit may keep its old start). Days are Tehran
 * `YYYY-MM-DD` strings, so a plain string compare is a date compare.
 */
export function parseBanner(
  f: BannerForm,
  mode: 'create' | 'edit',
  today: string,
): { ok: true } | { ok: false; errors: BannerErrors } {
  const errors: BannerErrors = {};
  const title = f.title.trim();
  if (title.length < 2 || title.length > 60) errors.title = TITLE_MSG;
  if (!f.cityId) errors.cityId = CITY_MSG;
  if (!f.hasImage) errors.image = IMAGE_MSG;
  if (!DAY.test(f.startDay)) errors.startDay = START_MSG;
  else if (mode === 'create' && f.startDay < today) errors.startDay = PAST_START_MSG;
  if (!DAY.test(f.endDay)) errors.endDay = END_MSG;
  else if (DAY.test(f.startDay) && f.endDay < f.startDay) errors.endDay = ORDER_MSG;
  if (!isDestinationComplete(f.destination)) errors.destination = DESTINATION_MSG;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

export type BannerStatus = 'active' | 'scheduled' | 'ended' | 'off';
export const BANNER_STATUS: Record<BannerStatus, { text: string; tone: 'ink' | 'red' }> = {
  active: { text: 'فعال', tone: 'ink' },
  scheduled: { text: 'زمان‌بندی‌شده', tone: 'ink' },
  ended: { text: 'پایان‌یافته', tone: 'red' },
  off: { text: 'غیرفعال', tone: 'red' },
};

/** Status shown in the list, derived from the day range and the switch (never stored): the end day is included. */
export function bannerStatus(
  b: { startDay: string; endDay: string; enabled: boolean },
  today: string,
): BannerStatus {
  if (b.endDay < today) return 'ended';
  if (!b.enabled) return 'off';
  return b.startDay > today ? 'scheduled' : 'active';
}
