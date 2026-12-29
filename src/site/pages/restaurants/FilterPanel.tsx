import { usePlaceQuery } from '@/lib/place';
import { useState } from 'react';
import { unwrap } from '@/api/useApi';
import { FilterSheet } from '@/components/library/FilterSheet';
import { DEFAULT_FILTERS, toQuery, type Filters, type SortKey } from '@/features/discovery/filters';
import { toFaDigits } from '@/lib/format';
import { siteApi } from '../../auth/session';
import { useSiteQuery } from '../../lib/useSiteQuery';

export const SORTS: [SortKey, string][] = [
  ['recommended', 'پیشنهادی'],
  ['rating', 'بیشترین امتیاز'],
  ['eta', 'سریع‌ترین'],
  ['fee', 'کمترین هزینه ارسال'],
  ['distance', 'نزدیک‌ترین'],
];
const TAGS: [string, string, string][] = [
  ['kebab', 'کباب', 'dk-kebab'],
  ['chelo', 'چلو', 'dk-chelo'],
  ['burger', 'برگر', 'dk-burger'],
  ['pizza', 'پیتزا', 'dk-pizza'],
  ['cafe', 'قهوه', 'dk-cafe'],
  ['cake', 'کیک', 'dk-cake'],
];
const RATINGS: [number, string][] = [
  [4, '۴+'],
  [4.5, '۴٫۵+'],
];

interface Props {
  category: string;
  applied: Filters;
  onApply: (f: Filters) => void;
  onClose: () => void;
}

/** The customer app's FilterSheet on a draft of the URL's filters; applied (back into the URL) on confirm. */
export function FilterPanel({ category, applied, onApply, onClose }: Props) {
  const [draft, setDraft] = useState<Filters>(applied);
  const edit = (p: Partial<Filters>) => setDraft((d) => ({ ...d, ...p }));
  const query = { ...toQuery(category, draft), ...usePlaceQuery().query };
  const count = useSiteQuery(
    () => unwrap(siteApi().GET('/restaurants', { params: { query } })),
    [JSON.stringify(query)],
  );
  const n = count.status === 'success' ? (count.data.items ?? []).length : null;
  const countText =
    n === null
      ? 'اعمال فیلترها'
      : n === 0
        ? 'رستورانی با این فیلترها نیست'
        : `نمایش ${toFaDigits(n)} رستوران`;

  return (
    <FilterSheet
      sort={SORTS.map(([id, label]) => ({
        id,
        label,
        selected: draft.sort === id,
        onPick: () => edit({ sort: id }),
      }))}
      toggles={[
        {
          id: 'open',
          title: 'باز است',
          sub: 'رستوران‌هایی که الان سفارش می‌گیرند',
          on: draft.openNow,
          onFlip: () => edit({ openNow: !draft.openNow }),
        },
        {
          id: 'disc',
          title: 'تخفیف‌دار',
          sub: 'رستوران‌هایی که پیشنهاد ویژه دارند',
          on: draft.hasDiscount,
          onFlip: () => edit({ hasDiscount: !draft.hasDiscount }),
        },
      ]}
      tags={TAGS.map(([id, label, art]) => ({
        id,
        label,
        art,
        selected: draft.tags.includes(id),
        onPick: () =>
          edit({ tags: draft.tags.includes(id) ? draft.tags.filter((t) => t !== id) : [...draft.tags, id] }),
      }))}
      ratings={RATINGS.map(([v, label]) => ({
        id: String(v),
        label,
        selected: draft.minRating === v,
        onPick: () => edit({ minRating: draft.minRating === v ? null : v }),
      }))}
      countText={countText}
      onClear={() => setDraft(DEFAULT_FILTERS)}
      onApply={() => onApply(draft)}
      onClose={onClose}
    />
  );
}
