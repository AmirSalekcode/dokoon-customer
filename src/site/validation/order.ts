import { z } from 'zod';

/**
 * Limits of the order forms that have no form module of their own (KAN-173): the one cart note
 * (`OrderDraft.note`) and the order rating (`POST /orders/{id}/rating`, KAN-156). Mirrored in the contract and
 * checked by `contract.test.ts`; the server validates again.
 */
// zod would probe `new Function`, which the site's Content-Security-Policy forbids and reports.
z.config({ jitless: true });

export const NOTE_MAX = 300;
export const RATING_TEXT_MAX = 500;

const stars = z.number().int().min(1).max(5);

/** The body the rating page sends: restaurant stars required, courier stars and text optional. */
export const ratingSchema = z.object({
  restaurantStars: stars,
  courierStars: stars.optional(),
  text: z.string().max(RATING_TEXT_MAX).optional(),
});
