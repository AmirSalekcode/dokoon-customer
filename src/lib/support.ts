import { Capacitor } from '@capacitor/core';
import { toFaDigits } from './format';

/**
 * Shared support logic (KAN-267, D-212, D-220, D-222): used by the customer app, the site (KAN-268) and the
 * restaurant/courier apps (KAN-269). Every number here (phone, hours, upload limits, urgent-call time) comes
 * from the server (admin settings, D-221); nothing is defaulted in code.
 */
export type TicketStatus = 'SUBMITTED' | 'IN_REVIEW' | 'ANSWERED';

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  SUBMITTED: 'ثبت شد',
  IN_REVIEW: 'در حال بررسی',
  ANSWERED: 'پاسخ داده شد',
};

export interface SupportHoursLike {
  days?: { day: number; ranges: { from: string; to: string }[] }[];
  timezone?: string;
}
export interface AttachmentRulesLike {
  maxCount: number;
  maxBytes: number;
  types: string[];
}

/**
 * «درخواست لغو» of an accepted order (D-267) is a normal ticket: the server's own `cancel_request` reason when
 * the admin has one, else «سایر». Empty = neither exists, so the customer picks a reason.
 */
export const CANCEL_TICKET = {
  topic: 'cancel',
  title: 'درخواست لغو سفارش',
  text: 'درخواست لغو این سفارش را دارم.',
  hint: 'پشتیبانی از رستوران می‌پرسد؛ فقط اگر آماده‌سازی غذا شروع نشده باشد، سفارش لغو می‌شود.',
};
export const cancelReason = (reasons: { code: string }[]): string =>
  ['cancel_request', 'other'].find((c) => reasons.some((r) => r.code === c)) ?? '';

/** Day 0 = Saturday (contract SupportHours). */
const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

const rangesText = (ranges: { from: string; to: string }[]) =>
  ranges.length ? ranges.map((r) => `${toFaDigits(r.from)} تا ${toFaDigits(r.to)}`).join('، ') : 'تعطیل';

/** Weekly hours as rows: runs of days with the same ranges; all seven equal → «همه‌روزه». null → none. */
export function hoursRows(hours: SupportHoursLike | null | undefined): { days: string; time: string }[] {
  if (!hours?.days) return [];
  const perDay = DAY_NAMES.map((_, day) => rangesText(hours.days!.find((d) => d.day === day)?.ranges ?? []));
  if (perDay.every((t) => t === perDay[0])) return [{ days: 'همه‌روزه', time: perDay[0] }];
  const rows: { days: string; time: string }[] = [];
  let start = 0;
  for (let i = 1; i <= 7; i++) {
    if (i < 7 && perDay[i] === perDay[start]) continue;
    const days = i - 1 === start ? DAY_NAMES[start] : `${DAY_NAMES[start]} تا ${DAY_NAMES[i - 1]}`;
    rows.push({ days, time: perDay[start] });
    start = i;
  }
  return rows;
}

/** Server `nextOpenAt` → «شنبه ساعت ۰۹:۰۰» in the line's timezone. Empty when missing or invalid. */
export function nextOpenText(iso: string | null | undefined, timeZone = 'Asia/Tehran'): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const weekday = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone }).format(at);
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${weekday} ساعت ${toFaDigits(`${get('hour')}:${get('minute')}`)}`;
}

/** The urgent call stays until the server's `urgentCallUntil` (D-222 grace is applied by the server). */
export function urgentCallOpen(until: string | null | undefined, now = Date.now()): boolean {
  if (!until) return false;
  const t = Date.parse(until);
  return !Number.isNaN(t) && now < t;
}

/**
 * The open-ended `urgentCallUntil` a server sends for an order that is still active (and `end + grace` after it).
 * Only the mocks use it; the apps read the server value (courier KAN-265, restaurant KAN-271).
 */
export const WHILE_ACTIVE = '9999-12-31T23:59:59.000Z';

const TYPE_LABELS: Record<string, string> = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' };
const typesText = (types: string[]) => {
  const names = [...new Set(types.map((t) => TYPE_LABELS[t] ?? t))];
  return names.length > 1 ? `${names.slice(0, -1).join('، ')} یا ${names.at(-1)}` : (names[0] ?? '');
};
const mbText = (bytes: number) => toFaDigits(Math.round((bytes / (1024 * 1024)) * 10) / 10);

/** Client-side check against the server rules (the server checks again). null = ok. */
export function checkPhoto(file: File, rules: AttachmentRulesLike, current: number): string | null {
  if (current >= rules.maxCount) return `حداکثر ${toFaDigits(rules.maxCount)} عکس می‌توانید بفرستید`;
  if (!rules.types.includes(file.type)) return `فقط عکس ${typesText(rules.types)} قابل ارسال است`;
  if (file.size > rules.maxBytes) return `حجم هر عکس باید حداکثر ${mbText(rules.maxBytes)} مگابایت باشد`;
  return null;
}

export const attachmentHint = (rules: AttachmentRulesLike) =>
  `تا ${toFaDigits(rules.maxCount)} عکس، هر کدام حداکثر ${mbText(rules.maxBytes)} مگابایت؛ فرمت ${typesText(rules.types)}`;

/** Only http(s)/blob URLs reach an <img src> (signed upload URLs, local previews). */
export function safeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return ['https:', 'http:', 'blob:'].includes(u.protocol) ? url : null;
  } catch {
    return null;
  }
}

export type PhoneMode = 'tel' | 'copy';

/**
 * Phones (D-212 §3.4): a touch device / the Android app opens the dialer (`tel:`); a desktop pointer shows the
 * number with a copy button.
 */
export function phoneMode(
  matchMedia: ((q: string) => { matches: boolean }) | undefined = typeof window === 'undefined'
    ? undefined
    : window.matchMedia?.bind(window),
): PhoneMode {
  if (Capacitor.isNativePlatform()) return 'tel';
  if (!matchMedia) return 'tel';
  return matchMedia('(pointer: coarse)').matches ? 'tel' : 'copy';
}
