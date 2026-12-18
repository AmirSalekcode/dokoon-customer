import { useCallback, useEffect, useRef, useState } from 'react';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { isOffline } from '../table/useList';

export type Dashboard = components['schemas']['Dashboard'];
export const DASHBOARD_REFRESH_MS = 60_000;

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: Dashboard; stale: boolean }
  | { status: 'error' | 'offline' };

/**
 * The home screen's numbers (KAN-216): one city-scoped call, refreshed every 60 s while the page is visible,
 * once when it becomes visible again, and straight away when the super admin changes the city. A failed
 * refresh keeps the last numbers and marks them stale; only a first failure shows an error.
 */
export function useDashboard() {
  const cityId = useAdminCity((st) => st.cityId);
  const me = useAdminSession((st) => st.me);
  const signedIn = useAdminSession((st) => st.status === 'signedIn');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const lastCity = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!signedIn) return; // expired or signed out: no more calls
    if (lastCity.current !== undefined && lastCity.current !== cityId) setState({ status: 'loading' });
    lastCity.current = cityId;
    let live = true;
    let ctl: AbortController | null = null;
    const load = async () => {
      ctl?.abort();
      const mine = (ctl = new AbortController());
      try {
        const { data } = await adminApi().GET('/admin/dashboard', {
          params: { query: cityQuery(me, cityId) },
          signal: mine.signal,
        });
        if (!live || mine.signal.aborted) return;
        if (!data) throw new Error('dashboard');
        setState({ status: 'ready', data, stale: false });
      } catch (err) {
        if (!live || mine.signal.aborted) return;
        setState((prev) =>
          prev.status === 'ready'
            ? { ...prev, stale: true }
            : { status: isOffline(err) ? 'offline' : 'error' },
        );
      }
    };
    const visible = () => document.visibilityState !== 'hidden';
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null) timer = setInterval(() => void load(), DASHBOARD_REFRESH_MS);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (visible()) {
        void load();
        start();
      } else stop();
    };
    void load();
    if (visible()) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      live = false;
      ctl?.abort();
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cityId, me, signedIn, attempt]);

  return { state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}
