import { Icon } from '../primitives/Icon';
import s from './SocialCard.module.css';

export interface SocialCardProps {
  title: string;
  sub?: string;
  handle: string;
  /** Brand icon path data. */
  d: string;
  cta?: string;
  onOpen?: () => void;
  /** Renders the action as an outgoing link instead of a button (public site). */
  href?: string;
}

/** Social network card with handle and follow button. */
export function SocialCard({ title, sub, handle, d, cta = 'دنبال کردن', onOpen, href }: SocialCardProps) {
  return (
    <div className={s.c}>
      <span className={s.ib}>
        <Icon d={d} size={26} />
      </span>
      <div className={s.tx}>
        <div className={s.n}>{title}</div>
        {sub ? <div className={s.s}>{sub}</div> : null}
        <div className={s.h} dir="ltr">
          {handle}
        </div>
      </div>
      {href ? (
        <a
          className={`${s.b} ${s.link}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${cta} ${title}`}
        >
          {cta}
        </a>
      ) : (
        <button type="button" className={s.b} onClick={onOpen} aria-label={`${cta} ${title}`}>
          {cta}
        </button>
      )}
    </div>
  );
}
