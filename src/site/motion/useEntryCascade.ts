import { useLayoutEffect, useRef } from 'react';
import { runCascade, whenSettled } from './entryCascade';
import { useReducedMotion } from './useMediaQuery';

/** The shared entry splash (D-148); the entrance waits until it has gone so it is not played underneath. */
const SPLASH = '[data-testid="entry-splash"]';

/**
 * Plays the top-down entrance (KAN-239) on the page in `#site-main` each time `pageKey` changes: the site
 * header joins in on the first visit only. It waits for the intro splash and for the page's skeleton.
 */
export function useEntryCascade(pageKey: string | undefined) {
  const reduced = useReducedMotion();
  const first = useRef(true);
  useLayoutEffect(() => {
    if (reduced || !pageKey) return;
    const main = document.getElementById('site-main');
    if (!main) return;
    const withHeader = first.current;
    first.current = false;
    let cancel = () => {};
    const start = () => {
      cancel = whenSettled(main, () =>
        runCascade(main, withHeader ? document.querySelector('[data-site-header]') : null),
      );
    };
    if (document.querySelector(SPLASH)) {
      const gone = new MutationObserver(() => {
        if (document.querySelector(SPLASH)) return;
        gone.disconnect();
        start();
      });
      gone.observe(document.body, { childList: true, subtree: true });
      return () => {
        gone.disconnect();
        cancel();
      };
    }
    start();
    return () => cancel();
  }, [pageKey, reduced]);
}
