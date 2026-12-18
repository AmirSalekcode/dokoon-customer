import { useMemo, useState } from 'react';
import { Button } from '@/components/base/Button';
import { JalaliDatePicker } from '@/components/library/JalaliDatePicker';
import { calendarSpan, tehranIsoDay } from '@/lib/jalali';
import s from './pickers.module.css';

/** A Tehran-day range, `YYYY-MM-DD` each; '' = not picked. */
export interface DateRange {
  from: string;
  to: string;
}

const DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const RANGE_ORDER_MSG = 'تاریخ پایان باید همان روز یا بعد از تاریخ شروع باشد.';

/** Error text of a range, or null when it is fine (both empty = no date filter). */
export function checkRange({ from, to }: DateRange): string | null {
  if (!from && !to) return null;
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to)) return 'تاریخ شروع و پایان را انتخاب کنید.';
  return to < from ? RANGE_ORDER_MSG : null;
}

/** Next range after a tap on `day`: a first tap (or one after a full range) starts again; an earlier day moves the start. */
export function pickDay(range: DateRange, day: string): DateRange {
  if (!range.from || range.to) return { from: day, to: '' };
  return day < range.from ? { from: day, to: '' } : { from: range.from, to: day };
}

export interface DateRangePickerProps {
  label: string;
  value: DateRange;
  onChange: (range: DateRange) => void;
  /** How far back the calendar goes (default one year); the last day is today. */
  daysBack?: number;
  /** For tests: «now». */
  now?: number;
}

/**
 * Jalali date range for admin filters (KAN-214), on the shared calendar: tap the first day, then the last.
 * Only past days up to today can be picked; the end is never before the start.
 */
export function DateRangePicker({ label, value, onChange, daysBack = 365, now }: DateRangePickerProps) {
  const [today] = useState(() => now ?? Date.now());
  const months = useMemo(
    () => calendarSpan(tehranIsoDay(today - daysBack * DAY), tehranIsoDay(today)),
    [daysBack, today],
  );
  const spoken = (iso: string) => months.flatMap((m) => m.cells).find((c) => c.iso === iso)?.label ?? '';
  const error = value.from && value.to ? checkRange(value) : null;
  let summary = 'روز شروع را انتخاب کنید.';
  if (value.from && !value.to) summary = `از ${spoken(value.from)} — حالا روز پایان را انتخاب کنید.`;
  if (value.from && value.to) summary = `از ${spoken(value.from)} تا ${spoken(value.to)}`;

  return (
    <div className={s.range}>
      <JalaliDatePicker
        months={months}
        value={value.from}
        rangeEnd={value.to || undefined}
        startAtEnd
        label={label}
        onPick={(day) => onChange(pickDay(value, day))}
      />
      <p className={s.summary} aria-live="polite">
        {summary}
      </p>
      {error ? (
        <p className={s.er} role="alert">
          {error}
        </p>
      ) : null}
      {value.from ? (
        <Button variant="ghost" onClick={() => onChange({ from: '', to: '' })}>
          پاک کردن تاریخ
        </Button>
      ) : null}
    </div>
  );
}
