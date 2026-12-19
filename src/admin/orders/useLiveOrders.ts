import { useCallback, useEffect, useRef, useState } from 'react';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { isOffline } from '../table/useList';
import { applyLiveEvent, POLL_MS, startLiveFeed } from './liveFeed';

type LiveOrder = components['schemas']['LiveOrder'];
type Limits = components['schemas']['OrderLimits'];

export type LiveState =
  | { status: 'loading' | 'error' | 'offline' }
  | { status: 'ready'; items: LiveOrder[]; limits: Limits; serverMs: number; receivedAt: number };

/**
 * The live orders list (KAN-217): first load over HTTP, then WebSocket events; while the socket is down it
 * polls every 15 s and shows that. The city (super admin) restarts everything. The limits come from the server.
 */
export function useLiveOrders() {
  const cityId = useAdminCity((st) => st.cityId);
  const me = useAdminSession((st) => st.me);
  const signedIn = useAdminSession((st) => st.status === 'signedIn');
  const [state, setState] = useState<LiveState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [connected, setConnected] = useState(false);
  const limitsRef = useRef<Limits | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    let ctl: AbortController | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    setState({ status: 'loading' });
    setConnected(false);

    const load = async () => {
      ctl?.abort();
      const mine = (ctl = new AbortController());
      try {
        const api = adminApi();
        const [list, lim] = await Promise.all([
          api.GET('/admin/orders/live', { params: { query: cityQuery(me, cityId) }, signal: mine.signal }),
          limitsRef.current
            ? Promise.resolve({ data: limitsRef.current })
            : api.GET('/admin/settings/order-limits', { signal: mine.signal }),
        ]);
        if (!live || mine.signal.aborted) return;
        if (!list.data || !lim.data) throw new Error('live');
        limitsRef.current = lim.data;
        setState({
          status: 'ready',
          items: list.data.items,
          limits: lim.data,
          serverMs: Date.parse(list.data.serverTime),
          receivedAt: Date.now(),
        });
      } catch (err) {
        if (!live || mine.signal.aborted) return;
        setState((prev) =>
          prev.status === 'ready' ? prev : { status: isOffline(err) ? 'offline' : 'error' },
        );
      }
    };
    const stopPoll = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };

    void load();
    const stopFeed = startLiveFeed(cityId, {
      onEvent: (e) =>
        setState((prev) =>
          prev.status === 'ready' ? { ...prev, items: applyLiveEvent(prev.items, e) } : prev,
        ),
      onStatus: (s) => {
        if (!live) return;
        setConnected(s === 'open');
        if (s === 'open') {
          stopPoll();
          void load(); // catch up on what happened while it was down
        } else if (s === 'down' && timer === null) timer = setInterval(() => void load(), POLL_MS);
      },
    });
    return () => {
      live = false;
      ctl?.abort();
      stopPoll();
      stopFeed();
    };
  }, [cityId, me, signedIn, attempt]);

  return { state, connected, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}
