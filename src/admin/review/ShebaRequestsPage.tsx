import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import s from '../restaurants/restaurants.module.css';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { ReviewTabs } from './ReviewTabs';

type Row = components['schemas']['ShebaRequest'];

export const SHEBA_QUERY: ListQueryConfig = {};

async function load(q: ListQuery, signal: AbortSignal) {
  const { data } = await adminApi().GET('/admin/sheba-requests', {
    params: { query: { page: q.page, pageSize: q.size } },
    signal,
  });
  if (!data) throw new Error('sheba');
  return { items: data.items, total: data.total };
}

const COLUMNS: readonly Column<Row>[] = [
  {
    key: 'kind',
    label: 'نوع',
    mobile: 'secondary',
    render: (r) => (r.kind === 'RESTAURANT' ? 'رستوران' : 'پیک'),
  },
  { key: 'name', label: 'نام', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  { key: 'oldSheba', label: 'شبای فعلی', format: 'raw', mobile: 'secondary' },
  { key: 'newSheba', label: 'شبای جدید', format: 'raw', mobile: 'secondary' },
  {
    key: 'holderName',
    label: 'صاحب حساب جدید',
    mobile: 'secondary',
    render: (r) => `${r.holderName} · ${r.bank}`,
  },
  {
    key: 'holderMatches',
    label: 'نام مالک',
    mobile: 'secondary',
    render: (r) =>
      r.holderMatches ? <Badge text="مطابق" tone="ink" /> : <Badge text="نامطابق" tone="red" />,
  },
  {
    key: 'otpVerified',
    label: 'پیامک',
    mobile: 'secondary',
    render: (r) => (r.otpVerified ? <Badge text="تأیید شد" tone="ink" /> : <Badge text="نشده" tone="red" />),
  },
];

/** «تغییر شماره‌ی شبا» (KAN-227, super only): old and new Sheba masked, holder name and bank; approve/reject is risky. */
export default function ShebaRequestsPage() {
  const [query, setQuery] = useListQuery(SHEBA_QUERY);
  const { status, rows, total, retry } = useListData(load, query);
  const [ask, setAsk] = useState<{ row: Row; approve: boolean } | null>(null);
  return (
    <section className={s.page}>
      <ReviewTabs current="sheba" />
      <p className={s.sub}>
        هر تغییر شبا باید قبل از اولین واریز بررسی شود. تغییر فقط با کد پیامک تازه ثبت می‌شود؛ اگر نام صاحب
        حساب با نام مالک نمی‌خواند، تأیید فقط با دلیل مکتوب ممکن است.
      </p>
      <DataTable
        label="درخواست‌های تغییر شبا"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        empty={{ title: 'درخواستی نیست', text: 'همه‌ی تغییرها بررسی شده‌اند.' }}
        actions={(r) => (
          <>
            <Button aria-label={`تأیید شبای ${r.name}`} onClick={() => setAsk({ row: r, approve: true })}>
              تأیید
            </Button>
            <Button
              variant="danger"
              aria-label={`رد شبای ${r.name}`}
              onClick={() => setAsk({ row: r, approve: false })}
            >
              رد
            </Button>
          </>
        )}
      />
      {ask ? (
        <RiskyActionDialog
          title={`${ask.approve ? 'تأیید' : 'رد'} تغییر شبا · ${ask.row.name}`}
          text={
            ask.approve
              ? ask.row.holderMatches
                ? 'شبای جدید فعال می‌شود.'
                : 'نام صاحب حساب با نام مالک مطابق نیست؛ در دلیل بنویسید چرا تأیید می‌کنید.'
              : 'دلیل رد برای متقاضی پیامک می‌شود.'
          }
          changes={[
            {
              label: 'شبا',
              before: ask.row.oldSheba ?? '—',
              after: ask.approve ? ask.row.newSheba : 'بدون تغییر (رد)',
            },
          ]}
          confirmLabel={ask.approve ? 'تأیید تغییر شبا' : 'رد تغییر شبا'}
          tone={ask.approve ? 'primary' : 'danger'}
          successMessage={ask.approve ? 'شبای جدید فعال شد.' : 'درخواست رد شد.'}
          submit={(confirm, key) =>
            adminApi().POST('/admin/sheba-requests/{id}/decision', {
              params: { path: { id: ask.row.id }, header: { 'Idempotency-Key': key } },
              body: { decision: ask.approve ? 'APPROVE' : 'REJECT', ...confirm },
            })
          }
          onDone={() => {
            setAsk(null);
            retry();
          }}
          onClose={() => setAsk(null)}
          onReload={() => {
            setAsk(null);
            retry();
          }}
        />
      ) : null}
    </section>
  );
}
