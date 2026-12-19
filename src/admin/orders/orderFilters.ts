import type { components } from '../api/schema';
import { checkRange } from '../pickers/DateRangePicker';
import type { ListQueryConfig } from '../table/listQuery';
import { DELIVERY_METHODS, type DeliveryMethod } from './method';

export type OrderStatus = components['schemas']['OrderStatus'];
export const ORDER_STATUSES: readonly OrderStatus[] = [
  'AWAIT_PAY',
  'NEW',
  'PREPARING',
  'READY',
  'ON_WAY',
  'DELIVERED',
  'CANCELLED',
  'REFUSED',
];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  AWAIT_PAY: 'در انتظار پرداخت',
  NEW: 'جدید',
  PREPARING: 'در حال آماده‌سازی',
  READY: 'آماده',
  ON_WAY: 'در مسیر',
  DELIVERED: 'تحویل‌شده',
  CANCELLED: 'لغوشده',
  REFUSED: 'ردشده',
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** URL state of the all-orders list (KAN-218): every filter lives in the URL. */
export const ORDERS_QUERY: ListQueryConfig = {
  filters: {
    status: ORDER_STATUSES,
    method: DELIVERY_METHODS,
    restaurant: /^[\w-]{1,64}$/,
    from: DAY,
    to: DAY,
  },
};

/** «روش تحویل» → the contract's two filters (D-207). */
export function methodParams(m: DeliveryMethod): { fulfillmentType: string; deliveryProvider?: string } {
  return m === 'PICKUP'
    ? { fulfillmentType: 'PICKUP' }
    : { fulfillmentType: 'DELIVERY', deliveryProvider: m };
}

/**
 * The server's filter names for the list's URL filters. Used for BOTH the list call and the Excel export, so
 * the file always has the rows on screen. A half or reversed date range from a hand-edited URL is dropped.
 */
export function serverFilters(f: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  if (f.status) out.status = f.status;
  if (f.method) Object.assign(out, methodParams(f.method as DeliveryMethod));
  if (f.restaurant) out.restaurantId = f.restaurant;
  if (f.from && f.to && !checkRange({ from: f.from, to: f.to }))
    Object.assign(out, { from: f.from, to: f.to });
  return out;
}
