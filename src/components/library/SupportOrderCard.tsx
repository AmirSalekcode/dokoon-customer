import { useEffect, useReducer } from 'react';
import { urgentCallOpen, type PhoneMode } from '@/lib/support';
import { toFaDigits } from '@/lib/format';
import { Button } from '../base/Button';
import { PhoneAction } from './SupportContactCard';
import s from './Support.module.css';

export interface SupportOrderCardProps {
  orderNumber: string;
  statusText?: string;
  /** Support phone (customer: `phone`; restaurant: priority line). null → no urgent call. */
  phone: string | null;
  /** Server time until which the urgent call is offered (active order + grace, D-222). */
  urgentCallUntil: string | null;
  /** Outside answering hours (false) there is no call; the ticket stays. */
  isOpenNow: boolean | null;
  mode: PhoneMode;
  onProblem: () => void;
}

const MAX_DELAY = 2 ** 31 - 1;

/** The order card on top of the support page (§3.1, §3.2 item 1): «تماس فوری» + «مشکل این سفارش». */
export function SupportOrderCard({
  orderNumber,
  statusText,
  phone,
  urgentCallUntil,
  isOpenNow,
  mode,
  onProblem,
}: SupportOrderCardProps) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const open = urgentCallOpen(urgentCallUntil);
  // Hide the call the moment the server time passes.
  useEffect(() => {
    if (!open || !urgentCallUntil) return;
    const delay = Date.parse(urgentCallUntil) - Date.now() + 50;
    if (delay > MAX_DELAY) return;
    const t = setTimeout(rerender, Math.max(0, delay));
    return () => clearTimeout(t);
  }, [open, urgentCallUntil]);

  return (
    <section className={s.card} aria-label="سفارش جاری">
      <div className={s.order}>
        <b>{`سفارش ${toFaDigits(orderNumber)}`}</b>
        {statusText ? <span className={s.sub}>{statusText}</span> : null}
      </div>
      <div className={s.acts}>
        {phone && open && isOpenNow !== false ? (
          <PhoneAction phone={phone} label="تماس فوری" copyLabel="کپی شماره‌ی تماس فوری" mode={mode} />
        ) : null}
        <Button variant="secondary" block onClick={onProblem}>
          مشکل این سفارش
        </Button>
      </div>
    </section>
  );
}
