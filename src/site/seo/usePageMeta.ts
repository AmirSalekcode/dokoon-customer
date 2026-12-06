import { useEffect, useLayoutEffect } from 'react';
import { useRouter } from '../router/router';
import { applyPageMeta } from './pageMeta';

/**
 * The shell's half (KAN-179): writes the route's title, description and robots rule on every route change.
 * A layout effect, so a page's own `usePageTitle` (a passive effect) runs after it and wins.
 */
export function usePageMeta(): void {
  const name = useRouter((st) => st.match?.name ?? null);
  useLayoutEffect(() => applyPageMeta(document, name), [name]);
}

/** A page names itself once its data is in (a restaurant, a campaign); the route title until then. */
export function usePageTitle(title: string | undefined): void {
  const name = useRouter((st) => st.match?.name ?? null);
  useEffect(() => {
    if (title) applyPageMeta(document, name, title);
  }, [name, title]);
}
