import { api } from '@/api/client';
import { businessError } from '@/api/businessError';
import type { NoCourierOption } from '@/api/types';
import { useApi } from '@/api/useApi';
import { Button } from '@/components/base/Button';
import { ContactRow } from '@/components/library/ContactRow';
import { ErrorState } from '@/components/library/ErrorState';
import { InfoList } from '@/components/library/InfoList';
import { LoadingState } from '@/components/library/LoadingState';
import { NoCourierCard } from '@/features/noCourier.card';
import { PickupPlace } from '@/components/library/PickupPlace';
import { PriceSummary } from '@/components/library/PriceSummary';
import { StepBar } from '@/components/library/StepBar';
import { TopBar } from '@/components/library/TopBar';
import { summaryRows } from '@/features/checkout';
import {
  ACTIVE_STATUSES as ACTIVE,
  canAskSupportToCancel,
  etaLine,
  isLastStage,
  orderContacts,
  orderMethodTitle,
  payText,
  stageSteps,
  statusText,
  SUPPORT_CANCEL,
  type OrderLineVM,
} from '@/features/orderStatus';
import { isSearching, SEARCHING_TEXT, type ChoiceOutcome } from '@/features/noCourier';
import { useOrder } from '@/features/orders';
import { formatMoney, formatPhone, toFaDigits } from '@/lib/format';
import { CANCEL_TICKET } from '@/lib/support';
import { useNav } from '@/nav/nav';
import type { ScreenProps } from '../registry';
import s from './order.module.css';

/** Order tracking (screen-specs §4 track). Live status by polling; live courier map is out of scope. */
export function TrackScreen({ route }: ScreenProps) {
  const orderId = route.params.orderId ?? '';
  const { back, push } = useNav.getState();
  const { order: o, error, reload } = useOrder(orderId, route.key);
  const restaurantId = o?.restaurant?.id ?? '';
  const rest = useApi(
    async () => {
      if (!restaurantId) return null;
      const { data } = await api.GET('/restaurants/{id}', { params: { path: { id: restaurantId } } });
      return data ?? null;
    },
    [restaurantId],
    { fullPageErrors: false },
  );

  const submitChoice = async (choice: NoCourierOption, key: string): Promise<ChoiceOutcome> => {
    const { error: err } = await api.POST('/orders/{id}/no-courier-choice', {
      params: { path: { id: orderId }, header: { 'Idempotency-Key': key } },
      body: { choice },
    });
    if (err === undefined) return { ok: true };
    const e = businessError(err);
    return { ok: false, code: e?.code, message: e?.message };
  };

  const body = () => {
    if (!o) return error ? <ErrorState onRetry={reload} /> : <LoadingState variant="list" />;
    const pickup = o.fulfillmentType === 'PICKUP';
    const active = ACTIVE.has(o.status ?? '');
    const lines = (o.lines ?? []) as unknown as OrderLineVM[];
    const { restaurantPhone, courier } = orderContacts(
      o,
      rest.status === 'success' ? rest.data?.phone : undefined,
    );
    return (
      <div className={s.body}>
        <div className={s.head}>
          <small>سفارش {toFaDigits(o.number ?? '')}</small>
          <h1>{o.restaurant?.name}</h1>
        </div>
        <p className={[s.status, !active && s.off].filter(Boolean).join(' ')} role="status">
          {statusText(o)}
        </p>
        {active ? <StepBar steps={stageSteps(o)} /> : null}
        {isSearching(o) ? <p className={s.eta}>{SEARCHING_TEXT}</p> : null}
        <NoCourierCard order={o} submit={submitChoice} onChanged={reload} />
        {active && !isLastStage(o) && o.etaMin != null && o.etaMax != null ? (
          <p className={s.eta}>{etaLine(o, toFaDigits, o.etaMin, o.etaMax)}</p>
        ) : null}

        <section aria-label="تماس" className={s.stack}>
          {restaurantPhone ? (
            <ContactRow title="رستوران" sub={toFaDigits(restaurantPhone)} href={`tel:${restaurantPhone}`} />
          ) : null}
          {courier ? (
            <ContactRow
              title={`پیک: ${courier.name}`}
              sub={formatPhone(courier.phone)}
              art="dk-mix"
              href={`tel:${courier.phone}`}
            />
          ) : null}
        </section>

        {pickup && o.pickup?.address ? (
          <section aria-label="محل تحویل" className={s.stack}>
            <PickupPlace address={o.pickup.address} location={o.pickup.location} />
          </section>
        ) : null}

        <section aria-label="جزئیات سفارش">
          <InfoList
            rows={[
              { label: 'روش تحویل', value: orderMethodTitle(o) },
              ...(pickup ? [] : [{ label: 'آدرس تحویل', value: o.address?.fullText ?? '—' }]),
              { label: 'روش پرداخت', value: payText(o.payMethod, o.paymentStatus, o.fulfillmentType) },
              ...(o.note ? [{ label: 'یادداشت', value: o.note }] : []),
            ]}
          />
        </section>

        <section aria-label="اقلام سفارش" className={s.stack}>
          <ul className={s.lines}>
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
              fulfillmentType: o.fulfillmentType,
            })}
            totalLabel="مبلغ کل"
            totalValue={formatMoney(o.totals?.total ?? 0)}
          />
        </section>

        <div className={s.acts}>
          {o.canRate ? (
            <Button size="lg" block onClick={() => push('rateorder', { orderId })}>
              امتیاز به سفارش
            </Button>
          ) : null}
          {o.canCancel ? (
            <Button size="lg" block variant="danger" onClick={() => push('cancel', { orderId })}>
              لغو سفارش
            </Button>
          ) : null}
          {canAskSupportToCancel(o) ? (
            <>
              <p className={s.eta}>{SUPPORT_CANCEL.hint}</p>
              <Button
                size="lg"
                block
                variant="danger"
                onClick={() =>
                  push('newticket', { orderId, orderNumber: o.number ?? '', topic: CANCEL_TICKET.topic })
                }
              >
                {SUPPORT_CANCEL.label}
              </Button>
            </>
          ) : null}
          <Button
            size="lg"
            block
            variant="secondary"
            onClick={() => push('newticket', { orderId, orderNumber: o.number ?? '' })}
          >
            مشکل این سفارش
          </Button>
          {/* Support for this order (KAN-267): urgent call while the server allows it + a ticket with this order. */}
          <Button size="lg" block variant="ghost" icon="phone" onClick={() => push('support', { orderId })}>
            پشتیبانی این سفارش
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className={s.page}>
      <TopBar title="پیگیری سفارش" onBack={() => back()} />
      {body()}
    </div>
  );
}
