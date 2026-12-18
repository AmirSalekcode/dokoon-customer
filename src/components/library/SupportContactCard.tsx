import { useEffect, useId, useRef, useState } from 'react';
import { hoursRows, nextOpenText, type PhoneMode, type SupportHoursLike } from '@/lib/support';
import { toFaDigits } from '@/lib/format';
import { Button } from '../base/Button';
import { Icon } from '../primitives/Icon';
import s from './Support.module.css';

export interface PhoneActionProps {
  phone: string;
  /** Name of the call action, e.g. «تماس با پشتیبانی» / «تماس فوری». */
  label: string;
  /** Name of the copy button on desktop. */
  copyLabel: string;
  mode: PhoneMode;
  /** Mobile: also show the number on the call button. */
  showNumber?: boolean;
}

/** One phone: `tel:` button on touch devices; number + copy button on desktop (§3.4). */
export function PhoneAction({ phone, label, copyLabel, mode, showNumber = false }: PhoneActionProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const fa = toFaDigits(phone);

  if (mode === 'tel')
    return (
      <a className={s.call} href={`tel:${phone}`} aria-label={label}>
        <Icon name="phone" size={20} />
        <span>{label}</span>
        {showNumber ? <bdi className={s.num}>{fa}</bdi> : null}
      </a>
    );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the number stays visible to type */
    }
  };
  return (
    <div className={s.copy}>
      <span className={s.copyText}>
        <small>{label}</small>
        <a className={s.num} href={`tel:${phone}`}>
          {fa}
        </a>
      </span>
      <button
        type="button"
        className={s.copyBtn}
        aria-label={copied ? 'کپی شد' : copyLabel}
        onClick={() => void copy()}
      >
        {copied ? 'کپی شد' : 'کپی'}
      </button>
    </div>
  );
}

export interface SupportContactCardProps {
  /** Admin setting; null → no call, a ticket instead (D-220). */
  phone: string | null;
  /** Admin setting; null → no hours row. */
  hours: SupportHoursLike | null;
  /** Server: null when no hours are set. */
  isOpenNow: boolean | null;
  /** Server: next start when closed. */
  nextOpenAt: string | null;
  mode: PhoneMode;
  title?: string;
  /** «ثبت تیکت» when calling is not possible (no phone / outside hours). */
  onTicket?: () => void;
}

/** Support phone + answering hours (§3.2 item 4, §3.4). No number is ever made up in the client. */
export function SupportContactCard({
  phone,
  hours,
  isOpenNow,
  nextOpenAt,
  mode,
  title = 'تماس با پشتیبانی',
  onTicket,
}: SupportContactCardProps) {
  const hid = useId();
  const rows = hoursRows(hours);
  const closed = !!phone && isOpenNow === false;
  const next = closed ? nextOpenText(nextOpenAt, hours?.timezone) : '';
  return (
    <section className={s.card} aria-labelledby={hid}>
      <h2 id={hid} className={s.h}>
        {title}
      </h2>
      {phone && !closed ? (
        <PhoneAction
          phone={phone}
          label="تماس با پشتیبانی"
          copyLabel="کپی شماره‌ی پشتیبانی"
          mode={mode}
          showNumber
        />
      ) : null}
      {closed ? (
        <p className={s.note}>
          {`اکنون خارج از ساعت پاسخ‌گویی هستیم${next ? `؛ شروع دوباره: ${next}` : ''}. پیام خود را با تیکت بفرستید.`}
        </p>
      ) : null}
      {!phone ? <p className={s.note}>تماس تلفنی فعلاً در دسترس نیست؛ پیام خود را با تیکت بفرستید.</p> : null}
      {(!phone || closed) && onTicket ? (
        <Button variant="secondary" block onClick={onTicket}>
          ثبت تیکت
        </Button>
      ) : null}
      {rows.length ? (
        <div>
          <h3 className={s.sub}>ساعت پاسخ‌گویی</h3>
          <dl className={s.hours}>
            {rows.map((r) => (
              <div key={r.days}>
                <dt>{r.days}</dt>
                <dd>{r.time}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
}
