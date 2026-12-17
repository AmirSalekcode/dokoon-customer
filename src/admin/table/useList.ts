import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { ApiError } from '@/api/errors';
import { goUrl, useAdminRouter } from '../router/router';
import {
  patchListQuery,
  readListQuery,
  writeListQuery,
  type ListQuery,
  type ListQueryConfig,
} from './listQuery';

export type ListStatus = 'loading' | 'ready' | 'error' | 'offline';
export interface ListPage<Row> {
  items: Row[];
  total: number;
}

/**
 * The list state of the current URL and a setter that writes it back. `config` must be a stable (module)
 * constant. A new page or filter is a history step («back» returns to it); typing a search replaces it.
 */
export function useListQuery(config: ListQueryConfig) {
  const params = useAdminRouter((st) => st.query);
  const query = useMemo(() => readListQuery(params, config), [params, config]);
  const setQuery = useCallback(
    (patch: Partial<ListQuery>, mode: 'push' | 'replace' = 'push') => {
      const qs = writeListQuery(patchListQuery(query, patch), config);
      goUrl(location.pathname + (qs ? `?${qs}` : ''), mode);
    },
    [query, config],
  );
  return [query, setQuery] as const;
}

export const isOffline = (err: unknown) =>
  (err instanceof ApiError && err.kind === 'offline') ||
  err instanceof TypeError ||
  (typeof navigator !== 'undefined' && navigator.onLine === false);

/**
 * Loads one page of a server list whenever the list state changes (older answers are dropped). `retry`
 * asks again after an error. The server pages, sorts, filters and scopes by city; the panel never does.
 */
export function useListData<Row>(
  load: (query: ListQuery, signal: AbortSignal) => Promise<ListPage<Row>>,
  query: ListQuery,
) {
  const [attempt, setAttempt] = useState(0);
  const key = `${writeListQuery(query)}#${attempt}`;
  const latest = useRef({ load, query });
  useLayoutEffect(() => {
    latest.current = { load, query };
  });
  const [result, setResult] = useState<{
    key: string;
    page: ListPage<Row>;
    error: 'error' | 'offline' | null;
  } | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    latest.current.load(latest.current.query, ctl.signal).then(
      (page) => {
        if (!ctl.signal.aborted) setResult({ key, page, error: null });
      },
      (err: unknown) => {
        if (ctl.signal.aborted) return;
        setResult({ key, page: { items: [], total: 0 }, error: isOffline(err) ? 'offline' : 'error' });
      },
    );
    return () => ctl.abort();
  }, [key]);

  const current = result?.key === key ? result : null;
  const status: ListStatus = current ? (current.error ?? 'ready') : 'loading';
  return {
    status,
    rows: current?.page.items ?? [],
    total: current?.page.total ?? 0,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}

const PHONE = '(max-width: 767.98px)';

/** True below 768px: lists render as cards (ROADMAP-ADMIN §2 «Layout»). */
export function useCardMode(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = typeof window.matchMedia === 'function' ? window.matchMedia(PHONE) : null;
      mq?.addEventListener('change', onChange);
      return () => mq?.removeEventListener('change', onChange);
    },
    () => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE).matches : false),
    () => false,
  );
}
