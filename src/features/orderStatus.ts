import type { Order } from '@/api/types';
import type { StepVM } from '@/components/library/StepBar';
import { fulfillmentTitle } from './checkoutModel';

/**
 * Pure order-status helpers shared by the customer app and the public site (KAN-155): live status is
 * polled from GET /orders/{id} every 15s (SSE `/orders/{id}/events` comes later); polling stops once the
 * order is final. The steps come from the server's per-method `stages` (D-208, KAN-264).
 */
export const POLL_MS = 15_000;
/** `CANCELLED`: the server's status after the no-courier «لغو سفارش» choice. */
const FINAL = new Set([
  'DELIVERED',
  'CANCELED_BY_CUSTOMER',
  'CANCELLED',
  'REJECTED',
  'EXPIRED',
  'PAYMENT_FAILED',
]);
export const isFinal = (o: Order | null | undefined) => !!o && FINAL.has(o.status ?? '');

/** Old 5-step labels: only for a server that does not send `stages` yet. */
export const STEP_LABELS = ['ثبت شد', 'تأیید رستوران', 'در حال آماده‌سازی', 'در راه', 'تحویل شد'];

/** Statuses that show the step bar. */
export const ACTIVE_STATUSES = new Set([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'ON_THE_WAY',
  'DELIVERED',
]);

/**
 * Cancelling after the restaurant accepted (D-267): the customer cannot cancel alone any more, only through
 * support, and only while the food is not ready. The no-courier card has its own cancel choice.
 */
export const canAskSupportToCancel = (o: Pick<Order, 'status' | 'canCancel' | 'dispatch'>): boolean =>
  !o.canCancel && (o.status === 'ACCEPTED' || o.status === 'PREPARING') && o.dispatch?.state !== 'NOT_FOUND';
export const SUPPORT_CANCEL = {
  label: 'درخواست لغو از پشتیبانی',
  hint: 'رستوران سفارش را پذیرفته است. برای لغو به پشتیبانی تیکت بزنید؛ فقط اگر آماده‌سازی غذا شروع نشده باشد، سفارش لغو می‌شود.',
};

/** Which of the three delivery methods the order was placed with (snapshot on the order, D-207/D-208). */
export type OrderMethod = 'LOGHMECHI' | 'RESTAURANT' | 'PICKUP';
export function orderMethod(o: Pick<Order, 'fulfillmentType' | 'deliveryProvider'>): OrderMethod {
  if (o.fulfillmentType === 'PICKUP') return 'PICKUP';
  return o.deliveryProvider === 'RESTAURANT' ? 'RESTAURANT' : 'LOGHMECHI';
}

/** «ارسال با پیک دکون» / «ارسال با پیک رستوران» / «مراجعهٔ حضوری» for an order (older orders count as delivery). */
export const orderMethodTitle = (o: Pick<Order, 'fulfillmentType' | 'deliveryProvider'>) =>
  fulfillmentTitle(o.fulfillmentType ?? 'DELIVERY', o.deliveryProvider);

/** The pickup order is ready: shown as the status (and sent as the notification, target screen=order). */
export const PICKUP_READY_TEXT = 'سفارش شما آمادهٔ تحویل است';

/**
 * The step bar's steps: exactly the server's per-method `stages`. Only an older server without `stages`
 * falls back to the old 5-step index.
 */
export function stageSteps(o: Pick<Order, 'stages' | 'step'>): StepVM[] {
  if (o.stages?.length)
    return o.stages.map((st) => ({
      label: st.label,
      state: st.state === 'done' ? 'done' : st.state === 'current' ? 'cur' : 'todo',
    }));
  const step = o.step ?? 0;
  return STEP_LABELS.map((label, i) => ({
    label,
    state: i < step || step === 4 ? 'done' : i === step ? 'cur' : 'todo',
  }));
}

/** The order is on its last stage, so no ETA is shown any more. */
export function isLastStage(o: Pick<Order, 'stages' | 'step' | 'status'>): boolean {
  if (o.stages?.length) return o.stages.at(-1)?.state === 'done';
  return (o.step ?? 0) >= 4 || o.status === 'DELIVERED';
}

export function statusText(o: Order): string {
  switch (o.status as string) {
    case 'CANCELED_BY_CUSTOMER':
    case 'CANCELLED':
      return 'سفارش لغو شد';
    case 'REJECTED':
      return 'رستوران سفارش را نپذیرفت';
    case 'EXPIRED':
    case 'PAYMENT_FAILED':
      return 'مهلت پرداخت سفارش تمام شد';
    case 'PENDING_PAYMENT':
      return 'در انتظار پرداخت';
    default: {
      if (o.status === 'READY' && o.fulfillmentType === 'PICKUP') return PICKUP_READY_TEXT;
      if (o.stages?.length) {
        const cur =
          o.stages.find((st) => st.state === 'current') ??
          o.stages.filter((st) => st.state === 'done').at(-1);
        if (cur) return cur.key === 'PLACED' ? 'سفارش ثبت شد' : cur.label;
      }
      const step = o.step ?? 0;
      return step === 0 ? 'سفارش ثبت شد' : (STEP_LABELS[step] ?? '');
    }
  }
}

/** How the order is paid, as the track screen shows it (cash goes to the courier, or to the restaurant on pickup). */
export function payText(method?: string, status?: string, fulfillmentType?: string) {
  if (method === 'cash') {
    if (status === 'cash_collected') return 'نقدی (پرداخت شد)';
    return fulfillmentType === 'PICKUP' ? 'نقدی در رستوران' : 'نقدی هنگام تحویل';
  }
  if (status === 'refunded') return 'آنلاین (بازگشت وجه)';
  return status === 'paid' ? 'آنلاین (پرداخت شده)' : 'آنلاین';
}

/**
 * Who the customer can call on this order (§1.5). Dokoon's courier: name and number once on the way. Own
 * courier and pickup: never courier info, only the restaurant («تماس با رستوران»); for pickup the number
 * the server put on `pickup` wins over the restaurant card's.
 */
export function orderContacts(
  o: Pick<Order, 'fulfillmentType' | 'deliveryProvider' | 'courier' | 'pickup' | 'status' | 'step'>,
  restaurantPhone?: string | null,
): { restaurantPhone: string | null; courier: { name: string; phone: string } | null } {
  const method = orderMethod(o);
  const phone = (method === 'PICKUP' ? o.pickup?.restaurantPhone : null) || restaurantPhone || null;
  const onTheWay = (o.step ?? 0) >= 3 || o.status === 'ON_THE_WAY' || o.status === 'DELIVERED';
  const courier =
    method === 'LOGHMECHI' && o.courier?.phone && onTheWay
      ? { name: o.courier.name ?? '', phone: o.courier.phone }
      : null;
  return { restaurantPhone: phone, courier };
}

/** The ETA line: delivery estimate, or how long the restaurant needs to prepare a pickup order. */
export function etaLine(
  o: Pick<Order, 'fulfillmentType'>,
  fa: (n: number) => string,
  min: number,
  max: number,
) {
  return o.fulfillmentType === 'PICKUP'
    ? `زمان تقریبی آماده شدن: ${fa(min)} تا ${fa(max)} دقیقه`
    : `زمان تقریبی تحویل: ${fa(min)} تا ${fa(max)} دقیقه`;
}

/** Contract gap (docs/contract-notes.md #2): Order.lines items are untyped. */
export interface OrderLineVM {
  foodId?: string;
  title?: string;
  qty?: number;
  unitPrice?: number;
  total?: number;
}
