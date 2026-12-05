import { z } from 'zod';
import type { AddressInput, LatLng } from '@/api/types';
import { normalizeDigits, normalizePhone } from '@/lib/format';

/**
 * The add-address form (`POST /addresses`, KAN-152). It helps the user; the server validates again and
 * decides the service zone (422). An address is never saved without coordinates (D-156).
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

const digits = (max: number, message: string) =>
  z
    .string()
    .transform((v) => normalizeDigits(v).trim())
    .pipe(z.string().regex(new RegExp(`^[0-9]{0,${max}}$`), message));

const SCHEMA = z.object({
  title: z.string().trim().min(1, 'عنوان آدرس را انتخاب کنید').max(30, 'عنوان کوتاه‌تر باشد'),
  fullText: z.string().trim().min(5, 'آدرس را کامل‌تر بنویسید').max(200, 'آدرس حداکثر ۲۰۰ نویسه است'),
  plaque: digits(5, 'پلاک فقط عدد (تا ۵ رقم)'),
  unit: digits(4, 'واحد فقط عدد (تا ۴ رقم)'),
  recipientName: z.string().trim().min(2, 'نام گیرنده را بنویسید').max(60, 'نام گیرنده طولانی است'),
  recipientPhone: z
    .string()
    .transform(normalizePhone)
    .pipe(z.string().regex(/^09\d{9}$/, 'شماره موبایل معتبر نیست')),
  location: z.object(
    { lat: z.number().finite(), lng: z.number().finite() },
    'محل تحویل را روی نقشه مشخص کنید',
  ),
});

export interface AddressForm {
  title: string;
  fullText: string;
  plaque: string;
  unit: string;
  recipientName: string;
  recipientPhone: string;
  location: LatLng | null;
}

export type AddressResult = { ok: true; body: AddressInput } | { ok: false; errors: Record<string, string> };

export function validateAddress(form: AddressForm): AddressResult {
  const result = SCHEMA.safeParse(form);
  if (!result.success) {
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, errors };
  }
  const { plaque, unit, ...rest } = result.data;
  return { ok: true, body: { ...rest, ...(plaque ? { plaque } : {}), ...(unit ? { unit } : {}) } };
}
