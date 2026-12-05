import { unwrap } from '@/api/useApi';
import { siteApi } from '../auth/session';
import { useSiteQuery } from '../lib/useSiteQuery';

/** The server's order — the only source of what the payment pages show. */
export const fetchSiteOrder = (id: string) =>
  unwrap(siteApi().GET('/orders/{id}', { params: { path: { id } } }));

export const useSiteOrder = (id: string) => useSiteQuery(() => fetchSiteOrder(id), [id]);
