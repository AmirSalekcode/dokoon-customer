import { z } from 'zod';
import { normalizeDigits } from '@/lib/format';

/**
 * Restaurant profile forms (KAN-223, D-203/D-207, contract `DeliverySettingsInput` / `FinanceOverrides`).
 * Persian/Arabic digits and the Arabic decimal mark are normalized first; the server validates again.
 */
z.config({ jitless: true });

const clean = (s: string) => normalizeDigits(s).replace(/[٫,]/g, '.').trim();

export const COMMISSION_MSG = 'درصد کمیسیون را بین ۰ تا ۱۰۰ و با حداکثر یک رقم اعشار وارد کنید.';
/** Empty = the global default (`null`); otherwise 0–100 with at most one decimal. */
export const commissionSchema = z
  .string()
  .transform(clean)
  .pipe(
    z
      .string()
      .refine((s) => s === '' || /^\d{1,3}(\.\d)?$/.test(s), COMMISSION_MSG)
      .refine((s) => s === '' || Number(s) <= 100, COMMISSION_MSG)
      .transform((s) => (s === '' ? null : Number(s))),
  );

export const FEE_MSG = 'هزینه‌ی ارسال را به تومان و به‌صورت عدد صحیح وارد کنید.';
export const RADIUS_MSG = 'محدوده را به کیلومتر و بزرگ‌تر از صفر وارد کنید (حداکثر دو رقم اعشار).';

const fee = z
  .string()
  .transform(clean)
  .pipe(
    z
      .string()
      .regex(/^\d{1,9}$/, FEE_MSG)
      .transform(Number),
  );
const radius = z
  .string()
  .transform(clean)
  .pipe(
    z
      .string()
      .regex(/^\d{1,3}(\.\d{1,2})?$/, RADIUS_MSG)
      .transform(Number)
      .refine((n) => n > 0, RADIUS_MSG),
  );

/** Courier type: RESTAURANT needs the delivery fee and area (§6.A); LOGHMECHI carries neither. */
export const deliveryFormSchema = z.discriminatedUnion('deliveryProvider', [
  z.object({ deliveryProvider: z.literal('LOGHMECHI') }),
  z.object({
    deliveryProvider: z.literal('RESTAURANT'),
    ownCourierFee: fee,
    ownCourierRadiusKm: radius,
  }),
]);
export type DeliveryForm = z.output<typeof deliveryFormSchema>;
