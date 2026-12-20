import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatNumber, toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf } from '../router/router';
import { ROLE_LABEL, searchText, TICKET_STATUS } from '../validation/ticket';
import m from './support.module.css';

type Page = components['schemas']['AdminTicketPage'];
type Reasons = components['schemas']['AdminTicketReasons']['reasons'];
type Role = keyof typeof ROLE_LABEL;
const PAGE_SIZE = 20;
const dateFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * «تیکت‌ها و شکایت‌ها» (KAN-234, D-206/D-212): one inbox for customers, restaurants and couriers. The server
 * sorts (tickets about an active order first), filters and scopes by city; the panel sends role, status,
 * reason and the search text and shows what comes back.
 */
export default function TicketsPage() {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [role, setRole] = useState<'' | Role>('');
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [reasons, setReasons] = useState<Reasons>({});
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/support/reasons')
      .then(
        ({ data: r }) => live && r && setReasons(r.reasons),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, []);
  const term = searchText(q);
  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/support/tickets', {
        params: {
          query: {
            ...cityQuery(me, cityId),
            ...(role ? { role } : {}),
            ...(status ? { status: status as 'SUBMITTED' } : {}),
            ...(reason ? { reasonCode: reason } : {}),
            ...(term ? { q: term } : {}),
            archived,
            page,
            pageSize: PAGE_SIZE,
          },
        },
      })
      .then(
        ({ data: r }) => {
          if (!live) return;
          setFailed(!r);
          if (r) setData(r);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [me, cityId, role, status, reason, term, archived, page, attempt]);

  if (failed) return <ErrorState onRetry={retry} />;
  if (!data) return <LoadingState variant="list" rows={4} />;
  const reasonList = role ? (reasons[role] ?? []) : Object.values(reasons).flat();
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };
  return (
    <section className={s.page}>
      <p className={s.sub}>مشکل سفارش‌ها، پاسخ و بازپرداخت. تیکت سفارش‌های در جریان بالای فهرست است.</p>
      <div className={m.filters}>
        <label>
          نقش
          <select
            value={role}
            onChange={(e) => {
              reset(setRole)(e.target.value as '' | Role);
              setReason('');
            }}
          >
            <option value="">همه</option>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          وضعیت
          <select value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
            <option value="">همه</option>
            {Object.entries(TICKET_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.text}
              </option>
            ))}
          </select>
        </label>
        <label>
          دلیل
          <select value={reason} onChange={(e) => reset(setReason)(e.target.value)}>
            <option value="">همه</option>
            {reasonList.map((r) => (
              <option key={`${r.code}`} value={r.code}>
                {r.label}
                {r.active ? '' : ' (غیرفعال)'}
              </option>
            ))}
          </select>
        </label>
        <TextField label="شماره‌ی تیکت یا سفارش" ltr value={q} onChange={reset(setQ)} maxLength={40} />
        <label>
          <input type="checkbox" checked={archived} onChange={(e) => reset(setArchived)(e.target.checked)} />{' '}
          بایگانی‌شده‌ها
        </label>
      </div>
      {data.items.length === 0 ? (
        <p className={m.empty}>تیکتی پیدا نشد.</p>
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="تیکت‌ها">
            <thead>
              <tr>
                <th>شماره</th>
                <th>نقش</th>
                <th>درخواست‌کننده</th>
                <th>دلیل</th>
                <th>سفارش</th>
                <th>وضعیت</th>
                <th>آخرین فعالیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => {
                const st = TICKET_STATUS[t.status];
                return (
                  <tr key={t.id}>
                    <td>
                      <bdi dir="ltr">{t.number}</bdi>
                    </td>
                    <td>{ROLE_LABEL[t.requesterRole]}</td>
                    <td>{t.requesterName}</td>
                    <td>{t.reasonLabel ?? t.reasonCode}</td>
                    <td>
                      {t.orderNumber ? toFaDigits(t.orderNumber) : '—'}{' '}
                      {t.priority === 'ACTIVE_ORDER' ? <Badge text="سفارش در جریان" tone="red" /> : null}
                    </td>
                    <td>
                      <Badge text={st.text} tone={st.tone} />
                    </td>
                    <td>{dateFmt.format(Date.parse(t.updatedAt ?? t.createdAt))}</td>
                    <td>
                      <Button
                        variant="ghost"
                        aria-label={`باز کردن تیکت ${t.number}`}
                        onClick={() => goUrl(pathOf('ticket', { id: t.id }))}
                      >
                        باز کردن
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className={m.pager}>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            قبلی
          </Button>
          <span>
            صفحه‌ی {formatNumber(page)} از {formatNumber(pages)}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            بعدی
          </Button>
        </div>
      ) : null}
    </section>
  );
}
