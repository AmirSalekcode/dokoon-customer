import { z } from 'zod';
import { normalizePhone } from '@/lib/format';

/**
 * Rules of the cooperation form (`POST /partner-requests`, KAN-142). They help the visitor; the server
 * validates everything again. Mirrored in the contract by KAN-173 (contract note 45).
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

export const VEHICLES = ['موتورسیکلت', 'خودرو', 'دوچرخه'] as const;
export type PartnerKind = 'restaurant' | 'courier';

const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

const common = {
  name: text(2, 60, 'نام را کامل بنویسید (۲ تا ۶۰ نویسه)'),
  phone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(/^09\d{9}$/, 'شماره‌ی موبایل درست نیست')),
  cityId: z.string().min(1, 'شهر را انتخاب کنید'),
};

const SCHEMAS = {
  restaurant: z.object({
    ...common,
    business: text(2, 60, 'نام رستوران را کامل بنویسید (۲ تا ۶۰ نویسه)'),
    address: text(5, 300, 'آدرس را کامل‌تر بنویسید (۵ تا ۳۰۰ نویسه)'),
  }),
  courier: z.object({
    ...common,
    vehicle: z.enum(VEHICLES, 'نوع وسیله را انتخاب کنید'),
    area: text(2, 120, 'محدوده‌ی فعالیت را بنویسید (۲ تا ۱۲۰ نویسه)'),
  }),
};

export interface PartnerRequest {
  kind: PartnerKind;
  name: string;
  phone: string;
  cityId: string;
  /** What the contract has no field for (contract note 12). */
  extra: Record<string, string>;
}

export type ApplyResult = { ok: true; body: PartnerRequest } | { ok: false; errors: Record<string, string> };

export function validateApply(kind: PartnerKind, values: Record<string, string>): ApplyResult {
  const filled = Object.fromEntries(Object.keys(SCHEMAS[kind].shape).map((k) => [k, values[k] ?? '']));
  const result = SCHEMAS[kind].safeParse(filled);
  if (!result.success) {
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, errors };
  }
  const { name, phone, cityId, ...extra } = result.data;
  return { ok: true, body: { kind, name, phone, cityId, extra: extra as Record<string, string> } };
}
