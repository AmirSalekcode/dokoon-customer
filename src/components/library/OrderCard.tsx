import type { KeyboardEvent } from 'react';
import { Art } from '../primitives/Art';
import { Badge, type BadgeTone } from './Badge';
import { openInPlace } from './cardLink';
import cl from './cardLink.module.css';
import s from './OrderCard.module.css';

export interface OrderCardData {
  art?: string;
  name: string;
  /** Order number and date, pre-formatted. */
  no: string;
  date: string;
  statusLabel: string;
  statusTone?: BadgeTone;
  /** e.g. «۲× چلو کباب کوبیده، ۱× دوغ» */
  items: string;
  footNote?: string;
  /** Total, Persian digits (no unit). */
  total: string;
  actionLabel?: string;
  /** Primary (filled) vs secondary (outlined) action. */
  primary?: boolean;
}

export interface OrderCardProps {
  order: OrderCardData;
  onOpen?: () => void;
  onAction?: () => void;
  /**
   * The card's address (KAN-178). With it the title is a real link stretched over the card (no role=button
   * around the inner buttons); a plain click still calls `onOpen`. Without it the card is unchanged.
   */
  href?: string;
}

/** Order card with status, items, total and an action (track / reorder). */
export function OrderCard({ order: o, onOpen, onAction, href }: OrderCardProps) {
  const onKey = (e: KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onOpen?.();
    }
  };
  return (
    <div
      className={href ? `${s.oc} ${cl.card}` : s.oc}
      {...(href
        ? {}
        : {
            role: 'button',
            tabIndex: 0,
            onClick: onOpen,
            onKeyDown: onKey,
            'aria-label': `سفارش ${o.no} از ${o.name}`,
          })}
    >
      <div className={s.hd}>
        <span className={s.lg}>
          <Art src={o.art} className={s.art} />
        </span>
        {href ? (
          <a className={`${s.nm} ${cl.link}`} href={href} onClick={openInPlace(onOpen)}>
            <b>{o.name}</b> <small>کد سفارش {`${o.no} · ${o.date}`}</small>
          </a>
        ) : (
          <div className={s.nm}>
            <b>{o.name}</b>
            <small>
              کد سفارش {o.no} · {o.date}
            </small>
          </div>
        )}
        <Badge text={o.statusLabel} tone={o.statusTone ?? 'ink'} />
      </div>
      <p className={s.it}>{o.items}</p>
      <div className={s.ft}>
        <span>{o.footNote}</span>
        <b>{o.total} تومان</b>
      </div>
      {o.actionLabel ? (
        <button
          type="button"
          className={[s.ac, o.primary ? s.pri : s.sec].join(' ')}
          onClick={(e) => {
            e.stopPropagation();
            onAction?.();
          }}
        >
          {o.actionLabel}
        </button>
      ) : null}
    </div>
  );
}
