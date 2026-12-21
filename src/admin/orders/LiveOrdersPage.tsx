import { useEffect, useState } from 'react';
import { Badge } from '@/components/library/Badge';
import { FilterChip } from '@/components/library/FilterChip';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, toFaDigits } from '@/lib/format';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import s from './LiveOrdersPage.module.css';
import { POLL_MS } from './liveFeed';
import { deliveryMethod, METHOD_LABEL } from './method';
import { OrderLink } from './OrderLink';
import {
  ACTION_LABEL,
  CAUSE_LABEL,
  elapsedMinutes,
  OWNER_LABEL,
  sortLive,
  statusLabel,
  stuckState,
  type LiveOrder,
  type OrderLimits,
} from './stuck';
import { useLiveOrders, type LiveState } from './useLiveOrders';

const FILTERS = [
  { value: '', label: 'همه' },
  { value: 'stuck', label: 'گیرکرده' },
  { value: 'gw', label: 'پرداخت نامشخص' },
  { value: 'rest', label: 'منتظر رستوران' },
  { value: 'cour', label: 'بدون پیک' },
  { value: 'rdel', label: 'تأخیر پیک رستوران' },
  { value: 'cust', label: 'مشتری در دسترس نیست' },
] as const;
const KNOWN = new Set<string>(FILTERS.map((f) => f.value));

/** The server's clock, moving every 30 s from the moment the list arrived (the admin's own clock is never trusted). */
function useNow(state: LiveState) {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return state.status === 'ready' ? state.serverMs + Math.max(0, clock - state.receivedAt) : clock;
}

function Card({ order, limits, now }: { order: LiveOrder; limits: OrderLimits; now: number }) {
  const stuck = stuckState(order, limits, now);
  const method = deliveryMethod(order);
  const link = (label: string, cls: string) => (
    <OrderLink id={order.id} className={cls} label={`${label}، سفارش ${toFaDigits(order.number)}`}>
      {label}
    </OrderLink>
  );
  return (
    <li className={[s.card, stuck ? s.stuck : ''].join(' ')}>
      <div className={s.head}>
        <span className={s.num}>#{toFaDigits(order.number)}</span>
        <Badge text={METHOD_LABEL[method]} tone="ink" />
      </div>
      <div>{order.restaurant.name}</div>
      <div className={s.row}>
        <span>{statusLabel(order)}</span>
        <span className={s.muted}>{toFaDigits(elapsedMinutes(order, now))} دقیقه در این مرحله</span>
      </div>
      <div className={s.muted}>{formatMoney(order.total)}</div>
      {stuck ? (
        <div className={s.why}>
          <b>{CAUSE_LABEL[stuck.cause]}</b>
          <span>مسئول: {OWNER_LABEL[stuck.owner]}</span>
          {stuck.byDispatch ? (
            <span>
              جست‌وجوی موجی پایان یافت؛ {toFaDigits(stuck.elapsedMin)} دقیقه در این مرحله.
              {order.dispatch?.customerChoice === 'WAIT' ? ' مشتری منتظر ماند.' : ''}
              {order.dispatch?.restaurantFault ? ' (نجات سفارش پیک رستوران)' : ''}
            </span>
          ) : (
            <span>
              {toFaDigits(stuck.elapsedMin)} دقیقه از سقف {toFaDigits(stuck.limitMin)} دقیقه
            </span>
          )}
          <span>تعداد تلاش: {toFaDigits(stuck.attempts)}</span>
          {link(ACTION_LABEL[stuck.action], s.act)}
        </div>
      ) : (
        link('جزئیات', s.open)
      )}
    </li>
  );
}

/** «سفارش‌های زنده» (KAN-217): orders in progress, stuck ones first with cause, owner, time vs limit and next step. */
export default function LiveOrdersPage() {
  const { state, connected, retry } = useLiveOrders();
  const raw = useAdminRouter((st) => st.query.get('live')) ?? '';
  const filter = KNOWN.has(raw) ? raw : '';
  const now = useNow(state);

  let body;
  if (state.status === 'loading') body = <LoadingState variant="list" />;
  else if (state.status !== 'ready')
    body = (
      <ErrorState
        title={state.status === 'offline' ? 'اینترنت قطع است' : undefined}
        text={state.status === 'offline' ? 'اتصال را بررسی کنید و دوباره تلاش کنید.' : undefined}
        onRetry={retry}
      />
    );
  else {
    const sorted = sortLive(state.items, state.limits, now);
    const shown = sorted.filter((o) => {
      if (!filter) return true;
      const st = stuckState(o, state.limits, now);
      return filter === 'stuck' ? !!st : st?.cause === filter;
    });
    body =
      shown.length === 0 ? (
        <EmptyState title="سفارشی پیدا نشد" text="الان سفارشی با این فیلتر در جریان نیست." />
      ) : (
        <ul className={s.list} aria-label="سفارش‌های در جریان">
          {shown.map((o) => (
            <Card key={o.id} order={o} limits={state.limits} now={now} />
          ))}
        </ul>
      );
  }

  const limits = state.status === 'ready' ? state.limits : null;
  return (
    <section className={s.page}>
      <p className={s.sub}>سفارش‌های در جریان. موارد گیرکرده بالا هستند و علت و مسئول هرکدام نوشته شده.</p>
      <div className={s.bar} role="group" aria-label="فیلتر سفارش‌ها">
        {FILTERS.map((f) => (
          <FilterChip
            key={f.value || 'all'}
            label={f.label}
            selected={filter === f.value}
            onPick={() => goUrl(pathOf('live', { live: f.value || undefined }))}
          />
        ))}
        <span className={s.conn} role="status">
          {connected ? 'زنده' : `اتصال زنده قطع است؛ هر ${toFaDigits(POLL_MS / 1000)} ثانیه به‌روز می‌شود`}
        </span>
      </div>
      {body}
      {limits ? (
        <p className={s.note}>
          سقف زمان: پرداخت نامشخص {toFaDigits(limits.paymentUnknownMin)} دقیقه · پاسخ رستوران{' '}
          {toFaDigits(limits.restaurantMin)} دقیقه · پیدا شدن پیک {toFaDigits(limits.courierMin)} دقیقه ·
          انتظار مشتری {toFaDigits(limits.customerMin)} دقیقه.
        </p>
      ) : null}
    </section>
  );
}
