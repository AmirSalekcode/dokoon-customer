import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, normalizeDigits, toFaDigits } from '@/lib/format';
import s from './DataTable.module.css';
import { MAX_SEARCH, nextSort, PAGE_SIZES, type ListQuery } from './listQuery';
import { useCardMode, type ListStatus } from './useList';

export interface Column<Row> {
  key: string;
  label: string;
  /** How the value shows. Default 'text' (Persian digits); 'raw' keeps it as is (emails, codes) left-to-right. */
  format?: 'text' | 'raw' | 'number' | 'money' | 'datetime';
  /** Custom cell: return text or elements, never an HTML string (it would show as text anyway). */
  render?: (row: Row) => ReactNode;
  /** On a card (<768): the card title, a «label: value» line, or left out. */
  mobile: 'primary' | 'secondary' | 'hidden';
  sortable?: boolean;
  /** Numbers and money: aligned to the end, tabular digits. */
  numeric?: boolean;
}
export interface ListFilter {
  key: string;
  label: string;
  options: readonly { value: string; label: string }[];
}

export interface DataTableProps<Row> {
  /** Accessible name of the list (usually the page title). */
  label: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  total: number;
  status: ListStatus;
  rowKey: (row: Row) => string;
  query: ListQuery;
  onQuery: (patch: Partial<ListQuery>, mode?: 'push' | 'replace') => void;
  onRetry: () => void;
  empty: { title: string; text?: string };
  /** Shows the search box with this placeholder. */
  searchPlaceholder?: string;
  filters?: readonly ListFilter[];
  /** Extra controls in the list bar (selects, a date range, «خروجی اکسل»). */
  toolbar?: ReactNode;
  /** Row actions (buttons/links), last column or the foot of a card. */
  actions?: (row: Row) => ReactNode;
}

const dateTime = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** The cell of one column: always text or React elements, so user text can never become markup. */
export function cellOf<Row>(col: Column<Row>, row: Row): ReactNode {
  if (col.render) return col.render(row);
  const v = (row as Record<string, unknown>)[col.key];
  if (v === null || v === undefined || v === '') return '—';
  switch (col.format) {
    case 'raw':
      return <bdi dir="ltr">{String(v)}</bdi>;
    case 'number':
      return typeof v === 'number' ? formatNumber(v) : toFaDigits(String(v));
    case 'money':
      return typeof v === 'number' ? formatMoney(v) : toFaDigits(String(v));
    case 'datetime': {
      const t = Date.parse(String(v));
      return Number.isNaN(t) ? '—' : dateTime.format(t);
    }
    default:
      return toFaDigits(String(v));
  }
}

function SearchBox({
  q,
  placeholder,
  onSearch,
}: {
  q: string;
  placeholder: string;
  onSearch: (q: string) => void;
}) {
  const [draft, setDraft] = useState(q);
  const [seen, setSeen] = useState(q);
  // The URL changed on its own («back»): show its search text.
  if (q !== seen) {
    setSeen(q);
    if (normalizeDigits(draft).trim() !== q) setDraft(q);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className={s.search}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" />
      </svg>
      <input
        type="search"
        value={draft}
        maxLength={MAX_SEARCH}
        placeholder={placeholder}
        aria-label="جست‌وجو"
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onSearch(normalizeDigits(v).trim()), 300);
        }}
      />
    </label>
  );
}

const SORT_LABEL = { asc: 'صعودی', desc: 'نزولی' } as const;

/**
 * One table for every admin list (KAN-212): columns as data, server paging/sort/filters kept in the URL by
 * the caller (`useListQuery`), loading / empty / error / offline states, and cards below 768px.
 */
export function DataTable<Row>(props: DataTableProps<Row>) {
  const { label, columns, rows, total, status, rowKey, query, onQuery, onRetry, empty, actions } = props;
  const cards = useCardMode();
  const pages = Math.max(1, Math.ceil(total / query.size));
  const sortable = columns.filter((c) => c.sortable);

  let body: ReactNode;
  if (status === 'loading') body = <LoadingState variant="list" rows={6} />;
  else if (status === 'offline')
    body = (
      <ErrorState
        title="اتصال اینترنت برقرار نیست"
        text="اتصال را بررسی کنید و دوباره تلاش کنید."
        onRetry={onRetry}
      />
    );
  else if (status === 'error') body = <ErrorState onRetry={onRetry} />;
  else if (rows.length === 0) body = <EmptyState title={empty.title} text={empty.text} level={2} />;
  else if (cards)
    body = (
      <ul className={s.cards} aria-label={label}>
        {rows.map((row) => (
          <li key={rowKey(row)} className={s.card}>
            <div className={s.cardHead}>
              {columns
                .filter((c) => c.mobile === 'primary')
                .map((c) => (
                  <span key={c.key}>{cellOf(c, row)}</span>
                ))}
            </div>
            <dl className={s.dl}>
              {columns
                .filter((c) => c.mobile === 'secondary')
                .map((c) => (
                  <div key={c.key}>
                    <dt>{c.label}</dt>
                    <dd className={c.numeric ? s.num : undefined}>{cellOf(c, row)}</dd>
                  </div>
                ))}
            </dl>
            {actions ? <div className={s.act}>{actions(row)}</div> : null}
          </li>
        ))}
      </ul>
    );
  else
    body = (
      <div className={s.tw}>
        <table className={s.tbl}>
          <caption className={s.sr}>{label}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const on = query.sort === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    className={c.numeric ? s.num : undefined}
                    aria-sort={on ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.sortable ? (
                      <button
                        type="button"
                        className={s.sort}
                        onClick={() => onQuery(nextSort(query, c.key))}
                      >
                        {c.label}
                        <svg viewBox="0 0 24 24" aria-hidden="true" data-dir={on ? query.dir : 'none'}>
                          <path d="M8 10l4-4 4 4M8 14l4 4 4-4" />
                        </svg>
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
              {actions ? (
                <th scope="col">
                  <span className={s.sr}>عملیات</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={c.numeric ? s.num : undefined}>
                    {cellOf(c, row)}
                  </td>
                ))}
                {actions ? <td className={s.act}>{actions(row)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <section className={s.wrap} aria-label={label} aria-busy={status === 'loading'}>
      {props.searchPlaceholder || props.filters?.length || props.toolbar || (cards && sortable.length) ? (
        <div className={s.bar}>
          {props.searchPlaceholder ? (
            <SearchBox
              q={query.q}
              placeholder={props.searchPlaceholder}
              onSearch={(q) => onQuery({ q }, 'replace')}
            />
          ) : null}
          {props.filters?.map((f) => (
            <div key={f.key} className={s.chips} role="group" aria-label={f.label}>
              {[{ value: '', label: 'همه' }, ...f.options].map((o) => {
                const on = (query.filters[f.key] ?? '') === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    className={s.chip}
                    aria-pressed={on}
                    onClick={() => onQuery({ filters: { ...query.filters, [f.key]: o.value } })}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          ))}
          {props.toolbar}
          {cards && sortable.length ? (
            <select
              className={s.sel}
              aria-label="مرتب‌سازی"
              value={query.sort ? `${query.sort}:${query.dir}` : ''}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(':');
                onQuery({ sort: sort || null, dir: dir === 'desc' ? 'desc' : 'asc' });
              }}
            >
              <option value="">ترتیب پیش‌فرض</option>
              {sortable.flatMap((c) =>
                (['asc', 'desc'] as const).map((d) => (
                  <option key={`${c.key}:${d}`} value={`${c.key}:${d}`}>
                    {`${c.label} (${SORT_LABEL[d]})`}
                  </option>
                )),
              )}
            </select>
          ) : null}
        </div>
      ) : null}

      {body}

      {status === 'ready' && total > 0 ? (
        <nav className={s.pager} aria-label="صفحه‌بندی">
          <span className={s.count}>{`${formatNumber(total)} مورد`}</span>
          <select
            className={s.sel}
            aria-label="تعداد در هر صفحه"
            value={query.size}
            onChange={(e) => onQuery({ size: Number(e.target.value) })}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {`${formatNumber(n)} در صفحه`}
              </option>
            ))}
          </select>
          <span className={s.tsp} />
          <button
            type="button"
            className={s.pb}
            disabled={query.page <= 1}
            onClick={() => onQuery({ page: query.page - 1 })}
          >
            قبلی
          </button>
          <span aria-live="polite">{`صفحه‌ی ${formatNumber(query.page)} از ${formatNumber(pages)}`}</span>
          <button
            type="button"
            className={s.pb}
            disabled={query.page >= pages}
            onClick={() => onQuery({ page: query.page + 1 })}
          >
            بعدی
          </button>
        </nav>
      ) : null}
    </section>
  );
}
