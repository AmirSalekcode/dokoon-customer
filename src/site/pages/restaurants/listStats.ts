import type { RestaurantCard } from '@/api/types';

export interface ListStats {
  total: number;
  open: number;
  discount: number;
}

/** A restaurant has a discount when the server says so: an offer line or a «٪» badge (contract-notes §39). */
export function hasDiscount(r: RestaurantCard): boolean {
  return !!r.offer || !!r.badge?.text?.includes('٪');
}

/**
 * Live numbers for the list hero (KAN-193). Counted from the loaded list, so they are only given when the
 * whole list is loaded; a partial count would be wrong.
 */
export function listStats(items: RestaurantCard[], complete: boolean): ListStats | null {
  if (!complete || items.length === 0) return null;
  return {
    total: items.length,
    open: items.filter((r) => r.open !== false).length,
    discount: items.filter(hasDiscount).length,
  };
}
