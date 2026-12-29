import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { Badge, type BadgeTone } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { FinalizeDialog } from '../finance/FinalizeDialog';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { courierBadge } from './CouriersPage';
import { expiryState, type ExpiryState } from './expiry';
import { CourierSuspendDialog } from './SuspendDialog';

type Profile = components['schemas']['AdminCourierProfile'];

const dateFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const BADGE: Record<Exclude<ExpiryState, 'none'>, { text: string; tone: BadgeTone }> = {
  ok: { text: 'معتبر', tone: 'ink' },
  soon: { text: 'رو به انقضا', tone: 'amber' },
  expired: { text: 'منقضی', tone: 'red' },
};

function Kv({ rows }: { rows: readonly (readonly [string, React.ReactNode])[] }) {
  return (
    <dl className={s.kv}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One courier (KAN-224): performance, money as sent, masked Sheba and documents with expiry badges. No live map. */
export default function CourierProfilePage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'error' | 'offline' | 'missing' } | { kind: 'ready'; c: Profile }
  >({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [suspending, setSuspending] = useState(false);
  const [closing, setClosing] = useState(false);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .GET('/admin/couriers/{id}', { params: { path: { id } }, signal: ctl.signal })
      .then(
        ({ data }) => {
          if (ctl.signal.aborted) return;
          setState(data ? { kind: 'ready', c: data } : { kind: 'error' });
        },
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
      href={pathOf('couriers')}
      onClick={(e) => {
        e.preventDefault();
        goUrl(pathOf('couriers'));
      }}
    >
      بازگشت به پیک‌ها
    </a>
  );
  if (state.kind === 'loading') return <LoadingState variant="list" />;
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>پیکی با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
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
        {courierBadge(c)}
        {c.cityId ? (
          <Button variant="secondary" onClick={() => setClosing(true)}>
            بستن تسویه
          </Button>
        ) : null}
        <Button variant={c.status === 'ACTIVE' ? 'danger' : 'primary'} onClick={() => setSuspending(true)}>
          {c.status === 'ACTIVE' ? 'تعلیق' : 'فعال‌سازی'}
        </Button>
      </div>
      <div className={s.panel}>
        <h3>اطلاعات و عملکرد</h3>
        <Kv
          rows={[
            ['موبایل', <bdi dir="ltr">{c.phone}</bdi>],
            ['شهر', c.cityName],
            ['امتیاز', c.rating == null ? '—' : toFaDigits(String(c.rating))],
            ['تحویل امروز', formatNumber(c.deliveriesToday)],
            ['درآمد دوره', formatMoney(c.earned)],
            ['نقد در دست پیک', formatMoney(c.cashInHand)],
            ['شماره‌ی شبا', c.shebaMasked ? <bdi dir="ltr">{c.shebaMasked}</bdi> : '—'],
          ]}
        />
        <p className={s.note}>شماره‌ی شبا و موبایل همیشه پوشانده نمایش داده می‌شود.</p>
        <h3>مدارک</h3>
        {c.documents.length ? (
          <ul className={s.list} aria-label="مدارک">
            {c.documents.map((d) => {
              const st = expiryState(d.expiresAt);
              return (
                <li key={d.key}>
                  <strong>{d.label}</strong>{' '}
                  {st === 'none' ? (
                    <span className={s.note}>بدون تاریخ انقضا</span>
                  ) : (
                    <>
                      <span className={s.note}>
                        تا {dateFmt.format(Date.parse(`${d.expiresAt}T12:00:00Z`))}
                      </span>{' '}
                      <Badge text={BADGE[st].text} tone={BADGE[st].tone} />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={s.note}>مدرکی ثبت نشده است.</p>
        )}
      </div>
      {closing && c.cityId ? (
        <FinalizeDialog
          target={{ kind: 'courier', id: c.id, cityId: c.cityId, name: c.name }}
          onClose={() => setClosing(false)}
        />
      ) : null}
      {suspending ? (
        <CourierSuspendDialog
          courier={c}
          onClose={() => setSuspending(false)}
          onDone={() => {
            setSuspending(false);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
