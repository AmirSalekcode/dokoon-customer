import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { BlockDialog } from './BlockDialog';
import { customerSearch } from './searchQuery';

type Row = components['schemas']['AdminCustomerRow'];

export const CUSTOMERS_QUERY: ListQueryConfig = { filters: { status: ['active', 'blocked'] } };
const FILTERS: readonly ListFilter[] = [
  {
    key: 'status',
    label: 'وضعیت',
    options: [
      { value: '', label: 'همه' },
      { value: 'active', label: 'فعال' },
      { value: 'blocked', label: 'مسدود' },
    ],
  },
];

async function load(q: ListQuery, signal: AbortSignal) {
  const status = q.filters.status as 'active' | 'blocked' | undefined;
  const { data } = await adminApi().GET('/admin/customers', {
    params: {
      query: { q: customerSearch(q.q), status: status || undefined, page: q.page, pageSize: q.size },
    },
    signal,
  });
  if (!data) throw new Error('customers');
  return { items: data.items, total: data.total };
}

export const customerBadge = (r: Pick<Row, 'status'>) =>
  r.status === 'BLOCKED' ? <Badge text="مسدود" tone="red" /> : <Badge text="فعال" tone="ink" />;

const COLUMNS: readonly Column<Row>[] = [
  { key: 'name', label: 'مشتری', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  { key: 'phone', label: 'موبایل', format: 'raw', mobile: 'secondary' },
  { key: 'orders', label: 'سفارش‌ها', format: 'number', mobile: 'secondary', numeric: true },
  { key: 'totalSpent', label: 'مجموع خرید', format: 'money', mobile: 'secondary', numeric: true },
  { key: 'status', label: 'وضعیت', mobile: 'secondary', render: customerBadge },
];

/** «مشتری‌ها» (KAN-226): masked phones, search by name or full phone, block/unblock. City scoping is the server's. */
export default function CustomersPage() {
  const [query, setQuery] = useListQuery(CUSTOMERS_QUERY);
  const { status, rows, total, retry } = useListData(load, query);
  const [target, setTarget] = useState<Row | null>(null);
  return (
    <section className={s.page}>
      <p className={s.sub}>شماره‌ها پوشانده نمایش داده می‌شوند؛ با نام یا شماره‌ی کامل جست‌وجو کنید.</p>
      <DataTable
        label="مشتری‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام یا شماره‌ی موبایل"
        filters={FILTERS}
        empty={{ title: 'مشتری‌ای پیدا نشد', text: 'جست‌وجو یا فیلتر را تغییر دهید.' }}
        actions={(r) => (
          <>
            <a
              className={s.link}
              href={pathOf('customer', { id: r.id })}
              aria-label={`پروفایل ${r.name}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                goUrl(pathOf('customer', { id: r.id }));
              }}
            >
              پروفایل
            </a>
            <Button
              variant="secondary"
              aria-label={`${r.status === 'ACTIVE' ? 'مسدود کردن' : 'رفع مسدودی'} ${r.name}`}
              onClick={() => setTarget(r)}
            >
              {r.status === 'ACTIVE' ? 'مسدود کردن' : 'رفع مسدودی'}
            </Button>
          </>
        )}
      />
      {target ? (
        <BlockDialog
          customer={target}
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
