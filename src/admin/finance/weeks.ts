import { tehranIsoDay } from '@/lib/jalali';

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The last `count` finished settlement weeks (Saturday to Friday, Tehran days), newest first. */
export function closedWeeks(now: Date, count: number): { from: string; to: string }[] {
  const today = Date.parse(`${tehranIsoDay(now.getTime())}T00:00:00Z`);
  // getUTCDay: Saturday = 6 → 0 days since the week began.
  const thisWeek = today - ((new Date(today).getUTCDay() + 1) % 7) * DAY;
  return Array.from({ length: count }, (_, i) => {
    const from = thisWeek - (i + 1) * 7 * DAY;
    return { from: iso(from), to: iso(from + 6 * DAY) };
  });
}
