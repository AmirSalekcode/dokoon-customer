import { useState, type ReactNode } from 'react';
import { WEEKDAY_HEADERS, type CalendarMonth } from '@/lib/jalali';
import s from './JalaliDatePicker.module.css';

export interface JalaliDatePickerProps {
  /** Month grids from `calendarMonths()`; disabled cells cannot be picked. */
  months: CalendarMonth[];
  /** Picked Tehran day `YYYY-MM-DD` ('' = none). */
  value: string;
  onPick: (iso: string) => void;
  /** Accessible name of the calendar, e.g. «روز پایان تخفیف». */
  label: string;
  /** Range mode: the last picked day; days between `value` and `rangeEnd` are marked. */
  rangeEnd?: string;
  /** Open on the last month (past ranges, e.g. report filters) instead of the first. */
  startAtEnd?: boolean;
  /** Line under the grid for the picked day, given its spoken label. */
  note?: (label: string) => ReactNode;
}

/** RTL: «ماه قبل» sits on the right and points right; «ماه بعد» on the left. */
const Chevron = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Jalali month calendar (Saturday first) with previous/next month; one month at a time. Shared by the
 * restaurant panel (discount end day) and the admin panel (date ranges, KAN-214).
 */
export function JalaliDatePicker({
  months,
  value,
  onPick,
  label,
  rangeEnd,
  startAtEnd,
  note,
}: JalaliDatePickerProps) {
  const picked = months.findIndex((m) => m.cells.some((c) => c.iso === value));
  const [index, setIndex] = useState(picked >= 0 ? picked : startAtEnd ? months.length - 1 : 0);
  const month = months[Math.min(index, months.length - 1)];
  if (!month) return null;
  const chosen = month.cells.find((c) => c.iso === value);
  return (
    <div className={s.cal} role="group" aria-label={label}>
      <div className={s.head}>
        <button
          type="button"
          className={s.nav}
          aria-label="ماه قبل"
          disabled={index <= 0}
          onClick={() => setIndex(index - 1)}
        >
          <Chevron d="M9 6l6 6-6 6" />
        </button>
        <span className={s.title} aria-live="polite">
          {month.title}
        </span>
        <button
          type="button"
          className={s.nav}
          aria-label="ماه بعد"
          disabled={index >= months.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          <Chevron d="M15 6l-6 6 6 6" />
        </button>
      </div>
      <div className={s.grid}>
        {WEEKDAY_HEADERS.map((w) => (
          <span key={w} className={s.wd} aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: month.lead }, (_, i) => (
          <span key={`b${i}`} aria-hidden="true" />
        ))}
        {month.cells.map((c) => (
          <button
            key={c.iso}
            type="button"
            className={[
              s.day,
              (c.iso === value || c.iso === rangeEnd) && s.on,
              rangeEnd && value && c.iso > value && c.iso < rangeEnd && s.mid,
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label={c.label}
            aria-pressed={c.iso === value || c.iso === rangeEnd}
            disabled={!c.enabled}
            onClick={() => onPick(c.iso)}
          >
            {c.day}
          </button>
        ))}
      </div>
      {chosen && note ? <p className={s.sel}>{note(chosen.label)}</p> : null}
    </div>
  );
}
