import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { Order } from '@/api/types';
import { useNav } from '@/nav/nav';
import { isFinal, POLL_MS } from './orderStatus';

export { POLL_MS, isFinal, STEP_LABELS, statusText } from './orderStatus';

interface State {
  order: Order | null;
  error: unknown;
}

/** Live order for the track screen; refreshes on a timer and whenever its screen is on top again. */
export function useOrder(orderId: string, routeKey: string) {
  const [st, setSt] = useState<State>({ order: null, error: null });
  const [tick, setTick] = useState(0);
  const onTop = useNav((n) => n.stack.at(-1)?.key === routeKey);
  const final = isFinal(st.order);
  const hasOrder = useRef(false);
  useEffect(() => {
    hasOrder.current = !!st.order;
  }, [st.order]);

  useEffect(() => {
    let alive = true;
    api
      .GET('/orders/{id}', { params: { path: { id: orderId } } })
      .then(({ data, error }) => {
        if (!alive) return;
        if (data) setSt({ order: data, error: null });
        else setSt((cur) => ({ order: cur.order, error }));
      })
      .catch((error: unknown) => {
        if (!alive) return;
        // Full-page errors (404, 5xx…) only when there is nothing to show yet.
        if (!hasOrder.current && error instanceof ApiError && error.kind)
          useNav.getState().showError(error.kind);
        setSt((cur) => ({ order: cur.order, error }));
      });
    return () => {
      alive = false;
    };
  }, [orderId, tick, onTop]);

  useEffect(() => {
    if (final || !onTop) return;
    const id = setInterval(() => setTick((t) => t + 1), POLL_MS);
    return () => clearInterval(id);
  }, [final, onTop]);

  return { ...st, reload: () => setTick((t) => t + 1) };
}
