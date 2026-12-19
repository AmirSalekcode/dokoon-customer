import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { BlockDialog } from './BlockDialog';
import { customerBadge } from './CustomersPage';

type Profile = components['schemas']['AdminCustomerProfile'];

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** One customer (KAN-226): summary and recent orders, block/unblock. No gift credit (wallet undecided, D-198). */
export default function CustomerProfilePage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'error' | 'offline' | 'missing' } | { kind: 'ready'; c: Profile }
  >({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [blocking, setBlocking] = useState(false);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .GET('/admin/customers/{id}', { params: { path: { id } }, signal: ctl.signal })
      .then(
        ({ data }) => !ctl.signal.aborted && setState(data ? { kind: 'ready', c: data } : { kind: 'error' }),
        (e: unknown) => {
          if (ctl.signal.aborted) return;
          if (e instanceof ApiError && e.status === 404) setState({ kind: 'missing' });
          else setState({ kind: isOffline(e) ? 'offline' : 'error' });
        },
      );
    return () => ctl.abort();
  }, [id, attempt]);

  const back = (
    <a
      className={s.link}
      href={pathOf('customers')}
      onClick={(e) => {
        e.preventDefault();
        goUrl(pathOf('customers'));
      }}
    >
      بازگشت به مشتری‌ها
    </a>
  );
  if (state.kind === 'loading') return <LoadingState variant="list" />;
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>مشتری‌ای با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
        {back}
      </section>
    );
  if (state.kind !== 'ready')
    return (
      <ErrorState
        text={state.kind === 'offline' ? 'به اینترنت وصل نیستید. اتصال را بررسی کنید.' : undefined}
        onRetry={reload}
      />
    );

  const { c } = state;
  return (
    <section className={s.page}>
      {back}
      <div className={s.head}>
        <h2>{c.name}</h2>
        {customerBadge(c)}
        <Button variant={c.status === 'ACTIVE' ? 'danger' : 'primary'} onClick={() => setBlocking(true)}>
          {c.status === 'ACTIVE' ? 'مسدود کردن' : 'رفع مسدودی'}
        </Button>
      </div>
      <div className={s.panel}>
        <h3>خلاصه</h3>
        <dl className={s.kv}>
          <dt>موبایل</dt>
          <dd>
            <bdi dir="ltr">{c.phone}</bdi>
          </dd>
          <dt>شهر</dt>
          <dd>{c.cityName}</dd>
          <dt>تعداد سفارش</dt>
          <dd>{formatNumber(c.orders)}</dd>
          <dt>مجموع خرید</dt>
          <dd>{formatMoney(c.totalSpent)}</dd>
        </dl>
        <p className={s.note}>شماره‌ی موبایل همیشه پوشانده نمایش داده می‌شود.</p>
        <h3>سفارش‌های اخیر</h3>
        {c.recentOrders.length ? (
          <ul className={s.list} aria-label="سفارش‌های اخیر">
            {c.recentOrders.map((o) => (
              <li key={o.id}>
                <strong>#{toFaDigits(o.number)}</strong> · {o.restaurantName} · {o.statusLabel} ·{' '}
                {formatMoney(o.total)} · {when.format(Date.parse(o.createdAt))}
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.note}>سفارشی ثبت نشده است.</p>
        )}
      </div>
      {blocking ? (
        <BlockDialog
          customer={c}
          onClose={() => setBlocking(false)}
          onDone={() => {
            setBlocking(false);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
