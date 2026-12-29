import type { ErrorKind } from '@/api/errors';

/**
 * What a render crash was. A page's code is loaded when it is first opened, so with the network down (or an old
 * tab after a release) the page «crashes» although nothing is wrong with the server.
 */
export const crashKind = (error: unknown): ErrorKind =>
  !navigator.onLine ||
  /dynamically imported module|module script failed|preload CSS/i.test(
    error instanceof Error ? error.message : String(error),
  )
    ? 'offline'
    : 'e500';

const reload = () => window.location.reload();
/** The failed code is not asked for again until a reload: do it by itself when the connection returns. */
export function reloadWhenOnline(kind: ErrorKind | null): () => void {
  window.removeEventListener('online', reload);
  if (kind === 'offline') window.addEventListener('online', reload);
  return () => window.removeEventListener('online', reload);
}
