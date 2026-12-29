import type { KeyboardEvent } from 'react';
import { Art } from '../primitives/Art';
import { Icon } from '../primitives/Icon';
import { Badge } from './Badge';
import { Price } from './Price';
import { QuantityStepper } from './QuantityStepper';
import { openInPlace } from './cardLink';
import cl from './cardLink.module.css';
import s from './FoodCard.module.css';

export interface FoodCardData {
  name: string;
  desc?: string;
  art?: string;
  price: number;
  oldPrice?: number | null;
  badge?: string;
  /** Running food discount (D-131): red «۱۰٪ تخفیف» / «جشنواره ۱۰٪», from the view model. */
  discount?: { percent: number; badge: string };
  available?: boolean;
  /** false when the restaurant is closed — adding is not allowed. */
  orderable?: boolean;
  /** Has option groups → "+" opens the sheet instead of adding directly. */
  hasGroups?: boolean;
}

export interface FoodCardProps {
  f: FoodCardData;
  /** Quantity already in cart (Persian digits); empty when none. */
  qtyText?: string;
  onOpen?: () => void;
  onAdd?: () => void;
  onInc?: () => void;
  onDec?: () => void;
  /**
   * The card's address (KAN-178). With it the title is a real link stretched over the card (no role=button
   * around the inner buttons); a plain click still calls `onOpen`. Without it the card is unchanged.
   */
  href?: string;
}

/** Menu item card: art, price/discount, add button or stepper. */
export function FoodCard({ f, qtyText = '', onOpen, onAdd, onInc, onDec, href }: FoodCardProps) {
  const unavailable = f.available === false;
  const orderable = f.orderable !== false;
  const hasQ = !!qtyText;
  const showAdd = !unavailable && orderable && (f.hasGroups || !hasQ);
  const onKey = (e: KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onOpen?.();
    }
  };
  return (
    <div
      className={[s.fd, unavailable && s.off, href && cl.card].filter(Boolean).join(' ')}
      {...(href
        ? {}
        : { role: 'button', tabIndex: 0, 'aria-label': f.name, onClick: onOpen, onKeyDown: onKey })}
    >
      <div className={s.fm}>
        <div className={s.ft}>
          {f.badge || f.discount ? (
            <span className={s.bgs}>
              {f.discount ? <Badge text={f.discount.badge} /> : null}
              {f.badge ? <Badge text={f.badge} /> : null}
            </span>
          ) : null}
          <h3 className={s.fn}>
            {href ? (
              <a className={cl.link} href={href} onClick={openInPlace(onOpen)}>
                {f.name}
              </a>
            ) : (
              f.name
            )}
          </h3>
          {f.desc ? <p className={s.fx}>{f.desc}</p> : null}
          <Price price={f.price} old={f.oldPrice} percent={f.discount?.percent} />
          {hasQ && f.hasGroups ? (
            <div className={s.fc2}>
              <Badge text={`${qtyText} عدد در سبد`} tone="amber" />
            </div>
          ) : null}
        </div>
        <div className={s.fi}>
          <Art src={f.art} name={f.name} className={s.fa} />
          {showAdd ? (
            <button
              type="button"
              className={s.fb}
              aria-label={`افزودن ${f.name} به سبد`}
              onClick={(e) => {
                e.stopPropagation();
                onAdd?.();
              }}
            >
              <i>
                <Icon name="plus" />
              </i>
            </button>
          ) : null}
          {unavailable ? <span className={s.fu}>ناموجود</span> : null}
        </div>
      </div>
      {hasQ && !f.hasGroups ? (
        <div className={s.fq} onClick={(e) => e.stopPropagation()}>
          <span>در سبد شما</span>
          <QuantityStepper value={qtyText} onInc={onInc} onDec={onDec} itemName={f.name} />
        </div>
      ) : null}
    </div>
  );
}
