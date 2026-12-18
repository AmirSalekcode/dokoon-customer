import { useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { auditDiff } from '../audit/auditText';
import { adminApi } from '../auth/session';
import { exportList, ExportError } from '../export/exportList';
import { checkRange, DateRangePicker, type DateRange } from '../pickers/DateRangePicker';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import s from './ActivityLogPage.module.css';

type Entry = components['schemas']['AuditEntry'];
type Facets = components['schemas']['AuditFacets'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const LOG_QUERY: ListQueryConfig = {
  filters: { actor: /^[\w-]{1,64}$/, action: /^[A-Z_]{1,40}$/, from: DAY, to: DAY },
};

/** Filters sent to the server: a half or reversed date range from a hand-edited URL is left out. */
function serverFilters(f: Record<string, string>): Record<string, string> {
  const out = { ...f };
  if (checkRange({ from: f.from ?? '', to: f.to ?? '' })) {
    delete out.from;
    delete out.to;
  }
  return out;
}

async function loadLog(q: ListQuery, signal: AbortSignal) {
  const { data } = await adminApi().GET('/admin/audit', {
    params: { query: { ...serverFilters(q.filters), page: q.page, pageSize: q.size } },
    signal,
  });
  if (!data) throw new Error('audit');
  return { items: data.items, total: data.total };
}

function Change({ entry, side }: { entry: Entry; side: 'before' | 'after' }) {
  const changes = auditDiff(entry.before, entry.after);
  if (changes.length === 1 && changes[0].key === null) return <>{changes[0][side]}</>;
  return (
    <ul className={s.changes}>
      {changes.map((c) => (
        <li key={c.key}>
          <span className={s.key} dir="ltr">
            {c.key}
          </span>
          {c[side]}
        </li>
      ))}
    </ul>
  );
}

const COLUMNS: readonly Column<Entry>[] = [
  { key: 'at', label: 'زمان', format: 'datetime', mobile: 'secondary' },
  { key: 'actor', label: 'ادمین', mobile: 'secondary', render: (e) => e.actor.name },
  {
    key: 'action',
    label: 'اقدام',
    mobile: 'primary',
    render: (e) => <strong>{e.actionLabel ?? e.action}</strong>,
  },
  { key: 'target', label: 'مورد', mobile: 'secondary', render: (e) => e.targetLabel ?? e.target },
  { key: 'before', label: 'قبل', mobile: 'secondary', render: (e) => <Change entry={e} side="before" /> },
  { key: 'after', label: 'بعد', mobile: 'secondary', render: (e) => <Change entry={e} side="after" /> },
  { key: 'reason', label: 'دلیل', mobile: 'secondary', render: (e) => e.reason || '—' },
  { key: 'ip', label: 'IP', format: 'raw', mobile: 'secondary' },
];

/** «گزارش فعالیت» (KAN-215, super only): who did what and when, with before/after and IP; filters and Excel. */
export default function ActivityLogPage() {
  const [query, setQuery] = useListQuery(LOG_QUERY);
  const { status, rows, total, retry } = useListData(loadLog, query);
  const [facets, setFacets] = useState<Facets>({ actors: [], actions: [] });
  const [dates, setDates] = useState(false);
  const [draft, setDraft] = useState<DateRange>({ from: '', to: '' });
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/audit/facets')
      .then(
        ({ data }) => live && data && setFacets(data),
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);

  const f = query.filters;
  const setFilter = (key: string, value: string) => setQuery({ filters: { ...f, [key]: value } });
  const applyRange = (r: DateRange) => {
    setDraft(r);
    if (r.from && r.to && !checkRange(r)) {
      setQuery({ filters: { ...f, from: r.from, to: r.to } });
      setDates(false);
    }
  };
  const clearRange = () => {
    setDraft({ from: '', to: '' });
    setQuery({ filters: { ...f, from: '', to: '' } });
  };
  const ranged = !!f.from && !!f.to;

  const doExport = async () => {
    setExporting(true);
    try {
      await exportList({ list: 'audit', filters: serverFilters(f) });
      toast('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.', 'success');
      retry();
    } catch (e) {
      toast(e instanceof ExportError ? e.message : 'ساخت فایل انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const toolbar = (
    <>
      <select
        className={s.sel}
        aria-label="ادمین"
        value={f.actor ?? ''}
        onChange={(e) => setFilter('actor', e.target.value)}
      >
        <option value="">همه‌ی ادمین‌ها</option>
        {facets.actors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <select
        className={s.sel}
        aria-label="اقدام"
        value={f.action ?? ''}
        onChange={(e) => setFilter('action', e.target.value)}
      >
        <option value="">همه‌ی اقدام‌ها</option>
        {facets.actions.map((a) => (
          <option key={a.code} value={a.code}>
            {a.label}
          </option>
        ))}
      </select>
      <Button
        variant="secondary"
        aria-expanded={dates}
        aria-controls="log-dates"
        onClick={() => {
          setDraft({ from: f.from ?? '', to: f.to ?? '' });
          setDates((o) => !o);
        }}
      >
        {ranged ? 'بازه‌ی تاریخ (فعال)' : 'بازه‌ی تاریخ'}
      </Button>
      {ranged ? (
        <Button variant="ghost" onClick={clearRange}>
          حذف بازه‌ی تاریخ
        </Button>
      ) : null}
      <Button variant="secondary" onClick={doExport} disabled={exporting}>
        {exporting ? 'در حال ساخت فایل…' : 'خروجی اکسل'}
      </Button>
    </>
  );

  return (
    <section className={s.page}>
      <p className={s.sub}>چه کسی، چه زمانی، چه کاری کرد (مقدار قبل و بعد و IP).</p>
      {dates ? (
        <div id="log-dates" className={s.dates}>
          <DateRangePicker label="بازه‌ی تاریخ گزارش" value={draft} onChange={applyRange} />
        </div>
      ) : null}
      <DataTable
        label="گزارش فعالیت"
        columns={COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(e) => e.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        empty={{ title: 'موردی پیدا نشد', text: 'فیلترها را تغییر دهید.' }}
        toolbar={toolbar}
      />
    </section>
  );
}
