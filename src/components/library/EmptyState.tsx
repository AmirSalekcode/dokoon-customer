import type { ReactNode } from 'react';
import { Art } from '../primitives/Art';
import s from './EmptyState.module.css';

export interface EmptyStateProps {
  art?: string;
  title: string;
  text?: string;
  /** Optional action (e.g. «رفتن به رستوران‌ها»). */
  action?: ReactNode;
  /** Heading level of the title (default 4); a page whose only heading above is h1 passes 2 (heading order). */
  level?: 2 | 3 | 4;
}

/** Empty list state with art, title and text. */
export function EmptyState({ art = 'dk-all', title, text, action, level = 4 }: EmptyStateProps) {
  const H = `h${level}` as const;
  return (
    <div className={s.es}>
      <Art src={art} className={s.art} />
      <H className={s.title}>{title}</H>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}
