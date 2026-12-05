import { z } from 'zod';
import {
  CANCEL_REASONS,
  type CancelReasonId,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_COUNT,
  PHOTO_TYPES,
  REPORT_TYPES,
  type ReportTypeId,
} from '@/features/orderForms';
import { toFaDigits } from '@/lib/format';

/**
 * Rules of the cancel and report forms (KAN-155): the same limits as the customer app. They help the user;
 * the server validates everything again.
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

const ids = <T extends string>(list: { id: T }[]) => list.map((x) => x.id) as [T, ...T[]];

const TEXT_MSG = `توضیح را بنویسید (${toFaDigits(3)} تا ${toFaDigits(500)} نویسه)`;
const reportSchema = z.object({
  typeId: z.enum(ids(REPORT_TYPES), 'نوع مشکل را انتخاب کنید'),
  text: z.string().trim().min(3, TEXT_MSG).max(500, TEXT_MSG),
  photos: z.array(z.string()).max(PHOTO_MAX_COUNT, `حداکثر ${toFaDigits(PHOTO_MAX_COUNT)} عکس`),
});

export interface ReportBody {
  typeId: ReportTypeId;
  text: string;
  photoUploadIds?: string[];
}
type Result<B, K extends string> = { ok: true; body: B } | { ok: false; errors: Partial<Record<K, string>> };

const errorsOf = <K extends string>(issues: z.core.$ZodIssue[]) => {
  const errors: Partial<Record<K, string>> = {};
  for (const i of issues) {
    const key = String(i.path[0]) as K;
    errors[key] ??= i.message;
  }
  return errors;
};

export function validateReport(v: {
  typeId: string;
  text: string;
  photoIds: string[];
}): Result<ReportBody, 'typeId' | 'text' | 'photos'> {
  const r = reportSchema.safeParse({ typeId: v.typeId, text: v.text, photos: v.photoIds });
  if (!r.success) return { ok: false, errors: errorsOf(r.error.issues) };
  const { typeId, text, photos } = r.data;
  return { ok: true, body: { typeId, text, ...(photos.length ? { photoUploadIds: photos } : {}) } };
}

const cancelSchema = z
  .object({
    reasonId: z.enum(ids(CANCEL_REASONS), 'دلیل لغو را انتخاب کنید'),
    text: z.string().trim().max(300, 'توضیح حداکثر ۳۰۰ نویسه است'),
  })
  .refine((v) => v.reasonId !== 'other' || v.text.length >= 3, {
    path: ['text'],
    message: 'دلیل لغو را کوتاه بنویسید',
  });

export interface CancelBody {
  reasonId: CancelReasonId;
  text?: string;
}

export function validateCancel(v: {
  reasonId: string;
  text: string;
}): Result<CancelBody, 'reasonId' | 'text'> {
  const r = cancelSchema.safeParse(v);
  if (!r.success) return { ok: false, errors: errorsOf(r.error.issues) };
  return { ok: true, body: { reasonId: r.data.reasonId, ...(r.data.text ? { text: r.data.text } : {}) } };
}

/** Why a picked photo cannot be sent (type or size), or null. Checked before any upload. */
export function photoError(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'فقط عکس jpeg، png یا webp قابل ارسال است.';
  if (file.size > PHOTO_MAX_BYTES) return `حجم عکس باید کمتر از ${toFaDigits(5)} مگابایت باشد`;
  return null;
}
