import { useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { toast } from '@/ui/toast';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { exportList, ExportError } from '../export/exportList';
import { checkRange, DateRangePicker, type DateRange } from '../pickers/DateRangePicker';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import type { components } from '../api/schema';
import s from './AllOrdersPage.module.css';
import { deliveryMethod, DELIVERY_METHODS, METHOD_LABEL } from './method';
import { OrderLink } from './OrderLink';
import { ORDERS_QUERY, ORDER_STATUSES, ORDER_STATUS_LABEL, serverFilters } from './orderFilters';

type Row = components['schemas']['OrderRow'];
type Destinations = components['schemas']['BannerDestinations'];

const COLUMNS: readonly Column<Row>[] = [
  { key: 'number', label: 'سفارش', mobile: 'primary', render: (o) => <strong>#{o.number}</strong> },
  { key: 'createdAt', label: 'زمان ثبت', format: 'datetime', mobile: 'secondary' },
  { key: 'restaurant', label: 'رستوران', mobile: 'secondary', render: (o) => o.restaurant.name },
  { key: 'customerPhone', label: 'شماره‌ی مشتری', format: 'raw', mobile: 'secondary' },
  { key: 'status', label: 'وضعیت', mobile: 'secondary', render: (o) => ORDER_STATUS_LABEL[o.status] },
  { key: 'method', label: 'روش تحویل', mobile: 'secondary', render: (o) => METHOD_LABEL[deliveryMethod(o)] },
  {
    key: 'payMethod',
    label: 'پرداخت',
    mobile: 'secondary',
    render: (o) => (o.payMethod === 'CASH' ? 'نقدی' : 'آنلاین'),
  },
  { key: 'total', label: 'مبلغ', format: 'money', numeric: true, mobile: 'secondary' },
];

/** The list of one page, with the server's filters; the phone is only ever the masked one. */
function Orders() {
  const [query, setQuery] = useListQuery(ORDERS_QUERY);
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const load = async (q: ListQuery, signal: AbortSignal) => {
    const { data } = await adminApi().GET('/admin/orders', {
      params: {
        query: {
          ...cityQuery(me, cityId),
          ...serverFilters(q.filters),
          ...(q.q ? { q: q.q } : {}),
          page: q.page,
          pageSize: q.size,
        },
      },
      signal,
    });
    if (!data) throw new Error('orders');
    return { items: data.items, total: data.total };
  };
  const { status, rows, total, retry } = useListData(load, query);
  const [restaurants, setRestaurants] = useState<Destinations['restaurants']>([]);
  const [dates, setDates] = useState(false);
  const [draft, setDraft] = useState<DateRange>({ from: '', to: '' });
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/banner-destinations', { params: { query: cityQuery(me, cityId) } })
      .then(
        ({ data }) => live && data && setRestaurants(data.restaurants),
        () => {},
      );
    return () => {
      live = false;
    };
  }, [me, cityId]);

  const f = query.filters;
  const setFilter = (key: string, value: string) => setQuery({ filters: { ...f, [key]: value } });
  const applyRange = (r: DateRange) => {
    setDraft(r);
    if (r.from && r.to && !checkRange(r)) {
      setQuery({ filters: { ...f, from: r.from, to: r.to } });
      setDates(false);
    }
  };
  const ranged = !!f.from && !!f.to;

  const doExport = async () => {
    setExporting(true);
    try {
      await exportList({ list: 'orders', q: query.q || undefined, filters: serverFilters(f) });
      toast('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.', 'success');
    } catch (e) {
      toast(e instanceof ExportError ? e.message : 'ساخت فایل انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const select = (key: string, label: string, all: string, options: { value: string; label: string }[]) => (
    <select
      className={s.sel}
      aria-label={label}
      value={f[key] ?? ''}
      onChange={(e) => setFilter(key, e.target.value)}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  const toolbar = (
    <>
      {select(
        'status',
        'وضعیت',
        'همه‌ی وضعیت‌ها',
        ORDER_STATUSES.map((v) => ({ value: v, label: ORDER_STATUS_LABEL[v] })),
      )}
      {select(
        'method',
        'روش تحویل',
        'همه‌ی روش‌های تحویل',
        DELIVERY_METHODS.map((v) => ({ value: v, label: METHOD_LABEL[v] })),
      )}
      {select(
        'restaurant',
        'رستوران',
        'همه‌ی رستوران‌ها',
        restaurants.map((r) => ({ value: r.id, label: r.name })),
      )}
      <Button
        variant="secondary"
        aria-expanded={dates}
        aria-controls="orders-dates"
        onClick={() => {
          setDraft({ from: f.from ?? '', to: f.to ?? '' });
          setDates((o) => !o);
        }}
      >
        {ranged ? 'بازه‌ی تاریخ (فعال)' : 'بازه‌ی تاریخ'}
      </Button>
      {ranged ? (
        <Button
          variant="ghost"
          onClick={() => {
            setDraft({ from: '', to: '' });
            setQuery({ filters: { ...f, from: '', to: '' } });
          }}
        >
          حذف بازه‌ی تاریخ
        </Button>
      ) : null}
      <Button variant="secondary" onClick={doExport} disabled={exporting}>
        {exporting ? 'در حال ساخت فایل…' : 'خروجی اکسل'}
      </Button>
    </>
  );

  return (
    <>
      {dates ? (
        <div id="orders-dates" className={s.dates}>
          <DateRangePicker label="بازه‌ی تاریخ سفارش" value={draft} onChange={applyRange} />
        </div>
      ) : null}
      <DataTable
        label="همه‌ی سفارش‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(o) => o.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        empty={{ title: 'سفارشی پیدا نشد', text: 'جست‌وجو یا فیلترها را تغییر دهید.' }}
        searchPlaceholder="شماره‌ی سفارش یا شماره‌ی مشتری"
        toolbar={toolbar}
        actions={(o) => (
          <OrderLink id={o.id} className={s.open} label={`جزئیات سفارش ${o.number}`}>
            جزئیات
          </OrderLink>
        )}
      />
    </>
  );
}

/** «همه‌ی سفارش‌ها» (KAN-218): find any order by number or phone; filters live in the URL; Excel of the same filters. */
export default function AllOrdersPage() {
  const cityId = useAdminCity((st) => st.cityId);
  return (
    <section className={s.page}>
      <p className={s.sub}>جست‌وجو و فیلتر بر اساس وضعیت، روش تحویل، رستوران و تاریخ.</p>
      <Orders key={cityId ?? 'all'} />
    </section>
  );
}
