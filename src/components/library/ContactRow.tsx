import { Art } from '../primitives/Art';
import { Icon } from '../primitives/Icon';
import s from './ContactRow.module.css';

export interface ContactRowProps {
  title: string;
  sub?: string;
  art?: string;
  href: string;
  /**
   * Name the link by its visible text (with a hidden «تماس با» before it) instead of an aria-label, so the
   * name contains what is on screen (axe label-content-name-mismatch). Off by default: the app keeps its label.
   */
  nameFromContent?: boolean;
}

/** Contact link row (phone / messenger). */
export function ContactRow({ title, sub, art = 'dk-all', href, nameFromContent = false }: ContactRowProps) {
  return (
    <a className={s.cr} href={href} aria-label={nameFromContent ? undefined : `تماس با ${title}`}>
      <span className={s.ib}>
        <Art src={art} className={s.art} />
      </span>
      <span className={s.tx}>
        {nameFromContent ? <span className="visually-hidden">تماس با</span> : null}
        {nameFromContent ? ' ' : null}
        <b>{title}</b>
        {sub && nameFromContent ? ' ' : null}
        {sub ? <small>{sub}</small> : null}
      </span>
      <span className={s.call}>
        <Icon name="phone" />
      </span>
    </a>
  );
}
