import { Badge } from '@/components/library/Badge';
import type { components, paths } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { OrderLink } from '../orders/OrderLink';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { PaymentTabs } from './PaymentTabs';
import s from './payments.module.css';
import { MISMATCH_LABEL, MISMATCH_STATUS_LABEL, PAYMENT_STATES } from './states';

type Row = components['schemas']['Payment'];
type View = NonNullable<NonNullable<paths['/admin/payments']['get']['parameters']['query']>['view']>;

/** URL value of the «وضعیت» filter (the dashboard alert uses `act`) → the server's `view`. */
const VIEW: Record<string, View> = {
  act: 'NEEDS_ACTION',
  refund: 'REFUNDS',
  ok: 'SUCCESS',
  failed: 'FAILED',
  cod: 'CASH',
};
export const PAYMENTS_QUERY: ListQueryConfig = { filters: { pays: Object.keys(VIEW) } };
const FILTERS: readonly ListFilter[] = [
  {
    key: 'pays',
    label: 'وضعیت',
    options: [
      { value: 'act', label: 'نیازمند اقدام' },
      { value: 'refund', label: 'بازپرداخت' },
      { value: 'ok', label: 'موفق' },
      { value: 'failed', label: 'ناموفق' },
      { value: 'cod', label: 'نقدی' },
    ],
  },
];

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export const payHref = (id: string) => pathOf('payment', { id });

const COLUMNS: readonly Column<Row>[] = [
  {
    key: 'order',
    label: 'سفارش',
    mobile: 'primary',
    render: (r) =>
      r.orderId ? (
        <OrderLink id={r.orderId} label={`سفارش ${r.orderNumber ?? ''}`}>
          <strong>#{r.orderNumber}</strong>
        </OrderLink>
      ) : (
        'ثبت نشده'
      ),
  },
  {
    key: 'card',
    label: 'کارت مشتری',
    mobile: 'secondary',
    render: (r) => (r.cardMasked ? <bdi dir="ltr">{r.cardMasked}</bdi> : '—'),
  },
  { key: 'bank', label: 'بانک', mobile: 'secondary' },
  { key: 'amount', label: 'مبلغ', format: 'money', mobile: 'secondary', numeric: true },
  {
    key: 'state',
    label: 'وضعیت',
    mobile: 'secondary',
    render: (r) => <Badge text={PAYMENT_STATES[r.state].label} tone={PAYMENT_STATES[r.state].tone} />,
  },
  {
    key: 'mismatch',
    label: 'مغایرت',
    mobile: 'secondary',
    render: (r) =>
      r.mismatch ? `${MISMATCH_LABEL[r.mismatch.type]} · ${MISMATCH_STATUS_LABEL[r.mismatch.status]}` : '—',
  },
  {
    key: 'createdAt',
    label: 'زمان',
    mobile: 'secondary',
    render: (r) => when.format(Date.parse(r.createdAt)),
  },
];

/** «پرداخت‌ها» (KAN-220): online gateway and cash only; card = bank + masked number; states from the server. */
export default function PaymentsPage() {
  const cityId = useAdminCity((st) => st.cityId);
  return <Payments key={cityId ?? ''} />;
}

function Payments() {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [query, setQuery] = useListQuery(PAYMENTS_QUERY);
  const load = async (q: ListQuery, signal: AbortSignal) => {
    const { data } = await adminApi().GET('/admin/payments', {
      params: {
        query: {
          ...cityQuery(me, cityId),
          view: VIEW[q.filters.pays ?? ''],
          q: q.q || undefined,
          page: q.page,
          pageSize: q.size,
        },
      },
      signal,
    });
    if (!data) throw new Error('payments');
    return { items: data.items, total: data.total };
  };
  const { status, rows, total, retry } = useListData(load, query);
  return (
    <section className={s.page}>
      <PaymentTabs current="payments" />
      <p className={s.sub}>
        همه‌ی پرداخت‌های درگاه و نقدی. کارت فقط با بانک و شماره‌ی پوشانده نمایش داده می‌شود و بازپرداخت فقط به
        همان کارت ممکن است.
      </p>
      <DataTable
        label="پرداخت‌ها"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="شماره‌ی سفارش یا مرجع درگاه"
        filters={FILTERS}
        empty={{ title: 'پرداختی پیدا نشد', text: 'فیلتر یا جست‌وجو را تغییر دهید.' }}
        actions={(r) => (
          <a
            className={s.link}
            href={payHref(r.id)}
            aria-label={`بررسی پرداخت ${r.id}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              goUrl(payHref(r.id));
            }}
          >
            بررسی
          </a>
        )}
      />
    </section>
  );
}
