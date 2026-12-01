/**
 * Tells the other tabs of this browser that the user signed out (D-150: no token or flag is kept in web
 * storage, so the usual `storage` event has nothing to carry). Nothing is sent where the browser has no
 * BroadcastChannel; the other tabs then find out when their next request is refused.
 */
const NAME = 'dk-site-session';

export function announceSignedOut(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(NAME);
  channel.postMessage('signed-out');
  channel.close();
}

/** Calls `onSignedOut` when another tab signs out; returns the cleanup. */
export function listenSignedOut(onSignedOut: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(NAME);
  channel.onmessage = (e: MessageEvent) => {
    if (e.data === 'signed-out') onSignedOut();
  };
  return () => channel.close();
}
