import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { go } from './router';
import { buildPath, type Params, type Query, type RouteName } from './routes';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: RouteName;
  params?: Params;
  query?: Query;
};

/** A real anchor (shareable, new tab) that navigates in-app on a plain left click. */
export function SiteLink({ to, params, query, onClick, ...rest }: Props) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to, params, query);
  };
  return <a {...rest} href={buildPath(to, params, query)} onClick={handle} />;
}
