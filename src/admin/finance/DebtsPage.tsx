import { Badge } from '@/components/library/Badge';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { FinanceTabs } from './FinanceTabs';

type Row = components['schemas']['RestaurantDebt'];

export const DEBTS_QUERY: ListQueryConfig = { filters: { level: ['any', 'warn', 'capped'] } };
const FILTERS: readonly ListFilter[] = [
  {
    key: 'level',
    label: 'وضعیت سقف',
    options: [
      { value: 'warn', label: 'نزدیک سقف' },
      { value: 'capped', label: 'به سقف رسیده' },
    ],
  },
];

const LEVEL: Record<Row['level'], { text: string; tone: 'ink' | 'red' }> = {
  ok: { text: 'عادی', tone: 'ink' },
  warn: { text: 'نزدیک سقف', tone: 'red' },
  capped: { text: 'به سقف رسیده', tone: 'red' },
};

const COLUMNS: readonly Column<Row>[] = [
  { key: 'name', label: 'رستوران', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  { key: 'outstanding', label: 'بدهی نقدی', format: 'money', mobile: 'secondary', numeric: true },
  { key: 'cap', label: 'سقف بدهی', format: 'money', mobile: 'secondary', numeric: true },
  {
    key: 'level',
    label: 'وضعیت',
    mobile: 'secondary',
    render: (r) => <Badge text={LEVEL[r.level].text} tone={LEVEL[r.level].tone} />,
  },
  {
    key: 'cashDisabled',
    label: 'سفارش نقدی',
    mobile: 'secondary',
    render: (r) => (r.cashDisabled ? 'بسته' : 'باز'),
  },
  { key: 'lastOffsetAt', label: 'آخرین کسر از تسویه', format: 'datetime', mobile: 'secondary' },
];

/** «بدهی نقدی رستوران‌ها» (KAN-228): restaurants that hold cash; amounts, cap and state are the server's. */
export default function DebtsPage() {
  const cityId = useAdminCity((st) => st.cityId);
  return <Debts key={cityId ?? ''} />;
}

function Debts() {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [query, setQuery] = useListQuery(DEBTS_QUERY);
  const load = async (q: ListQuery, signal: AbortSignal) => {
    const level = q.filters.level as 'any' | 'warn' | 'capped' | undefined;
    const { data } = await adminApi().GET('/admin/restaurant-debts', {
      params: {
        query: {
          ...cityQuery(me, cityId),
          level: level || undefined,
          q: q.q || undefined,
          page: q.page,
          pageSize: q.size,
        },
      },
      signal,
    });
    if (!data) throw new Error('debts');
    return { items: data.items, total: data.total };
  };
  const { status, rows, total, retry } = useListData(load, query);
  return (
    <section className={s.page}>
      <FinanceTabs current="restaurantDebts" />
      <p className={s.sub}>
        رستورانی که پول نقد سفارش‌ها نزدش مانده، کمیسیون را بدهکار است؛ بدهی از تسویه‌ی بعد کسر می‌شود. وضعیت
        سقف را سرور تعیین می‌کند.
      </p>
      <DataTable
        label="بدهی نقدی رستوران‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.restaurantId}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام رستوران"
        filters={FILTERS}
        empty={{ title: 'رستوران بدهکاری نیست', text: 'فیلتر را تغییر دهید.' }}
      />
    </section>
  );
}
