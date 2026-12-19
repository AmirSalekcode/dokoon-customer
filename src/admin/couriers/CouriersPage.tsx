import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { CourierSuspendDialog } from './SuspendDialog';

type Row = components['schemas']['AdminCourierRow'];

export const COURIERS_QUERY: ListQueryConfig = {
  filters: { status: ['online', 'active', 'suspended'] },
  sortable: ['rating'],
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
  const { data } = await adminApi().GET('/admin/couriers', {
    params: { query: { q: q.q || undefined, status: status || undefined, page: q.page, pageSize: q.size } },
    signal,
  });
  if (!data) throw new Error('couriers');
  return { items: data.items, total: data.total };
}

export const courierBadge = (r: Pick<Row, 'status' | 'online'>) =>
  r.status === 'SUSPENDED' ? (
    <Badge text="معلق" tone="red" />
  ) : (
    <Badge text={r.online ? 'آنلاین' : 'آفلاین'} tone={r.online ? 'ink' : 'amber'} />
  );

const COLUMNS: readonly Column<Row>[] = [
  { key: 'name', label: 'پیک', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  { key: 'phone', label: 'موبایل', format: 'raw', mobile: 'secondary' },
  {
    key: 'rating',
    label: 'امتیاز',
    mobile: 'secondary',
    numeric: true,
    sortable: true,
    render: (r) => (r.rating == null ? '—' : toFaDigits(String(r.rating))),
  },
  { key: 'deliveriesToday', label: 'تحویل امروز', format: 'number', mobile: 'secondary', numeric: true },
  { key: 'status', label: 'وضعیت', mobile: 'secondary', render: courierBadge },
];

/** «پیک‌ها» (KAN-224): search, online/suspended filter, rating and suspend/reactivate; city scoping is the server's. */
export default function CouriersPage() {
  const [query, setQuery] = useListQuery(COURIERS_QUERY);
  const { status, rows, total, retry } = useListData(load, query);
  const [target, setTarget] = useState<Row | null>(null);
  return (
    <section className={s.page}>
      <p className={s.sub}>پیک‌های آنلاین، امتیاز و تعلیق.</p>
      <DataTable
        label="پیک‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام پیک"
        filters={FILTERS}
        empty={{ title: 'پیکی پیدا نشد', text: 'جست‌وجو یا فیلتر را تغییر دهید.' }}
        actions={(r) => (
          <>
            <a
              className={s.link}
              href={pathOf('courier', { id: r.id })}
              aria-label={`پروفایل ${r.name}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                goUrl(pathOf('courier', { id: r.id }));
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
        <CourierSuspendDialog
          courier={target}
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
