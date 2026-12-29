import type { components } from '../api/schema';
import { deliveryMethod } from './method';

export type LiveOrder = components['schemas']['LiveOrder'];
export type OrderLimits = components['schemas']['OrderLimits'];

/** Cause codes double as the `live` filter values of the screen (and of dashboard alerts). */
export type StuckCause = 'gw' | 'rest' | 'cour' | 'rdel' | 'cust';
export type StuckOwner = 'GATEWAY' | 'RESTAURANT' | 'OPS' | 'CUSTOMER';
export type SuggestedAction = 'CHECK_PAYMENT' | 'CALL_RESTAURANT' | 'ASSIGN_COURIER' | 'CALL_CUSTOMER';

export interface Stuck {
  cause: StuckCause;
  owner: StuckOwner;
  elapsedMin: number;
  limitMin: number;
  attempts: number;
  action: SuggestedAction;
  /** «پیک پیدا نشد» comes from the server's dispatch state (end of the last wave, D-245), not from courierMin. */
  byDispatch?: boolean;
}

export const CAUSE_LABEL: Record<StuckCause, string> = {
  gw: 'نتیجه‌ی پرداخت از درگاه مشخص نیست',
  rest: 'رستوران پاسخ نداده',
  cour: 'پیک پیدا نشد',
  rdel: 'رستوران هنوز سفارش را نفرستاده',
  cust: 'مشتری در دسترس نیست',
};
export const OWNER_LABEL: Record<StuckOwner, string> = {
  GATEWAY: 'درگاه / سیستم',
  RESTAURANT: 'رستوران',
  OPS: 'عملیات (ما)',
  CUSTOMER: 'مشتری',
};
export const ACTION_LABEL: Record<SuggestedAction, string> = {
  CHECK_PAYMENT: 'بررسی پرداخت',
  CALL_RESTAURANT: 'تماس با رستوران',
  ASSIGN_COURIER: 'تعیین پیک',
  CALL_CUSTOMER: 'تماس با مشتری',
};

export const elapsedMinutes = (o: Pick<LiveOrder, 'stageSince'>, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(o.stageSince)) / 60_000));

/**
 * Is this order stuck, and why (KAN-217)? Pure: the limits come from the server's settings, `now` is the
 * server-corrected clock. Stuck = elapsed minutes in the current stage strictly above the owner's limit.
 * Delivery method rules (D-203): only LOGHMECHI orders can be «پیک پیدا نشد» (action «تعیین پیک»); for RESTAURANT
 * the delivery step belongs to the restaurant («تماس با رستوران»); PICKUP has no courier step and waits for the customer.
 */
export function stuckState(order: LiveOrder, limits: OrderLimits, now: number): Stuck | null {
  const method = deliveryMethod(order);
  // D-245: for a Dokoon courier order the end of the last wave replaces the courierMin limit.
  if (method === 'LOGHMECHI' && !order.courierAssigned && order.dispatch?.state === 'NOT_FOUND')
    return {
      cause: 'cour',
      owner: 'OPS',
      elapsedMin: elapsedMinutes(order, now),
      limitMin: 0,
      attempts: order.attempts,
      action: 'ASSIGN_COURIER',
      byDispatch: true,
    };
  const make = (
    cause: StuckCause,
    owner: StuckOwner,
    limitMin: number,
    action: SuggestedAction,
  ): Stuck | null => {
    const elapsedMin = elapsedMinutes(order, now);
    return elapsedMin > limitMin
      ? { cause, owner, elapsedMin, limitMin, attempts: order.attempts, action }
      : null;
  };
  switch (order.status) {
    case 'AWAIT_PAY':
      return order.paymentState === 'UNKNOWN'
        ? make('gw', 'GATEWAY', limits.paymentUnknownMin, 'CHECK_PAYMENT')
        : null;
    case 'NEW':
      return make('rest', 'RESTAURANT', limits.restaurantMin, 'CALL_RESTAURANT');
    case 'READY':
      if (method === 'PICKUP') return make('cust', 'CUSTOMER', limits.customerMin, 'CALL_CUSTOMER');
      if (method === 'RESTAURANT') return make('rdel', 'RESTAURANT', limits.courierMin, 'CALL_RESTAURANT');
      if (order.courierAssigned) return null;
      // The server's dispatch decides (SEARCHING/FOUND are not stuck); no dispatch = the old courierMin rule.
      return order.dispatch ? null : make('cour', 'OPS', limits.courierMin, 'ASSIGN_COURIER');
    case 'ON_WAY':
      return method !== 'PICKUP' && order.customerUnreachable
        ? make('cust', 'CUSTOMER', limits.customerMin, 'CALL_CUSTOMER')
        : null;
    default:
      return null;
  }
}

const STATUS_LABEL: Record<LiveOrder['status'], string> = {
  AWAIT_PAY: 'در انتظار پرداخت',
  NEW: 'جدید، منتظر رستوران',
  PREPARING: 'در حال آماده‌سازی',
  READY: 'آماده',
  ON_WAY: 'در مسیر',
};
/** Step name per method: pickup has no courier step and no «در مسیر»; READY means different things. */
export function statusLabel(o: LiveOrder): string {
  const method = deliveryMethod(o);
  if (method === 'LOGHMECHI' && !o.courierAssigned && o.dispatch?.state === 'SEARCHING')
    return o.status === 'READY'
      ? 'آماده، در حال جست‌وجوی پیک'
      : `${STATUS_LABEL[o.status]}، در حال جست‌وجوی پیک`;
  if (o.status === 'READY')
    return method === 'PICKUP'
      ? 'آماده‌ی تحویل به مشتری'
      : method === 'RESTAURANT'
        ? 'آماده‌ی ارسال با پیک رستوران'
        : o.courierAssigned
          ? 'آماده، پیک تعیین شد'
          : 'آماده، منتظر پیک';
  return STATUS_LABEL[o.status];
}

/** Stuck first (most overdue on top), then the newest stage change. */
export function sortLive(items: readonly LiveOrder[], limits: OrderLimits, now: number): LiveOrder[] {
  const key = (o: LiveOrder) => {
    const s = stuckState(o, limits, now);
    return s ? s.elapsedMin - s.limitMin : -1;
  };
  return [...items].sort((a, b) => key(b) - key(a) || Date.parse(b.stageSince) - Date.parse(a.stageSince));
}
