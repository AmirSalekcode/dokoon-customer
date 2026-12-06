import { DEFAULT_FILTERS, type Filters, type SortKey } from '@/features/discovery/filters';

/** The list's state as the customer app holds it (category + Filters), so both share `toQuery`. */
export interface ListState {
  category: string;
  filters: Filters;
  /** Text search (D-191, `GET /restaurants?q=`); absent when empty. */
  q?: string;
}

/** The contract's limit for `q` (note 55). */
export const Q_MAX = 80;

const SORTS: SortKey[] = ['recommended', 'rating', 'eta', 'fee', 'distance'];

/** URL query (`?cat=&sort=&open=1&disc=1&tags=a,b&rating=4`) → list state; bad values fall back to defaults. */
export function parseListQuery(query: Record<string, string> | undefined): ListState {
  const q = query ?? {};
  const rating = Number(q.rating);
  const text = (q.q ?? '').trim().slice(0, Q_MAX);
  return {
    ...(text ? { q: text } : {}),
    category: q.cat || 'all',
    filters: {
      sort: SORTS.includes(q.sort as SortKey) ? (q.sort as SortKey) : DEFAULT_FILTERS.sort,
      openNow: q.open === '1',
      hasDiscount: q.disc === '1',
      tags: (q.tags ?? '').split(',').filter(Boolean),
      minRating: rating > 0 && rating <= 5 ? rating : null,
    },
  };
}

/** List state → URL query; defaults are left out. */
export function serializeListQuery({ category, filters: f, q }: ListState): Record<string, string> {
  return {
    ...(q ? { q } : {}),
    ...(category !== 'all' ? { cat: category } : {}),
    ...(f.sort !== DEFAULT_FILTERS.sort ? { sort: f.sort } : {}),
    ...(f.openNow ? { open: '1' } : {}),
    ...(f.hasDiscount ? { disc: '1' } : {}),
    ...(f.tags.length ? { tags: f.tags.join(',') } : {}),
    ...(f.minRating ? { rating: String(f.minRating) } : {}),
  };
}
