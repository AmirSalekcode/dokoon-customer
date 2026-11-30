import type { MouseEvent } from 'react';
import { goUrl } from './router';
import { matchUrl } from './routes';

/**
 * Plain anchors inside the site (shared cards, `CtaButton`, contact rows) navigate through the router
 * instead of reloading. Bound once on the app root; anything the browser should handle is left alone.
 */
export function followInternalLink(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const anchor = (e.target as Element).closest?.('a[href]');
  if (!anchor || anchor.hasAttribute('target') || anchor.hasAttribute('download')) return;
  const href = anchor.getAttribute('href')!;
  // In-site paths only: `//host` is another origin, and unknown paths may be real files.
  if (!href.startsWith('/') || href.startsWith('//') || !matchUrl(href)) return;
  e.preventDefault();
  goUrl(href);
}
