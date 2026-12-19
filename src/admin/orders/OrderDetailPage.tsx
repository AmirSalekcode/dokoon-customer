import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, toFaDigits } from '@/lib/format';
import { alertHref } from '../dashboard/alertLink';
import { adminApi, useAdminSession } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { AssignCourierDialog } from './AssignCourierDialog';
import { CallLog } from './CallLog';
import { SETTLEMENT_TEXT, settlement, timelineRows, type OrderDetail } from './detail';
import { deliveryMethod, METHOD_LABEL } from './method';
import { ORDER_STATUS_LABEL } from './orderFilters';
import s from './OrderDetailPage.module.css';

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const PAY_STATE = {
  PAID: 'پرداخت‌شده',
  CASH: 'نقدی (هنگام تحویل)',
  UNKNOWN: 'نتیجه‌ی درگاه نامشخص',
  FAILED: 'ناموفق',
  REFUNDED: 'بازگردانده‌شده',
} as const;

type State =
  { kind: 'loading' } | { kind: 'error' | 'offline' | 'missing' } | { kind: 'ready'; o: OrderDetail };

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

/** «جزئیات سفارش» (KAN-219): timeline per delivery method, payment, server money, courier, cancel, call log. */
export default function OrderDetailPage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const role = useAdminSession((st) => st.me?.role ?? 'city');
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<'cancel' | 'courier' | null>(null);
  const reload = useCallback(() => {
    setDialog(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .GET('/admin/orders/{id}', { params: { path: { id } }, signal: ctl.signal })
      .then(
        ({ data }) => {
          if (ctl.signal.aborted) return;
          setState(data ? { kind: 'ready', o: data } : { kind: 'error' });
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
      href={pathOf('orders')}
      onClick={(e) => {
        e.preventDefault();
        goUrl(pathOf('orders'));
      }}
    >
      بازگشت به سفارش‌ها
    </a>
  );
  if (state.kind === 'loading') return <LoadingState variant="list" />;
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>سفارشی با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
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

  const o = state.o;
  const method = deliveryMethod(o);
  const m = o.money;
  const net = settlement(m);
  const paymentsHref = alertHref('pays', undefined, role);
  const row = (label: string, v: number) => [label, formatMoney(v)] as const;

  return (
    <section className={s.page}>
      {back}
      <div className={s.head}>
        <h2>سفارش #{toFaDigits(o.number)}</h2>
        <Badge text={ORDER_STATUS_LABEL[o.status]} tone="ink" />
        <Badge text={METHOD_LABEL[method]} tone="amber" />
        {o.canCancel ? (
          <Button variant="danger" onClick={() => setDialog('cancel')}>
            لغو سفارش
          </Button>
        ) : null}
      </div>

      <div className={s.grid}>
        <section className={s.card} aria-labelledby="tl-h">
          <h3 id="tl-h">مراحل سفارش</h3>
          <ol className={s.steps}>
            {timelineRows(o).map((r) => (
              <li
                key={r.step}
                className={[
                  s.step,
                  r.entry ? '' : s.todo,
                  r.step === 'CANCELLED' || r.step === 'REFUSED' ? s.bad : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <b>{r.label}</b>
                {r.entry ? (
                  <span className={s.small}>
                    {r.entry.actor.name} · {when.format(Date.parse(r.entry.at))}
                  </span>
                ) : (
                  <span className={s.small}>هنوز انجام نشده</span>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className={s.card} aria-labelledby="info-h">
          <h3 id="info-h">اطلاعات</h3>
          <Kv
            rows={[
              ['رستوران', o.restaurant.name],
              ['شماره‌ی مشتری', <bdi dir="ltr">{o.customerPhone}</bdi>],
              ['زمان ثبت', when.format(Date.parse(o.createdAt))],
              ['روش تحویل', METHOD_LABEL[method]],
            ]}
          />
          <h3>پرداخت</h3>
          <Kv
            rows={[
              ['وضعیت', PAY_STATE[o.payment.state]],
              ['روش', o.payMethod === 'CASH' ? 'نقدی' : 'آنلاین'],
              [
                'پرداخت',
                o.payment.paymentId ? (
                  paymentsHref ? (
                    <a
                      href={paymentsHref}
                      onClick={(e) => {
                        e.preventDefault();
                        goUrl(paymentsHref);
                      }}
                    >
                      <bdi dir="ltr">{o.payment.paymentId}</bdi>
                    </a>
                  ) : (
                    <bdi dir="ltr">{o.payment.paymentId}</bdi>
                  )
                ) : (
                  '—'
                ),
              ],
            ]}
          />
        </section>

        <section className={s.card} aria-labelledby="money-h">
          <h3 id="money-h">مبالغ (مقدار ثبت‌شده در سفارش)</h3>
          <Kv
            rows={[
              row('جمع اقلام', m.itemsTotal),
              row('تخفیف رستوران', m.restaurantDiscount),
              row('هزینه‌ی ارسال', m.deliveryFee),
              row('جمع کل سفارش', m.grossTotal),
              [
                `کمیسیون (${toFaDigits(m.commissionRate)}٪ از کل سفارش با هزینه‌ی ارسال)`,
                formatMoney(m.commission),
              ],
              row('تخفیف دکون', m.dokoonDiscount),
              row('مبلغ پرداختی مشتری', m.customerPays),
              row('کارمزد پیک دکون', m.dokoonCourierFee),
              row('سهم رستوران', m.restaurantShare),
              row('نقد در دست رستوران', m.cashHeldByRestaurant),
            ]}
          />
          <p className={s.net} data-testid="settlement">
            {SETTLEMENT_TEXT[net.kind]}
            {net.kind === 'even' ? '' : `: ${formatMoney(net.amount)}`}
          </p>
        </section>

        {method !== 'PICKUP' ? (
          <section className={s.card} aria-labelledby="cour-h">
            <h3 id="cour-h">پیک</h3>
            {method === 'RESTAURANT' ? (
              <p className={s.small}>ارسال با پیک خود رستوران است.</p>
            ) : o.courier ? (
              <Kv
                rows={[
                  ['نام', o.courier.name],
                  ['موبایل', <bdi dir="ltr">{o.courier.phone}</bdi>],
                ]}
              />
            ) : (
              <p className={s.small}>هنوز پیکی تعیین نشده است.</p>
            )}
            {method === 'DOKOON' && o.canAssignCourier ? (
              <div className={s.actions}>
                <Button variant="secondary" onClick={() => setDialog('courier')}>
                  {o.courier ? 'تغییر پیک' : 'تعیین پیک'}
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}

        <CallLog orderId={o.id} entries={o.callLog} onAdded={reload} />
      </div>

      {dialog === 'cancel' && o.canCancel ? (
        <RiskyActionDialog
          title={`لغو سفارش ${toFaDigits(o.number)}`}
          text={o.cancelConsequence ?? undefined}
          changes={[
            { label: 'وضعیت', before: ORDER_STATUS_LABEL[o.status], after: ORDER_STATUS_LABEL.CANCELLED },
          ]}
          confirmLabel="لغو سفارش"
          successMessage="سفارش لغو شد."
          submit={(confirm, key) =>
            adminApi().POST('/admin/orders/{id}/cancel', {
              params: { path: { id: o.id }, header: { 'Idempotency-Key': key } },
              body: confirm,
            })
          }
          onDone={reload}
          onClose={() => setDialog(null)}
          onReload={reload}
        />
      ) : null}
      {dialog === 'courier' && method === 'DOKOON' ? (
        <AssignCourierDialog
          orderId={o.id}
          current={o.courier?.id ?? null}
          onDone={reload}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </section>
  );
}
