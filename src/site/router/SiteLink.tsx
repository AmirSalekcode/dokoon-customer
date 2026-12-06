import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { go } from './router';
import { goSection } from './section';
import { buildPath, type Params, type Query, type RouteName } from './routes';

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: RouteName;
  params?: Params;
  query?: Query;
  /** A section of the page (`/#install`); only used with `to="home"`. */
  section?: string;
};

/** A real anchor (shareable, new tab) that navigates in-app on a plain left click. */
export function SiteLink({ to, params, query, section, onClick, ...rest }: Props) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (section) goSection(section);
    else go(to, params, query);
  };
  const href = buildPath(to, params, query) + (section ? `#${section}` : '');
  return <a {...rest} href={href} onClick={handle} />;
}
