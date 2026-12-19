import { useState } from 'react';
import { Badge } from '@/components/library/Badge';
import { Button } from '@/components/base/Button';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { SuspendDialog } from './SuspendDialog';
import s from './restaurants.module.css';

type Row = components['schemas']['AdminRestaurantRow'];

export const RESTAURANTS_QUERY: ListQueryConfig = {
  filters: { status: ['online', 'active', 'suspended'] },
};
const FILTERS: readonly ListFilter[] = [
  {
    key: 'status',
    label: 'وضعیت',
    options: [
      { value: '', label: 'همه' },
      { value: 'online', label: 'آنلاین' },
      { value: 'active', label: 'فعال' },
      { value: 'suspended', label: 'معلق' },
    ],
  },
];

async function load(q: ListQuery, signal: AbortSignal) {
  const status = q.filters.status as 'online' | 'active' | 'suspended' | undefined;
  const { data } = await adminApi().GET('/admin/restaurants', {
    params: { query: { q: q.q || undefined, status: status || undefined, page: q.page, pageSize: q.size } },
    signal,
  });
  if (!data) throw new Error('restaurants');
  return { items: data.items, total: data.total };
}

export const statusBadge = (r: Pick<Row, 'status' | 'online'>) =>
  r.status === 'SUSPENDED' ? (
    <Badge text="معلق" tone="red" />
  ) : (
    <Badge text={r.online ? 'آنلاین' : 'آفلاین'} tone={r.online ? 'ink' : 'amber'} />
  );

const COLUMNS: readonly Column<Row>[] = [
  { key: 'name', label: 'رستوران', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  { key: 'owner', label: 'مالک', mobile: 'secondary' },
  { key: 'rating', label: 'امتیاز', mobile: 'secondary', numeric: true },
  { key: 'orders30d', label: 'سفارش ۳۰ روز', format: 'number', mobile: 'secondary', numeric: true },
  { key: 'status', label: 'وضعیت', mobile: 'secondary', render: statusBadge },
];

/** «رستوران‌ها» (KAN-223): search, status filter and suspend/reactivate; city scoping is the server's. */
export default function RestaurantsPage() {
  const [query, setQuery] = useListQuery(RESTAURANTS_QUERY);
  const { status, rows, total, retry } = useListData(load, query);
  const [target, setTarget] = useState<Row | null>(null);
  return (
    <section className={s.page}>
      <p className={s.sub}>جست‌وجو، وضعیت و تعلیق رستوران‌ها.</p>
      <DataTable
        label="رستوران‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام رستوران یا مالک"
        filters={FILTERS}
        empty={{ title: 'رستورانی پیدا نشد', text: 'جست‌وجو یا فیلتر را تغییر دهید.' }}
        actions={(r) => (
          <>
            <a
              className={s.link}
              href={pathOf('restaurant', { id: r.id })}
              aria-label={`پروفایل ${r.name}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                goUrl(pathOf('restaurant', { id: r.id }));
              }}
            >
              پروفایل
            </a>
            <Button
              variant="secondary"
              aria-label={`${r.status === 'ACTIVE' ? 'تعلیق' : 'فعال‌سازی'} ${r.name}`}
              onClick={() => setTarget(r)}
            >
              {r.status === 'ACTIVE' ? 'تعلیق' : 'فعال‌سازی'}
            </Button>
          </>
        )}
      />
      {target ? (
        <SuspendDialog
          restaurant={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            retry();
          }}
        />
      ) : null}
    </section>
  );
}
