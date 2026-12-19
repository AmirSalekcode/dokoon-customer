import { createLiveClient, type LiveStatus } from '@/lib/liveClient';
import type { SocketFactory } from '@/lib/socket';
import { apiBaseUrl } from '@/lib/apiBase';
import type { components } from '../api/schema';

type LiveOrder = components['schemas']['LiveOrder'];
type Event = components['schemas']['LiveOrderEvent'];

let socketFactory: SocketFactory = (url) => new WebSocket(url);
/** Tests and mock builds pass a fake socket (D-71: no service worker for sockets). */
export function setLiveSocketFactory(f: SocketFactory) {
  socketFactory = f;
}

export const POLL_MS = 15_000;

export const liveStreamUrl = (cityId: string | null, base = apiBaseUrl()) =>
  `${base.replace(/^http/, 'ws')}/admin/orders/live/stream${cityId ? `?cityId=${encodeURIComponent(cityId)}` : ''}`;

const isOrder = (o: unknown): o is LiveOrder =>
  !!o &&
  typeof o === 'object' &&
  typeof (o as LiveOrder).id === 'string' &&
  typeof (o as LiveOrder).status === 'string';

/** One frame → an event, or null (anything unknown or malformed is ignored). */
export function parseLiveEvent(raw: unknown): Event | null {
  if (typeof raw !== 'string' || raw.length > 20_000) return null;
  try {
    const e = JSON.parse(raw) as Event;
    if (e.type === 'order' && isOrder(e.order)) return e;
    if (e.type === 'removed' && typeof e.id === 'string') return e;
  } catch {
    /* not JSON */
  }
  return null;
}

/** Applies one event to the list (replace by id, add, or remove). */
export function applyLiveEvent(items: readonly LiveOrder[], e: Event): LiveOrder[] {
  if (e.type === 'removed') return items.filter((o) => o.id !== e.id);
  const order = e.order!;
  return items.some((o) => o.id === order.id)
    ? items.map((o) => (o.id === order.id ? order : o))
    : [order, ...items];
}

export interface LiveFeedHandlers {
  onEvent: (e: Event) => void;
  onStatus: (s: LiveStatus) => void;
}

/** Starts the socket of one city. Returns the cleanup; a new city = stop + start with the new URL. */
export function startLiveFeed(cityId: string | null, h: LiveFeedHandlers): () => void {
  const client = createLiveClient<Event>({
    getTicket: async () => '', // the session cookie authenticates the socket
    socket: (url) => socketFactory(url),
    url: liveStreamUrl(cityId),
    parse: parseLiveEvent,
    onMessage: h.onEvent,
    onStatus: h.onStatus,
  });
  client.start();
  return () => client.stop();
}
