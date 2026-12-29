import { normalizeDigits } from '@/lib/format';
import { BRAND } from '@/brand';

/**
 * Support settings form (KAN-244, D-220/D-221/D-222, contract `AdminSupportSettings`). Phone and hours may be
 * empty (apps hide the call button / the hours text); there are no default numbers or hours in code. The
 * server validates again.
 */
export type Role = 'CUSTOMER' | 'RESTAURANT' | 'COURIER';
export const ROLES: readonly Role[] = ['CUSTOMER', 'RESTAURANT', 'COURIER'];
export const MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type Mime = (typeof MIME)[number];
/** 0 = Saturday … 6 = Friday (Persian week). */
export const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'] as const;

export interface ReasonForm {
  code: string;
  label: string;
  active: boolean;
  orderRequired: boolean;
  /** Existing reasons keep their code (old tickets point at it). */
  isNew: boolean;
}
export interface RejectForm {
  id: string;
  label: string;
  delivery: boolean;
  pickup: boolean;
  /** Who is at fault (D-251); RESTAURANT makes the cancel carry the fault costs. */
  fault: Fault;
  isNew: boolean;
}
export type Fault = 'RESTAURANT' | 'LOGHMECHI' | 'CUSTOMER' | 'NONE';
export const FAULTS: readonly Fault[] = ['NONE', 'RESTAURANT', 'LOGHMECHI', 'CUSTOMER'];
export const FAULT_LABEL: Record<Fault, string> = {
  NONE: 'بدون تقصیر',
  RESTAURANT: 'تقصیر رستوران',
  LOGHMECHI: `تقصیر ${BRAND.name}`,
  CUSTOMER: 'تقصیر مشتری',
};
export interface SupportForm {
  phone: string;
  priorityPhone: string;
  /** Per weekday: '' = closed. */
  hours: { from: string; to: string }[];
  holidays: string[];
  grace: string;
  maxCount: string;
  maxMb: string;
  types: Mime[];
  reasons: Record<Role, ReasonForm[]>;
  rejects: RejectForm[];
  faq: { q: string; a: string }[];
  courierFaq: { q: string; a: string }[];
}

export const PHONE_MSG = 'شماره را با کد شهر و فقط رقم بنویسید (مثل ۰۲۱۱۲۳۴۵۶۷۸) یا خالی بگذارید.';
export const HOURS_MSG =
  'ساعت شروع و پایان هر روز را به‌صورت ۲۴ ساعته (مثل ۰۹:۰۰) و با پایان بعد از شروع بنویسید.';
export const GRACE_MSG = 'مهلت تماس فوری را بین ۰ تا ۲۴۰ دقیقه بنویسید.';
export const COUNT_MSG = 'تعداد عکس را بین ۰ تا ۱۰ بنویسید.';
export const SIZE_MSG = 'حجم هر عکس را بین ۱ تا ۲۰ مگابایت بنویسید.';
export const TYPES_MSG = 'دست‌کم یک فرمت عکس را انتخاب کنید.';
export const CODE_MSG = 'شناسه را با حروف کوچک انگلیسی، عدد و _ (حداکثر ۴۰) بنویسید.';
export const DUP_MSG = 'این شناسه تکراری است.';
export const LABEL_MSG = 'عنوان را بین ۱ تا ۶۰ نویسه بنویسید.';
export const APPLIES_MSG = 'دست‌کم یکی از «ارسال» یا «حضوری» را انتخاب کنید.';
export const FAQ_MSG = 'سؤال (تا ۲۰۰ نویسه) و پاسخ (تا ۲٬۰۰۰ نویسه) را کامل بنویسید.';

export type SupportErrors = Record<string, string>;

const phoneOf = (s: string): string | null | undefined => {
  const t = normalizeDigits(s).replace(/[\s-]/g, '');
  if (t === '') return null;
  return /^0[0-9]{2,10}$/.test(t) ? t : undefined;
};
const time = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizeDigits(s).trim());
const norm = (s: string) => normalizeDigits(s).trim();

export interface SupportPayload {
  phone: string | null;
  restaurantPriorityPhone: string | null;
  workingHours: {
    days: { day: number; ranges: { from: string; to: string }[] }[];
    timezone: string;
    holidays: string[];
  } | null;
  activeOrderGraceMinutes: number;
  attachments: { maxCount: number; maxBytes: number; types: Mime[] };
  reasons: Record<Role, { code: string; label: string; active: boolean; orderRequired?: boolean }[]>;
  rejectReasons: { id: string; label: string; fault: Fault; appliesTo: ('DELIVERY' | 'PICKUP')[] }[];
  restaurantFaq: { q: string; a: string }[];
  courierFaq: { q: string; a: string }[];
}

export function parseSupport(
  f: SupportForm,
): { ok: true; data: SupportPayload } | { ok: false; errors: SupportErrors } {
  const errors: SupportErrors = {};
  const phone = phoneOf(f.phone);
  if (phone === undefined) errors.phone = PHONE_MSG;
  const priority = phoneOf(f.priorityPhone);
  if (priority === undefined) errors.priorityPhone = PHONE_MSG;

  const days: SupportPayload['workingHours'] & object = { days: [], timezone: 'Asia/Tehran', holidays: [] };
  f.hours.forEach((h, i) => {
    const from = norm(h.from);
    const to = norm(h.to);
    if (!from && !to) return;
    if (!time(from) || !time(to) || to <= from) errors[`hours${i}`] = HOURS_MSG;
    else days.days.push({ day: i, ranges: [{ from, to }] });
  });
  days.holidays = [...f.holidays].sort();
  const workingHours = days.days.length || days.holidays.length ? days : null;

  const grace = Number(norm(f.grace));
  if (!/^\d{1,3}$/.test(norm(f.grace)) || grace > 240) errors.grace = GRACE_MSG;
  const count = Number(norm(f.maxCount));
  if (!/^\d{1,2}$/.test(norm(f.maxCount)) || count > 10) errors.maxCount = COUNT_MSG;
  const mb = Number(norm(f.maxMb));
  if (!/^\d{1,2}$/.test(norm(f.maxMb)) || mb < 1 || mb > 20) errors.maxMb = SIZE_MSG;
  if (count > 0 && f.types.length === 0) errors.types = TYPES_MSG;

  const reasons = { CUSTOMER: [], RESTAURANT: [], COURIER: [] } as SupportPayload['reasons'];
  for (const role of ROLES) {
    const seen = new Set<string>();
    f.reasons[role].forEach((r, i) => {
      const code = r.code.trim();
      const key = `reason-${role}-${i}`;
      if (!/^[a-z0-9_]{1,40}$/.test(code)) errors[`${key}-code`] = CODE_MSG;
      else if (seen.has(code)) errors[`${key}-code`] = DUP_MSG;
      seen.add(code);
      const label = r.label.trim();
      if (label.length < 1 || label.length > 60) errors[`${key}-label`] = LABEL_MSG;
      reasons[role].push({
        code,
        label,
        active: r.active,
        ...(r.orderRequired ? { orderRequired: true } : {}),
      });
    });
  }

  const rejectReasons: SupportPayload['rejectReasons'] = [];
  const seenReject = new Set<string>();
  f.rejects.forEach((r, i) => {
    const id = r.id.trim();
    if (!/^[a-z0-9_]{1,40}$/.test(id)) errors[`reject-${i}-id`] = CODE_MSG;
    else if (seenReject.has(id)) errors[`reject-${i}-id`] = DUP_MSG;
    seenReject.add(id);
    const label = r.label.trim();
    if (label.length < 1 || label.length > 60) errors[`reject-${i}-label`] = LABEL_MSG;
    if (!r.delivery && !r.pickup) errors[`reject-${i}-applies`] = APPLIES_MSG;
    rejectReasons.push({
      id,
      label,
      fault: r.fault,
      appliesTo: [...(r.delivery ? (['DELIVERY'] as const) : []), ...(r.pickup ? (['PICKUP'] as const) : [])],
    });
  });

  const faqOf = (rows: SupportForm['faq'], key: 'faq' | 'courierFaq') =>
    rows.map((x, i) => {
      const q = x.q.trim();
      const a = x.a.trim();
      if (!q || q.length > 200 || !a || a.length > 2000) errors[`${key}-${i}`] = FAQ_MSG;
      return { q, a };
    });
  const restaurantFaq = faqOf(f.faq, 'faq');
  const courierFaq = faqOf(f.courierFaq, 'courierFaq');

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      phone: phone ?? null,
      restaurantPriorityPhone: priority ?? null,
      workingHours,
      activeOrderGraceMinutes: grace,
      attachments: { maxCount: count, maxBytes: mb * 1024 * 1024, types: f.types },
      reasons,
      rejectReasons,
      restaurantFaq,
      courierFaq,
    },
  };
}
