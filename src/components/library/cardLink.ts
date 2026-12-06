import type { MouseEvent } from 'react';

/**
 * Click of a card's title link (KAN-178): a plain click opens in place with `onOpen` (an overlay, the app's
 * own navigation), a click with a modifier key is the browser's (a new tab at the real address).
 */
export function openInPlace(onOpen?: () => void) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onOpen || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen();
  };
}
