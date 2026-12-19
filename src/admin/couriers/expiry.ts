/**
 * Expiry badge of a courier document (KAN-224). The state comes only from the date the server sends and the
 * current day; the warning window is one constant so it is easy to change ([default] 30 days, D-222 style).
 */
export const EXPIRY_WARN_DAYS = 30;
export type ExpiryState = 'none' | 'ok' | 'soon' | 'expired';

const DAY_MS = 86_400_000;
/** Whole days from `now` (Tehran calendar day) to a `YYYY-MM-DD` date; negative = already past. */
export function daysUntil(date: string, now: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return Number.NaN;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(now);
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

export function expiryState(expiresAt: string | null | undefined, now: Date = new Date()): ExpiryState {
  if (!expiresAt) return 'none';
  const d = daysUntil(expiresAt, now);
  if (Number.isNaN(d)) return 'none';
  if (d < 0) return 'expired';
  return d <= EXPIRY_WARN_DAYS ? 'soon' : 'ok';
}
