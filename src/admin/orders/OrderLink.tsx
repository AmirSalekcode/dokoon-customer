import type { ReactNode } from 'react';
import { goUrl } from '../router/router';
import { orderHref } from './method';

/** A link to one order's detail that stays inside the app (a plain click is a route change, not a reload). */
export function OrderLink(props: { id: string; className?: string; label: string; children: ReactNode }) {
  const href = orderHref(props.id);
  return (
    <a
      className={props.className}
      href={href}
      aria-label={props.label}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        goUrl(href);
      }}
    >
      {props.children}
    </a>
  );
}
