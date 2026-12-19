import { z } from 'zod';
import { CANCEL_REASONS, type CancelReasonId } from '@/features/orderForms';

/**
 * Rules of the cancel form (KAN-155): the same limits as the customer app. They help the user;
 * the server validates everything again.
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

const ids = <T extends string>(list: { id: T }[]) => list.map((x) => x.id) as [T, ...T[]];

type Result<B, K extends string> = { ok: true; body: B } | { ok: false; errors: Partial<Record<K, string>> };

const errorsOf = <K extends string>(issues: z.core.$ZodIssue[]) => {
  const errors: Partial<Record<K, string>> = {};
  for (const i of issues) {
    const key = String(i.path[0]) as K;
    errors[key] ??= i.message;
  }
  return errors;
};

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
