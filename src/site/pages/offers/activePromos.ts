import { isActive } from '@/lib/discount';

/** Promo codes that have not expired; the same rule as the food discounts (`isActive`). */
export function activePromos<T extends { expiresAt?: string | null }>(
  promos: T[],
  now: number = Date.now(),
): T[] {
  return promos.filter((p) => isActive(p.expiresAt, now));
}
