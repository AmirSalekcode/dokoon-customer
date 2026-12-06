import { useId } from 'react';
import { toFaDigits } from '@/lib/format';
import s from './HoursRow.module.css';

export interface HoursRowProps {
  day: string;
  on: boolean;
  from: string;
  to: string;
  /** Choices (value HH:mm + Persian label); the parent decides the range. */
  fromTimes: { value: string; label: string }[];
  toTimes: { value: string; label: string }[];
  error?: string;
  onFlip: () => void;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  /** Ranges after the first one (site panel, KAN-165); omitted in the restaurant app. */
  more?: { from: string; to: string }[];
  onMoreFrom?: (i: number, v: string) => void;
  onMoreTo?: (i: number, v: string) => void;
  onRemove?: (i: number) => void;
  /** Shows «بازه‌ی دیگر» while the day may take one more range. */
  onAdd?: () => void;
}

/** One day of the weekly hours: open switch + from/to (restaurant component library, 358×120). */
export function HoursRow({
  day,
  on,
  from,
  to,
  fromTimes,
  toTimes,
  error,
  onFlip,
  onFrom,
  onTo,
  more = [],
  onMoreFrom,
  onMoreTo,
  onRemove,
  onAdd,
}: HoursRowProps) {
  const errId = useId();
  const select = (
    label: string,
    value: string,
    times: HoursRowProps['fromTimes'],
    on: (v: string) => void,
  ) => (
    <select
      className={s.sl}
      aria-label={label}
      value={value}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errId : undefined}
      onChange={(e) => on(e.target.value)}
    >
      {times.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  );
  return (
    <div className={[s.r, !on && s.off].filter(Boolean).join(' ')}>
      <div className={s.d}>
        {day}
        <small>{on ? 'باز' : 'تعطیل'}</small>
      </div>
      <button
        type="button"
        className={[s.sw, on && s.on].filter(Boolean).join(' ')}
        role="switch"
        aria-checked={on}
        aria-label={`باز بودن در ${day}`}
        onClick={onFlip}
      />
      {on ? (
        <div className={s.t}>
          <span aria-hidden="true">از</span>
          {select(`ساعت شروع ${day}`, from, fromTimes, onFrom)}
          <span aria-hidden="true">تا</span>
          {select(`ساعت پایان ${day}`, to, toTimes, onTo)}
        </div>
      ) : null}
      {on
        ? more.map((r, i) => {
            const n = toFaDigits(i + 2);
            return (
              <div key={i} className={s.t}>
                <span aria-hidden="true">از</span>
                {select(`ساعت شروع بازه‌ی ${n} ${day}`, r.from, fromTimes, (v) => onMoreFrom?.(i, v))}
                <span aria-hidden="true">تا</span>
                {select(`ساعت پایان بازه‌ی ${n} ${day}`, r.to, toTimes, (v) => onMoreTo?.(i, v))}
                <button
                  type="button"
                  className={s.rm}
                  aria-label={`حذف بازه‌ی ${n} ${day}`}
                  onClick={() => onRemove?.(i)}
                >
                  حذف
                </button>
              </div>
            );
          })
        : null}
      {on && onAdd ? (
        <button type="button" className={s.add} aria-label={`افزودن بازه‌ی دیگر به ${day}`} onClick={onAdd}>
          + بازه‌ی دیگر
        </button>
      ) : null}
      {on && error ? (
        <p id={errId} className={s.err} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
