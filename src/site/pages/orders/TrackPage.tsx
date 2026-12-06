import { Button } from '@/components/base/Button';
import { ContactRow } from '@/components/library/ContactRow';
import { InfoList } from '@/components/library/InfoList';
import { PriceSummary } from '@/components/library/PriceSummary';
import { StepBar } from '@/components/library/StepBar';
import { summaryRows } from '@/features/checkoutModel';
import { ACTIVE_STATUSES, payText, STEP_LABELS, statusText, type OrderLineVM } from '@/features/orderStatus';
import { formatMoney, formatPhone, toFaDigits } from '@/lib/format';
import { unwrap } from '@/api/useApi';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { useLiveOrder } from '../../orders/useLiveOrder';
import { go, useRouter } from '../../router/router';
import s from './orders.module.css';

/** The restaurant's phone for the contact row; the page works without it. */
function useRestaurantPhone(restaurantId: string) {
  const q = useSiteQuery(
    () =>
      restaurantId
        ? unwrap(siteApi().GET('/restaurants/{id}', { params: { path: { id: restaurantId } } }))
        : Promise.resolve(null),
    [restaurantId],
  );
  return q.status === 'success' ? q.data?.phone : undefined;
}

/**
 * `/orders/:id` (KAN-155, screen-specs §4 track): the order's status from the server, followed live without
 * a reload; cancel and report go to their own pages. The live courier map is out of scope.
 */
export default function TrackPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const order = useLiveOrder(id);
  const phone = useRestaurantPhone(order.status === 'success' ? (order.data.restaurant?.id ?? '') : '');

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>پیگیری سفارش</h1>
      <AsyncView state={order} empty={{ title: 'سفارش پیدا نشد' }}>
        {(o) => {
          const step = o.step ?? 0;
          const active = ACTIVE_STATUSES.has(o.status ?? '');
          const lines = (o.lines ?? []) as unknown as OrderLineVM[];
          return (
            <div className={s.layout}>
              <div className={s.main}>
                <div className={s.head}>
                  <small>سفارش {toFaDigits(o.number ?? '')}</small>
                  <h2>{o.restaurant?.name}</h2>
                </div>
                <p className={[s.status, !active && s.off].filter(Boolean).join(' ')} role="status">
                  {statusText(o)}
                </p>
                {active ? (
                  <StepBar
                    steps={STEP_LABELS.map((label, i) => ({
                      label,
                      state: i < step || step === 4 ? 'done' : i === step ? 'cur' : 'todo',
                    }))}
                  />
                ) : null}
                {active && step < 4 && o.etaMin != null && o.etaMax != null ? (
                  <p className={s.eta}>
                    زمان تقریبی تحویل: {toFaDigits(o.etaMin)} تا {toFaDigits(o.etaMax)} دقیقه
                  </p>
                ) : null}
                <section aria-label="تماس" className={s.stack}>
                  {phone ? (
                    <ContactRow
                      nameFromContent
                      title={o.restaurant?.name ?? ''}
                      sub={toFaDigits(phone)}
                      href={`tel:${phone}`}
                    />
                  ) : null}
                  {o.courier?.phone && step >= 3 ? (
                    <ContactRow
                      nameFromContent
                      title={`پیک: ${o.courier.name ?? ''}`}
                      sub={formatPhone(o.courier.phone)}
                      art="dk-mix"
                      href={`tel:${o.courier.phone}`}
                    />
                  ) : null}
                </section>
                <div className={s.acts}>
                  {o.canRate ? (
                    <Button size="lg" block onClick={() => go('rateorder', { id })}>
                      امتیاز به سفارش
                    </Button>
                  ) : null}
                  {o.canCancel ? (
                    <Button size="lg" block variant="danger" onClick={() => go('cancel', { id })}>
                      لغو سفارش
                    </Button>
                  ) : null}
                  <Button size="lg" block variant="secondary" onClick={() => go('report', { id })}>
                    گزارش مشکل
                  </Button>
                  <Button size="lg" block variant="secondary" onClick={() => go('support')}>
                    پشتیبانی
                  </Button>
                </div>
              </div>
              <aside className={s.side} aria-label="جزئیات سفارش">
                <InfoList
                  rows={[
                    { label: 'آدرس تحویل', value: o.address?.fullText ?? '—' },
                    { label: 'روش پرداخت', value: payText(o.payMethod, o.paymentStatus) },
                    ...(o.note ? [{ label: 'یادداشت', value: o.note }] : []),
                  ]}
                />
                <ul className={s.lines} aria-label="اقلام سفارش">
                  {lines.map((l, i) => (
                    <li key={`${l.foodId}-${i}`}>
                      <span>
                        {toFaDigits(l.qty ?? 1)}× {l.title}
                      </span>
                      <span>{formatMoney(l.total ?? (l.unitPrice ?? 0) * (l.qty ?? 1))}</span>
                    </li>
                  ))}
                </ul>
                <PriceSummary
                  rows={summaryRows({
                    itemsTotal: o.totals?.items,
                    deliveryFee: o.totals?.fee,
                    discount: o.totals?.discount,
                  })}
                  totalLabel="مبلغ کل"
                  totalValue={formatMoney(o.totals?.total ?? 0)}
                />
              </aside>
            </div>
          );
        }}
      </AsyncView>
    </PageContainer>
  );
}
