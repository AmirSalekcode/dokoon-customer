import { normalizeDigits } from '@/lib/format';

/**
 * The state of a server list (KAN-212) — page, size, sort, search and filters — lives in the URL so a list
 * can be shared, reloaded and reached with «back». Defaults are left out of the URL.
 */
export type SortDir = 'asc' | 'desc';
export interface ListQuery {
  page: number;
  size: number;
  sort: string | null;
  dir: SortDir;
  q: string;
  filters: Record<string, string>;
}
export interface ListQueryConfig {
  /** Columns the server may sort by. */
  sortable?: readonly string[];
  /** Filter keys this list reads from the URL: the allowed values, or a pattern for open values (ids, days). */
  filters?: Record<string, readonly string[] | RegExp>;
  sizes?: readonly number[];
}

export const PAGE_SIZES = [20, 50, 100] as const;
const RESERVED = new Set(['page', 'size', 'sort', 'dir', 'q']);
export const MAX_SEARCH = 100;

export function readListQuery(params: URLSearchParams, config: ListQueryConfig = {}): ListQuery {
  const sizes = config.sizes ?? PAGE_SIZES;
  const int = (v: string | null) => (v && /^\d+$/.test(normalizeDigits(v)) ? Number(normalizeDigits(v)) : 0);
  const page = Math.max(1, int(params.get('page')));
  const sizeRaw = int(params.get('size'));
  const size = sizes.includes(sizeRaw) ? sizeRaw : sizes[0];
  const sortRaw = params.get('sort');
  const sort = sortRaw && config.sortable?.includes(sortRaw) ? sortRaw : null;
  const dir: SortDir = sort && params.get('dir') === 'desc' ? 'desc' : 'asc';
  const q = (params.get('q') ?? '').trim().slice(0, MAX_SEARCH);
  const filters: Record<string, string> = {};
  for (const [key, allowed] of Object.entries(config.filters ?? {})) {
    if (RESERVED.has(key)) continue;
    const v = params.get(key);
    if (v && (allowed instanceof RegExp ? allowed.test(v) : allowed.includes(v))) filters[key] = v;
  }
  return { page, size, sort, dir, q, filters };
}

/** The query string of a list state (no leading «?»); defaults are dropped and keys keep a fixed order. */
export function writeListQuery(query: ListQuery, config: ListQueryConfig = {}): string {
  const sizes = config.sizes ?? PAGE_SIZES;
  const out = new URLSearchParams();
  if (query.q) out.set('q', query.q);
  for (const key of Object.keys(query.filters).sort())
    if (query.filters[key]) out.set(key, query.filters[key]);
  if (query.sort) {
    out.set('sort', query.sort);
    if (query.dir === 'desc') out.set('dir', 'desc');
  }
  if (query.size !== sizes[0]) out.set('size', String(query.size));
  if (query.page > 1) out.set('page', String(query.page));
  return out.toString();
}

/** A change to the list: any change other than the page itself starts again from page 1. */
export function patchListQuery(query: ListQuery, patch: Partial<ListQuery>): ListQuery {
  const next = { ...query, ...patch, filters: patch.filters ?? query.filters };
  if (patch.page === undefined) next.page = 1;
  return next;
}

/** Clicking a sortable header: first ascending, then descending, then back to the server's order. */
export function nextSort(query: ListQuery, key: string): Pick<ListQuery, 'sort' | 'dir'> {
  if (query.sort !== key) return { sort: key, dir: 'asc' };
  if (query.dir === 'asc') return { sort: key, dir: 'desc' };
  return { sort: null, dir: 'asc' };
}
