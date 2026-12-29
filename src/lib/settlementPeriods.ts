import { jalaliDayOfMonth, tehranIsoDay } from './jalali';

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Days 1, 11, 21 and 31 open a period; day 1 does not when a day 31 before it already did. */
function opensPeriod(t: number): boolean {
  const day = jalaliDayOfMonth(t);
  return day === 1 ? jalaliDayOfMonth(t - DAY) !== 31 : day === 11 || day === 21 || day === 31;
}

/**
 * The last `count` finished settlement periods, newest first (both days included, Gregorian Tehran days).
 * Periods close on days 10, 20 and 30 of the Persian month (D-265); the last day of a 29-day month stands in
 * for day 30 and day 31 belongs to the next period. Same rule as the backend's `SettlementPeriod`.
 */
export function closedPeriods(now: Date, count: number): { from: string; to: string }[] {
  let t = Date.parse(`${tehranIsoDay(now.getTime())}T00:00:00Z`);
  while (!opensPeriod(t)) t -= DAY;
  return Array.from({ length: count }, () => {
    const to = t - DAY;
    do t -= DAY;
    while (!opensPeriod(t));
    return { from: iso(t), to: iso(to) };
  });
}
