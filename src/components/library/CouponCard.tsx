import s from './CouponCard.module.css';

export interface CouponCardProps {
  badge: string;
  title: string;
  sub?: string;
  code: string;
  cta?: string;
  onUse?: () => void;
  /** Expired or unusable: the button is disabled (pass a matching `cta`, e.g. «منقضی شده»). Default false. */
  disabled?: boolean;
}

/** Promo code card: badge, title, code, use/copy button. */
export function CouponCard({
  badge,
  title,
  sub,
  code,
  cta = 'استفاده',
  onUse,
  disabled = false,
}: CouponCardProps) {
  return (
    <div className={s.c}>
      <span className={s.pc}>{badge}</span>
      <span className={s.tx}>
        <span className={s.t}>{title}</span>
        {sub ? <span className={s.s}>{sub}</span> : null}
        {/* Codes are typed in Latin, so they are shown as-is (data-latin: excluded from the digit audit). */}
        <span className={s.cd} dir="ltr" translate="no" data-latin>
          {code}
        </span>
      </span>
      <button
        type="button"
        className={s.b}
        onClick={onUse}
        disabled={disabled}
        aria-label={`${cta} کد ${code}`}
      >
        {cta}
      </button>
    </div>
  );
}
