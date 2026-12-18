import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import { useAdminSession } from '../auth/session';
import { goUrl } from '../router/router';
import { alertHref } from './alertLink';
import s from './DashboardPage.module.css';
import { useDashboard } from './useDashboard';

const toneClass = { bad: s.bad, warn: s.warn, info: s.info } as const;

/** Home screen after sign-in (KAN-216, prototype «داشبورد»): today's tiles, alerts, orders per hour, top restaurants. */
export default function DashboardPage() {
  const me = useAdminSession((st) => st.me);
  const { state, retry } = useDashboard();
  if (!me) return null;

  if (state.status === 'loading') return <LoadingState variant="list" rows={4} />;
  if (state.status !== 'ready')
    return state.status === 'offline' ? (
      <ErrorState
        title="اتصال اینترنت برقرار نیست"
        text="اتصال را بررسی کنید و دوباره تلاش کنید."
        onRetry={retry}
      />
    ) : (
      <ErrorState onRetry={retry} />
    );

  const { tiles, hourly, topRestaurants, alerts } = state.data;
  const peak = Math.max(1, ...hourly.map((h) => h.orders));
  const cards = [
    { label: 'سفارش‌های امروز', value: formatNumber(tiles.ordersToday) },
    { label: 'درآمد امروز', value: formatMoney(tiles.revenueToday) },
    {
      label: 'رستوران‌های آنلاین',
      value: `${formatNumber(tiles.restaurantsOnline)} از ${formatNumber(tiles.restaurantsTotal)}`,
    },
    {
      label: 'پیک‌های آنلاین',
      value: `${formatNumber(tiles.couriersOnline)} از ${formatNumber(tiles.couriersTotal)}`,
    },
  ];

  return (
    <section className={s.page} aria-label="داشبورد">
      <p className={s.hi}>سلام {me.name} عزیز</p>
      {state.stale ? (
        <p className={s.stale} role="status">
          به‌روزرسانی انجام نشد؛ اعداد زیر قدیمی است و دوباره تلاش می‌شود.
        </p>
      ) : null}

      <ul className={s.tiles} aria-label="آمار امروز">
        {cards.map((c) => (
          <li key={c.label} className={s.tile}>
            <small>{c.label}</small>
            <b>{c.value}</b>
          </li>
        ))}
      </ul>

      <section className={s.card} aria-labelledby="dash-alerts">
        <h2 id="dash-alerts" className={s.h}>
          هشدارهای عملیاتی
        </h2>
        {alerts.length === 0 ? (
          <p className={s.muted}>همه‌چیز عادی است.</p>
        ) : (
          <ul className={s.alerts}>
            {alerts.map((a) => {
              const href = alertHref(a.screen, a.filter, me.role);
              const body = (
                <>
                  <b>{toFaDigits(a.title)}</b>
                  <small>{toFaDigits(a.text)}</small>
                </>
              );
              return (
                <li key={a.code}>
                  {href ? (
                    <a
                      className={[s.alert, toneClass[a.tone]].join(' ')}
                      href={href}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        goUrl(href);
                      }}
                    >
                      {body}
                    </a>
                  ) : (
                    <div className={[s.alert, toneClass[a.tone]].join(' ')}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className={s.two}>
        <section className={s.card} aria-labelledby="dash-hours">
          <h2 id="dash-hours" className={s.h}>
            سفارش‌های امروز به تفکیک ساعت
          </h2>
          {hourly.length === 0 ? (
            <p className={s.muted}>هنوز سفارشی ثبت نشده است.</p>
          ) : (
            <ol className={s.bars}>
              {hourly.map((h) => (
                <li key={h.hour} className={s.bar}>
                  <span className={s.val}>{formatNumber(h.orders)}</span>
                  <i
                    className={h.orders === peak ? s.peak : undefined}
                    style={{ height: `${(h.orders / peak) * 100}%` }}
                    aria-hidden="true"
                  />
                  <small>
                    <span className={s.sr}>ساعت </span>
                    {formatNumber(h.hour)}
                  </small>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className={s.card} aria-labelledby="dash-top">
          <h2 id="dash-top" className={s.h}>
            برترین رستوران‌های امروز
          </h2>
          {topRestaurants.length === 0 ? (
            <p className={s.muted}>هنوز سفارشی ثبت نشده است.</p>
          ) : (
            <ol className={s.top}>
              {topRestaurants.map((r) => (
                <li key={r.id}>
                  <span>{r.name}</span>
                  <b>{formatNumber(r.orders)} سفارش</b>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  );
}
