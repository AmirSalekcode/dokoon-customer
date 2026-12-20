import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { OrderLink } from '../orders/OrderLink';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { PaymentTabs } from './PaymentTabs';
import s from './payments.module.css';
import { MISMATCH_LABEL, MISMATCH_RULES, MISMATCH_STATUS_LABEL, type MismatchType } from './states';

type Row = components['schemas']['Payment'];
const TYPES = Object.keys(MISMATCH_LABEL) as MismatchType[];

export const MISMATCH_QUERY: ListQueryConfig = { filters: { type: TYPES } };
const FILTERS: readonly ListFilter[] = [
  { key: 'type', label: 'نوع مغایرت', options: TYPES.map((t) => ({ value: t, label: MISMATCH_LABEL[t] })) },
];

/**
 * «مغایرت‌ها» (KAN-222): the three reconciliation mismatches (debited without order, verified without
 * settlement, duplicate payment). Each row links to the payment and its order and offers exactly the actions
 * the server lists for it — inquiry here, refund on the payment page (same card only).
 */
export default function MismatchesPage() {
  const cityId = useAdminCity((st) => st.cityId);
  return <Mismatches key={cityId ?? ''} />;
}

function Mismatches() {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [query, setQuery] = useListQuery(MISMATCH_QUERY);
  const [busy, setBusy] = useState<string | null>(null);
  const load = async (q: ListQuery, signal: AbortSignal) => {
    const t = q.filters.type as MismatchType | undefined;
    const { data } = await adminApi().GET('/admin/payments', {
      params: {
        query: { ...cityQuery(me, cityId), mismatch: t ?? 'ANY', page: q.page, pageSize: q.size },
      },
      signal,
    });
    if (!data) throw new Error('mismatches');
    return { items: data.items, total: data.total };
  };
  const { status, rows, total, retry } = useListData(load, query);

  async function inquire(r: Row) {
    if (busy) return;
    setBusy(r.id);
    try {
      const { data } = await adminApi().POST('/admin/payments/{id}/inquiry', {
        params: { path: { id: r.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
      });
      if (!data) throw new Error('inquiry');
      toast(data.message, data.answered ? 'success' : 'info');
      retry();
    } catch {
      toast('استعلام انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setBusy(null);
    }
  }

  const columns: readonly Column<Row>[] = [
    {
      key: 'mismatch',
      label: 'مغایرت',
      mobile: 'primary',
      render: (r) =>
        r.mismatch ? (
          <span>
            <strong>{MISMATCH_LABEL[r.mismatch.type]}</strong>
            <span className={s.hint}>{MISMATCH_RULES[r.mismatch.type].next}</span>
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'status',
      label: 'وضعیت مغایرت',
      mobile: 'secondary',
      render: (r) =>
        r.mismatch ? (
          <Badge
            text={MISMATCH_STATUS_LABEL[r.mismatch.status]}
            tone={r.mismatch.status === 'RESOLVED' ? 'ink' : 'red'}
          />
        ) : (
          '—'
        ),
    },
    {
      key: 'pay',
      label: 'پرداخت',
      mobile: 'secondary',
      render: (r) => (
        <a
          className={s.link}
          href={pathOf('payment', { id: r.id })}
          aria-label={`پرداخت ${r.id}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            goUrl(pathOf('payment', { id: r.id }));
          }}
        >
          <bdi dir="ltr">{r.id}</bdi>
        </a>
      ),
    },
    {
      key: 'order',
      label: 'سفارش',
      mobile: 'secondary',
      render: (r) =>
        r.orderId ? (
          <OrderLink id={r.orderId} label={`سفارش ${r.orderNumber ?? ''}`}>
            #{r.orderNumber}
          </OrderLink>
        ) : (
          'ثبت نشده'
        ),
    },
    { key: 'amount', label: 'مبلغ', format: 'money', mobile: 'secondary', numeric: true },
  ];

  return (
    <section className={s.page}>
      <PaymentTabs current="paymentMismatches" />
      <p className={s.sub}>
        اختلاف بین درگاه و حساب ما، از مغایرت‌گیری روزانه. دکمه‌ها همان کارهایی هستند که سرور برای هر مورد
        مجاز می‌داند.
      </p>
      <DataTable
        label="مغایرت‌های پرداخت"
        columns={columns}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        filters={FILTERS}
        empty={{ title: 'مغایرتی نیست', text: 'همه‌ی پرداخت‌ها با درگاه می‌خوانند.' }}
        actions={(r) => (
          <span className={s.rowActions}>
            {r.actions.includes('INQUIRY') && (
              <Button
                variant="secondary"
                disabled={busy !== null}
                aria-label={`استعلام پرداخت ${r.id}`}
                onClick={() => void inquire(r)}
              >
                {busy === r.id ? 'در حال استعلام…' : 'استعلام'}
              </Button>
            )}
            {r.actions.includes('REFUND') && (
              <Button
                variant="secondary"
                aria-label={`بازپرداخت پرداخت ${r.id}`}
                onClick={() => goUrl(pathOf('payment', { id: r.id, refund: '1' }))}
              >
                بازپرداخت
              </Button>
            )}
          </span>
        )}
      />
    </section>
  );
}
