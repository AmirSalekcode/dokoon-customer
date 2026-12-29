import { CANCEL_TICKET } from '@/lib/support';
import { useState } from 'react';
import { useCart } from '@/cart/cart';
import { businessError } from '@/api/businessError';
import type { NoCourierOption } from '@/api/types';
import { NoCourierCard } from '@/features/noCourier.card';
import { isSearching, SEARCHING_TEXT, type ChoiceOutcome } from '@/features/noCourier';
import { Button } from '@/components/base/Button';
import { ContactRow } from '@/components/library/ContactRow';
import { InfoList } from '@/components/library/InfoList';
import { PickupPlace } from '@/components/library/PickupPlace';
import { PriceSummary } from '@/components/library/PriceSummary';
import { StepBar } from '@/components/library/StepBar';
import { summaryRows } from '@/features/checkoutModel';
import {
  ACTIVE_STATUSES,
  canAskSupportToCancel,
  isLastStage,
  orderContacts,
  orderMethodTitle,
  payText,
  stageSteps,
  statusText,
  SUPPORT_CANCEL,
  type OrderLineVM,
} from '@/features/orderStatus';
import { Art } from '@/components/primitives/Art';
import { formatMoney, formatPhone, toFaDigits } from '@/lib/format';
import { unwrap } from '@/api/useApi';
import { siteApi } from '../../auth/session';
import { AsyncView } from '../../components/AsyncView/AsyncView';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { useSiteQuery } from '../../lib/useSiteQuery';
import { reorderToCart } from '../../orders/reorder';
import { useLiveOrder } from '../../orders/useLiveOrder';
import { SiteConfirm } from '../../overlay/SiteConfirm';
import { useOverlay } from '../../overlay/useOverlay';
import { closeOverlay, go, openOverlay, replace, useRouter } from '../../router/router';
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
 * `/orders/:id` (KAN-155, screen-specs §4 track; design parity KAN-188): a hero card with the server's
 * status and the restaurant's ETA, the step bar, contacts, «اطلاعات سفارش / غذاهای سفارش / هزینه‌ها» and the
 * actions, «سفارش مجدد» for a delivered order. Followed live without a reload; the live courier map is out
 * of scope.
 */
export default function TrackPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const order = useLiveOrder(id);
  const phone = useRestaurantPhone(order.status === 'success' ? (order.data.restaurant?.id ?? '') : '');
  const { overlay } = useOverlay();
  const [busy, setBusy] = useState(false);

  const submitChoice = async (choice: NoCourierOption, key: string): Promise<ChoiceOutcome> => {
    const { error: err } = await siteApi().POST('/orders/{id}/no-courier-choice', {
      params: { path: { id }, header: { 'Idempotency-Key': key } },
      body: { choice },
    });
    if (err === undefined) return { ok: true };
    const e = businessError(err);
    return { ok: false, code: e?.code, message: e?.message };
  };

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>پیگیری سفارش</h1>
      <AsyncView loading="detail" state={order} empty={{ title: 'سفارش پیدا نشد' }}>
        {(o) => {
          const pickup = o.fulfillmentType === 'PICKUP';
          const contacts = orderContacts(o, phone);
          const active = ACTIVE_STATUSES.has(o.status ?? '');
          const delivered = o.status === 'DELIVERED';
          const lines = (o.lines ?? []) as unknown as OrderLineVM[];
          const restaurant = { id: o.restaurant?.id ?? '', name: o.restaurant?.name ?? '' };
          const showEta = active && !isLastStage(o) && o.etaMin != null && o.etaMax != null;
          const runReorder = async (fromDialog: boolean) => {
            setBusy(true);
            const ok = await reorderToCart(id, restaurant);
            setBusy(false);
            // From the dialog the cart replaces the dialog's history entry, so back returns to the order.
            if (ok) (fromDialog ? replace : go)('cart');
            else if (fromDialog) closeOverlay();
          };
          const onReorder = () => {
            const cart = useCart.getState();
            if (cart.lines.length > 0 && cart.restaurant?.id !== restaurant.id) openOverlay('dlg', 'reorder');
            else void runReorder(false);
          };
          return (
            <div className={s.layout}>
              <div className={s.main}>
                <div className={[s.hero, !active && !delivered && s.off].filter(Boolean).join(' ')}>
                  <Art src={o.restaurant?.coverUrl} name={o.restaurant?.name} className={s.heroArt} />
                  <h2 className={s.heroTitle}>
                    <span role="status">{statusText(o)}</span>
                  </h2>
                  <p className={s.heroSub}>
                    {o.restaurant?.name} · سفارش {toFaDigits(o.number ?? '')}
                  </p>
                  {showEta ? (
                    <div className={s.eta}>
                      <small>{pickup ? 'زمان تقریبی آماده شدن' : 'زمان تقریبی تحویل'}</small>
                      <b>
                        {toFaDigits(o.etaMin!)} تا {toFaDigits(o.etaMax!)} دقیقه
                      </b>
                    </div>
                  ) : null}
                </div>
                {active ? <StepBar steps={stageSteps(o)} /> : null}
                {isSearching(o) ? <p className={s.heroSub}>{SEARCHING_TEXT}</p> : null}
                <NoCourierCard order={o} submit={submitChoice} onChanged={order.reload} />
                <section aria-label="تماس" className={s.stack}>
                  {contacts.restaurantPhone ? (
                    <ContactRow
                      nameFromContent
                      title="رستوران"
                      sub={toFaDigits(contacts.restaurantPhone)}
                      href={`tel:${contacts.restaurantPhone}`}
                    />
                  ) : null}
                  {contacts.courier ? (
                    <ContactRow
                      nameFromContent
                      title={`پیک: ${contacts.courier.name}`}
                      sub={formatPhone(contacts.courier.phone)}
                      art="dk-mix"
                      href={`tel:${contacts.courier.phone}`}
                    />
                  ) : null}
                </section>
                {pickup && o.pickup?.address ? (
                  <section aria-label="محل تحویل" className={s.stack}>
                    <PickupPlace address={o.pickup.address} location={o.pickup.location} />
                  </section>
                ) : null}
                <div className={s.acts}>
                  {delivered ? (
                    <Button size="lg" block disabled={busy} onClick={onReorder}>
                      سفارش مجدد
                    </Button>
                  ) : null}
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
                  {canAskSupportToCancel(o) ? (
                    <>
                      <p className={s.heroSub}>{SUPPORT_CANCEL.hint}</p>
                      <Button
                        size="lg"
                        block
                        variant="danger"
                        onClick={() => go('newticket', {}, { order: id, topic: CANCEL_TICKET.topic })}
                      >
                        {SUPPORT_CANCEL.label}
                      </Button>
                    </>
                  ) : null}
                  <Button
                    size="lg"
                    block
                    variant="secondary"
                    onClick={() => go('newticket', {}, { order: id })}
                  >
                    مشکل این سفارش
                  </Button>
                  <Button
                    size="lg"
                    block
                    variant="secondary"
                    onClick={() => go('support', {}, { order: id })}
                  >
                    پشتیبانی سفارش
                  </Button>
                </div>
              </div>
              <aside className={s.side} aria-label="جزئیات سفارش">
                <h2 className={s.h}>اطلاعات سفارش</h2>
                <InfoList
                  rows={[
                    { label: 'کد سفارش', value: toFaDigits(o.number ?? '') || '—' },
                    { label: 'رستوران', value: o.restaurant?.name ?? '—' },
                    { label: 'روش تحویل', value: orderMethodTitle(o) },
                    ...(pickup ? [] : [{ label: 'آدرس تحویل', value: o.address?.fullText ?? '—' }]),
                    { label: 'روش پرداخت', value: payText(o.payMethod, o.paymentStatus, o.fulfillmentType) },
                    ...(o.note ? [{ label: 'یادداشت', value: o.note }] : []),
                  ]}
                />
                <h2 className={s.h}>غذاهای سفارش</h2>
                <InfoList
                  rows={lines.map((l) => ({
                    label: `${toFaDigits(l.qty ?? 1)}× ${l.title ?? ''}`,
                    value: formatMoney(l.total ?? (l.unitPrice ?? 0) * (l.qty ?? 1)),
                  }))}
                />
                <h2 className={s.h}>هزینه‌ها</h2>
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
              </aside>
              {overlay?.kind === 'dlg' && overlay.value === 'reorder' ? (
                <SiteConfirm
                  title="سبد خرید قبلی خالی شود؟"
                  text={`سبد شما مربوط به «${useCart.getState().restaurant?.name ?? ''}» است. با سفارش مجدد از «${restaurant.name}»، سبد قبلی خالی می‌شود.`}
                  confirmLabel="خالی کردن سبد و ادامه"
                  onConfirm={() => void runReorder(true)}
                  onCancel={closeOverlay}
                />
              ) : null}
            </div>
          );
        }}
      </AsyncView>
    </PageContainer>
  );
}
