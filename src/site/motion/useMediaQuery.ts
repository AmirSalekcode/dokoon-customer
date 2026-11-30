import { useCallback, useSyncExternalStore } from 'react';

const media = (query: string) =>
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null;

/** Live result of a media query (false where matchMedia is missing). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = media(query);
      mql?.addEventListener?.('change', onChange);
      return () => mql?.removeEventListener?.('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => media(query)?.matches === true);
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');
