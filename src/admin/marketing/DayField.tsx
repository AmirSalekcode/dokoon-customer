import { useMemo } from 'react';
import { JalaliDatePicker } from '@/components/library/JalaliDatePicker';
import { calendarSpan } from '@/lib/jalali';
import pk from '../pickers/pickers.module.css';
import s from './marketing.module.css';
import { jalaliDayText } from './dayText';

const DAY = 86_400_000;
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/**
 * One Jalali day of a form (banner start/end, code expiry): the shared calendar over `min` … `min + span`
 * days. An old value that is already before `min` (an edit) stays selectable by widening the span down to it.
 */
export function DayField({
  label,
  value,
  onChange,
  min,
  error,
  spanDays = 365,
}: {
  label: string;
  value: string;
  onChange: (day: string) => void;
  /** First selectable day (today). */
  min: string;
  error?: string;
  spanDays?: number;
}) {
  const first = value && value < min ? value : min;
  const months = useMemo(() => calendarSpan(first, addDays(min, spanDays)), [first, min, spanDays]);
  return (
    <div className={pk.field}>
      <span className={pk.label}>{label}</span>
      <JalaliDatePicker months={months} value={value} label={label} onPick={onChange} />
      {error ? null : (
        <p className={s.sum} aria-live="polite">
          {value ? `${label}: ${jalaliDayText(value)}` : `${label} را انتخاب کنید.`}
        </p>
      )}
      {error ? (
        <p className={s.err} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
