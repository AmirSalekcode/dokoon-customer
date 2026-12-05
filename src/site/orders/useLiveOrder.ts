import { useCallback, useEffect, useState } from 'react';
import type { Order } from '@/api/types';
import type { ApiState } from '@/api/useApi';
import { isFinal, POLL_MS } from '@/features/orderStatus';
import { fetchSiteOrder } from '../payment/useOrder';

/**
 * The live order of the track page (KAN-155), the same way the customer app follows it: GET /orders/{id}
 * every 15 s and when the tab is shown again, until the order is final. A failed refresh keeps the last
 * order on screen. No courier map (out of scope).
 */
export function useLiveOrder(id: string) {
  const [st, setSt] = useState<ApiState<Order>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const final = st.status === 'success' && isFinal(st.data);

  useEffect(() => {
    let alive = true;
    fetchSiteOrder(id)
      .then((data) => alive && setSt({ status: 'success', data }))
      .catch((error: unknown) => {
        if (alive) setSt((cur) => (cur.status === 'success' ? cur : { status: 'error', error }));
      });
    return () => {
      alive = false;
    };
  }, [id, tick]);

  useEffect(() => {
    if (final) return;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') setTick((t) => t + 1);
    };
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [final, id]);

  const reload = useCallback(() => {
    setSt((cur) => (cur.status === 'error' ? { status: 'loading' } : cur));
    setTick((t) => t + 1);
  }, []);
  return { ...st, reload };
}
