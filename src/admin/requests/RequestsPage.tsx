import { Button } from '@/components/base/Button';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import r from './requests.module.css';

type Row = components['schemas']['RegistrationRequestRow'];
type Kind = components['schemas']['RegistrationKind'];

export const REQUESTS_QUERY: ListQueryConfig = {};

const COLUMNS: readonly Column<Row>[] = [
  { key: 'name', label: 'نام', mobile: 'primary', render: (x) => <strong>{x.name}</strong> },
  { key: 'applicant', label: 'مالک / متقاضی', mobile: 'secondary' },
  { key: 'phone', label: 'موبایل', format: 'raw', mobile: 'secondary' },
  { key: 'area', label: 'محدوده', mobile: 'secondary' },
  { key: 'submittedAt', label: 'زمان درخواست', format: 'datetime', mobile: 'secondary' },
];

/** «درخواست‌های ثبت» (KAN-225): pending restaurant or courier requests, one screen with a kind tab. */
export default function RequestsPage({ kind }: { kind: Kind }) {
  const [query, setQuery] = useListQuery(REQUESTS_QUERY);
  const { status, rows, total, retry } = useListData(async (q: ListQuery, signal: AbortSignal) => {
    const { data } = await adminApi().GET('/admin/registration-requests', {
      params: { query: { kind, q: q.q || undefined, page: q.page, pageSize: q.size } },
      signal,
    });
    if (!data) throw new Error('requests');
    return { items: data.items, total: data.total };
  }, query);
  const tab = (to: 'restaurantRequests' | 'courierRequests', label: string, on: boolean) => (
    <Button variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => !on && goUrl(pathOf(to))}>
      {label}
    </Button>
  );
  return (
    <section className={s.page}>
      <p className={s.sub}>مدارک را بررسی و تأیید یا رد کنید. حساب تا تأیید قفل است.</p>
      <div className={r.tabs} role="group" aria-label="نوع درخواست">
        {tab('restaurantRequests', 'رستوران‌ها', kind === 'RESTAURANT')}
        {tab('courierRequests', 'پیک‌ها', kind === 'COURIER')}
      </div>
      <DataTable
        label={kind === 'RESTAURANT' ? 'درخواست‌های ثبت رستوران' : 'درخواست‌های ثبت پیک'}
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(x) => x.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام یا متقاضی"
        empty={{ title: 'درخواست جدیدی نیست', text: 'همه‌ی درخواست‌ها بررسی شده‌اند.' }}
        actions={(x) => (
          <a
            className={s.link}
            href={pathOf('request', { id: x.id })}
            aria-label={`بررسی مدارک ${x.name}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              goUrl(pathOf('request', { id: x.id }));
            }}
          >
            بررسی مدارک
          </a>
        )}
      />
    </section>
  );
}
