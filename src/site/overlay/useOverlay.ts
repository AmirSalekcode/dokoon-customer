import { useMemo } from 'react';
import { closeOverlay, openOverlay, useRouter } from '../router/router';
import { overlayOf } from '../router/routes';

/**
 * The site's one overlay, kept in the URL query (`?food=12`, `?filter=1`): opening another replaces it,
 * and browser back closes it without leaving the page. Pages render their sheet or dialog from `overlay`.
 */
export function useOverlay() {
  const query = useRouter((s) => s.match?.query);
  const overlay = useMemo(() => overlayOf(query), [query]);
  return { overlay, open: openOverlay, close: closeOverlay };
}
