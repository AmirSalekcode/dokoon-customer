import { z } from 'zod';
import { normalizeReferral, REFERRAL } from '@/lib/referral';

/** Rules of the new customer's profile (`PATCH /me`, KAN-144), as in the customer app; the server checks again. */
z.config({ jitless: true });

export { REFERRAL };

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  referral: z
    .string()
    .transform(normalizeReferral)
    .pipe(z.union([z.literal(''), z.string().regex(REFERRAL)])),
});
