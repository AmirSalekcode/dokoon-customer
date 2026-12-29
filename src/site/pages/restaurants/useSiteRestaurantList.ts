import { useCallback, useState } from 'react';
import type { RestaurantCard } from '@/api/types';
import { unwrap } from '@/api/useApi';
import { toQuery, type Filters } from '@/features/discovery/filters';
import { usePlaceQuery } from '@/lib/place';
import { siteApi } from '../../auth/session';
import { useSiteQuery } from '../../lib/useSiteQuery';

interface More {
  base: unknown;
  items: RestaurantCard[];
  cursor: string | null;
  loading: boolean;
  failed: boolean;
}

/**
 * GET /restaurants with cursor paging, built on the same `toQuery` as the customer app (KAN-146), plus the
 * site's text search `q` (D-191, contract note 55).
 */
export function useSiteRestaurantList(category: string, filters: Filters, q?: string) {
  const query = { ...toQuery(category, filters), ...(q ? { q } : {}), ...usePlaceQuery().query };
  const key = JSON.stringify(query);
  const first = useSiteQuery(() => unwrap(siteApi().GET('/restaurants', { params: { query } })), [key]);
  const [more, setMore] = useState<More | null>(null);

  const base = first.status === 'success' ? first.data : null;
  const extra = more && base && more.base === base ? more : null;
  const items = base ? [...(base.items ?? []), ...(extra?.items ?? [])] : [];
  const cursor = extra ? extra.cursor : (base?.nextCursor ?? null);

  const loadMore = useCallback(async () => {
    if (!base || !cursor || extra?.loading) return;
    const prev = extra ?? { base, items: [], cursor, loading: false, failed: false };
    setMore({ ...prev, loading: true, failed: false });
    try {
      const page = await unwrap(siteApi().GET('/restaurants', { params: { query: { ...query, cursor } } }));
      setMore({
        base,
        items: [...prev.items, ...(page.items ?? [])],
        cursor: page.nextCursor ?? null,
        loading: false,
        failed: false,
      });
    } catch {
      setMore({ ...prev, loading: false, failed: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` is captured through `key`
  }, [base, cursor, extra, key]);

  return {
    first,
    items,
    hasMore: cursor != null,
    loadingMore: !!extra?.loading,
    moreFailed: !!extra?.failed,
    loadMore: () => void loadMore(),
  };
}
