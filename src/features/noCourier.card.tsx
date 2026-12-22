import { useState } from 'react';
import type { NoCourierOption, Order } from '@/api/types';
import {
  COURIER_FOUND_TEXT,
  NO_COURIER_SUB,
  NO_COURIER_SUB_FAULT,
  NO_COURIER_TITLE,
  noCourierOptions,
  optionCopy,
  useNoCourierChoice,
  type SubmitChoice,
} from './noCourier';
import { Button } from '@/components/base/Button';
import s from './noCourier.card.module.css';

export interface NoCourierCardProps {
  order: Pick<Order, 'dispatch' | 'payMethod'>;
  submit: SubmitChoice;
  /** The order changed on the server (PICKUP, CANCEL, WAIT or a courier was found): reload it. */
  onChanged: () => void;
}

/**
 * «پیکی پیدا نشد» card with the options the server sends (D-246). WAIT goes through at once; PICKUP and CANCEL ask
 * once more. 409 COURIER_FOUND replaces the card with a short note while the order reloads.
 */
export function NoCourierCard({ order, submit, onChanged }: NoCourierCardProps) {
  const options = noCourierOptions(order);
  const { choose, busy, error, found } = useNoCourierChoice(submit, onChanged);
  const [asking, setAsking] = useState<NoCourierOption | null>(null);
  if (found)
    return (
      <p className={s.found} role="status">
        {COURIER_FOUND_TEXT}
      </p>
    );
  if (!options.length || !order.dispatch) return null;
  const d = order.dispatch;
  const pick = (o: NoCourierOption) => {
    if (optionCopy(o, d, order.payMethod).confirm) setAsking(o);
    else void choose(o);
  };
  const ask = asking && options.includes(asking) ? optionCopy(asking, d, order.payMethod) : null;
  return (
    <section className={s.card} aria-labelledby="no-courier-h">
      <h2 id="no-courier-h">{NO_COURIER_TITLE}</h2>
      <p className={s.sub}>{d.restaurantFault ? NO_COURIER_SUB_FAULT : NO_COURIER_SUB}</p>
      {options.map((o) => {
        const c = optionCopy(o, d, order.payMethod);
        return (
          <div key={o} className={s.opt}>
            <Button
              size="lg"
              block
              variant={o === 'CANCEL' ? 'danger' : o === 'WAIT' ? 'primary' : 'secondary'}
              loading={busy === o}
              disabled={busy !== null || asking !== null}
              onClick={() => pick(o)}
            >
              {c.title}
            </Button>
            <p className={s.hint}>{c.sub}</p>
          </div>
        );
      })}
      {ask && asking ? (
        <div className={s.ask} role="group" aria-label="تأیید انتخاب">
          <p>{ask.confirm}</p>
          <p className={s.hint}>{ask.detail}</p>
          <div className={s.row}>
            <Button
              size="lg"
              variant={asking === 'CANCEL' ? 'danger' : 'primary'}
              loading={busy === asking}
              onClick={() => void choose(asking).then(() => setAsking(null))}
            >
              تأیید
            </Button>
            <Button size="lg" variant="ghost" disabled={busy !== null} onClick={() => setAsking(null)}>
              انصراف
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
