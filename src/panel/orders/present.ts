import { formatMoney, toFaDigits } from '@/lib/format';
import type { Order, OrderAction, OrderStatus } from '../api/types';
import { BRAND } from '@/brand';

/**
 * Pure mapping of contract orders to what the order screens show (labels, tones, texts, the main action).
 * Every Persian string of the orders UI lives here so tiles, the detail and the alert agree.
 */
export type OrderTone = 'new' | 'prep' | 'ready' | 'way' | 'done' | 'bad';
export type ActionKind = 'accept' | 'ready' | 'ship' | 'handover' | 'deliver';
export interface PrimaryAction {
  kind: ActionKind;
  label: string;
  /** Button colour: new = orange, ok = status-ready, dark = status-way. */
  tone: 'new' | 'ok' | 'dark';
}

/** The server sends the courier's stage as a code. */
const COURIER_STAGE: Record<string, string> = {
  toRest: 'در راه رستوران',
  pickup: 'در رستوران',
  toCust: 'در مسیر مشتری',
  handover: 'نزد مشتری',
  done: 'تحویل داد',
};
export function courierStatus(o: Order): string {
  const text = o.courier?.statusText ?? '';
  return toFaDigits(COURIER_STAGE[text] ?? text);
}

/** How an order is delivered, from the order's own snapshot (D-207), never from today's settings. */
export type Method = 'RESTAURANT' | 'LOGHMECHI' | 'PICKUP';
export const METHOD_LABEL: Record<Method, string> = {
  RESTAURANT: 'پیک رستوران',
  LOGHMECHI: `پیک ${BRAND.name}`,
  PICKUP: 'مراجعهٔ حضوری',
};
export const methodOf = (o: Order): Method =>
  o.fulfillmentType === 'PICKUP'
    ? 'PICKUP'
    : o.deliveryProvider === 'RESTAURANT'
      ? 'RESTAURANT'
      : 'LOGHMECHI';
export const methodLabel = (o: Order) => METHOD_LABEL[methodOf(o)];

const STATUS: Record<OrderStatus, [string, OrderTone]> = {
  new: ['جدید', 'new'],
  prep: ['در حال آماده‌سازی', 'prep'],
  ready: ['آماده تحویل به پیک', 'ready'],
  way: ['در مسیر مشتری', 'way'],
  done: ['تحویل شد', 'done'],
  rejected: ['رد شد', 'bad'],
  cancelled: ['لغو شد', 'bad'],
  expired: ['بی‌پاسخ لغو شد', 'bad'],
};

export function statusLabel(o: Order) {
  const st = o.status ?? 'new';
  if (methodOf(o) === 'PICKUP') {
    if (st === 'ready') return 'آمادهٔ تحویل';
    if (st === 'done') return 'تحویل مشتری شد';
  }
  return STATUS[st][0];
}
export const statusTone = (o: Order): OrderTone => STATUS[o.status ?? 'new'][1];

/** Main-button order when the server allows several at once. */
const MAIN: ActionKind[] = ['accept', 'ready', 'ship', 'handover', 'deliver'];

/**
 * What may be done with an order now. The server's `allowedActions` decide (D-208); a server that sends
 * none gets the backend's own state machine applied here (D-256), and still refuses a wrong step with 409.
 */
export function actionsOf(o: Order): OrderAction[] {
  if (o.allowedActions) return o.allowedActions;
  const m = methodOf(o);
  switch (o.status) {
    case 'new':
      return ['accept', 'reject'];
    case 'prep':
      return ['ready', 'extend', 'reject'];
    case 'ready':
      // A Dokoon delivery is handed over only after a courier accepted it (COURIER_NOT_ASSIGNED).
      return m === 'LOGHMECHI' && !o.courier ? [] : ['handover'];
    case 'way':
      return m === 'RESTAURANT' ? ['deliver'] : [];
    default:
      return [];
  }
}

/** The one action of the current step: the first of `actionsOf`; none = no button. */
export function primaryAction(o: Order): PrimaryAction | null {
  const allowed = actionsOf(o);
  const kind = MAIN.find((k) => allowed.includes(k));
  if (!kind) return null;
  const m = methodOf(o);
  switch (kind) {
    case 'accept':
      return { kind, label: 'پذیرش سفارش', tone: 'new' };
    case 'ready':
      return { kind, label: m === 'PICKUP' ? 'آمادهٔ تحویل' : 'سفارش آماده است', tone: 'ok' };
    case 'ship':
    case 'handover':
      return m === 'PICKUP'
        ? { kind, label: 'تحویل مشتری شد', tone: 'ok' }
        : { kind, label: 'تحویل به پیک شد', tone: 'dark' };
    case 'deliver':
      return { kind, label: m === 'PICKUP' ? 'تحویل مشتری شد' : 'تحویل داده شد', tone: 'ok' };
  }
}

/** Reject (new) / cancel (prep) is the secondary action of those two steps, when the server allows it. */
export const canReject = (o: Order) => actionsOf(o).includes('reject');

/**
 * The customer phone as the server sent it: full (with a `tel:` link) only when `recipient.phoneFull`
 * (own courier, accepted → delivered/cancelled, D-211); otherwise the masked number. Never unmasked here.
 */
export function phoneView(o: Order): { text: string; full: boolean; tel?: string } | null {
  const r = o.recipient;
  if (r?.phone && r.phoneFull) return { text: toFaDigits(r.phone), full: true, tel: `tel:${r.phone}` };
  const masked = r?.phone || o.customerPhoneMasked;
  return masked ? { text: toFaDigits(masked), full: false } : null;
}

export const itemsText = (o: Order) =>
  (o.items ?? []).map((i) => `${toFaDigits(i.qty ?? 1)}× ${i.name ?? ''}`).join('، ');

export const payLabel = (o: Order) => (o.payment === 'cash' ? 'نقدی هنگام تحویل' : 'پرداخت آنلاین');
/** Cash: who collects it follows the method (D-208). */
export function payText(o: Order) {
  if (o.payment !== 'cash') return 'پرداخت آنلاین انجام شده است';
  const m = methodOf(o);
  return m === 'PICKUP'
    ? 'نقدی؛ پرداخت در رستوران'
    : m === 'RESTAURANT'
      ? 'نقدی هنگام تحویل؛ پیک رستوران از مشتری می‌گیرد'
      : 'نقدی هنگام تحویل؛ پیک از مشتری می‌گیرد';
}

export const totalText = (o: Order) => formatMoney(o.foodsTotal ?? 0);
export const orderNo = (o: Order) => `#${toFaDigits(o.no ?? '')}`;

const timeFmt = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false });
const dateFmt = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' });
const MIN = 60_000;

/** «همین الان» / «۵ دقیقه پیش» within the hour, then the clock time; another day adds the date. */
export function agoText(iso: string | undefined, now: number): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const m = Math.floor((now - t) / MIN);
  if (m < 1) return 'همین الان';
  if (m < 60) return `${toFaDigits(m)} دقیقه پیش`;
  const d = new Date(t);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay ? `ساعت ${timeFmt.format(d)}` : `${dateFmt.format(d)}، ${timeFmt.format(d)}`;
}

/** Seconds left to answer a new order (0 when the deadline passed or is unknown). */
export function secondsLeft(o: Order, now: number): number {
  if (o.status !== 'new' || !o.acceptDeadline) return 0;
  return Math.max(0, Math.ceil((Date.parse(o.acceptDeadline) - now) / 1000));
}

/** «۲:۰۵» */
export const clockText = (sec: number) =>
  toFaDigits(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);

/** Small line under the items: answer deadline (new), prep time (prep), reason (rejected/cancelled). */
export function extraText(o: Order, now: number): string {
  switch (o.status) {
    case 'new': {
      const s = secondsLeft(o, now);
      return s > 0 ? `مهلت پاسخ: ${clockText(s)}` : '';
    }
    case 'prep':
      return o.prepMinutes ? `زمان آماده‌سازی: ${toFaDigits(o.prepMinutes)} دقیقه` : '';
    case 'ready':
    case 'way':
      return methodOf(o) === 'LOGHMECHI' && o.courier?.name
        ? toFaDigits(`پیک: ${o.courier.name}${courierStatus(o) ? ` · ${courierStatus(o)}` : ''}`)
        : '';
    case 'rejected':
    case 'cancelled':
      return o.rejectReason ? `دلیل: ${o.rejectReason}` : '';
    case 'expired':
      return 'در مهلت پاسخ داده نشد';
    default:
      return '';
  }
}

const placed = (o: Order) => Date.parse(o.placedAt ?? '') || 0;
const STEP: Partial<Record<OrderStatus, number>> = { new: 0, prep: 1, ready: 2, way: 3 };

/**
 * Live tabs: earliest step first (ready before way), then oldest first, so the order closest to its
 * deadline or to the courier is on top.
 */
export function sortLive(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => (STEP[a.status!] ?? 9) - (STEP[b.status!] ?? 9) || placed(a) - placed(b));
}

/** OrderTile view props of an order. */
export function tileView(o: Order, now: number) {
  return {
    no: orderNo(o),
    methodLabel: methodLabel(o),
    name: o.customerName ?? '',
    itemsText: itemsText(o),
    total: totalText(o),
    statusLabel: statusLabel(o),
    tone: statusTone(o),
    timeText: agoText(o.placedAt, now),
    pay: o.payment === 'cash' ? ('cash' as const) : ('online' as const),
    payLabel: payLabel(o),
    extraText: extraText(o, now),
  };
}
