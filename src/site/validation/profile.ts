import { z } from 'zod';

/** Rules of the new customer's profile (`PATCH /me`, KAN-144), as in the customer app; the server checks again. */
z.config({ jitless: true });

export const REFERRAL = /^DOKOON-[A-Z0-9]+$/;

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  referral: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.union([z.literal(''), z.string().regex(REFERRAL)])),
});
