import type { components } from '../api/schema';
import { deliveryMethod, type DeliveryMethod } from './method';
import { BRAND } from '@/brand';

export type OrderDetail = components['schemas']['OrderDetail'];
export type OrderStep = components['schemas']['OrderStep'];
type Entry = components['schemas']['OrderTimelineEntry'];
type Money = components['schemas']['OrderMoney'];

/** Steps an order of this method goes through (D-203): pickup has no courier step and no «در مسیر». */
export function stepsFor(method: DeliveryMethod): OrderStep[] {
  const head: OrderStep[] = ['CREATED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY'];
  return method === 'PICKUP' ? [...head, 'DELIVERED'] : [...head, 'ON_WAY', 'DELIVERED'];
}

export function stepLabel(step: OrderStep, method: DeliveryMethod): string {
  switch (step) {
    case 'CREATED':
      return 'ثبت سفارش';
    case 'PAID':
      return 'پرداخت';
    case 'ACCEPTED':
      return 'تأیید رستوران';
    case 'PREPARING':
      return 'آماده‌سازی';
    case 'READY':
      return method === 'PICKUP'
        ? 'آماده‌ی تحویل به مشتری'
        : method === 'LOGHMECHI'
          ? `آماده، منتظر پیک ${BRAND.name}`
          : 'آماده‌ی ارسال با پیک رستوران';
    case 'ON_WAY':
      return 'در مسیر';
    case 'DELIVERED':
      return method === 'PICKUP' ? 'تحویل حضوری' : 'تحویل به مشتری';
    case 'CANCELLED':
      return 'لغو شد';
    case 'REFUSED':
      return 'رستوران رد کرد';
  }
}

export interface TimelineRow {
  step: OrderStep;
  label: string;
  entry: Entry | null;
}

/** The method's steps with what happened in each; entries of steps the method does not have are dropped. */
export function timelineRows(
  order: Pick<OrderDetail, 'fulfillmentType' | 'deliveryProvider' | 'timeline'>,
): TimelineRow[] {
  const method = deliveryMethod(order);
  const byStep = new Map(order.timeline.map((e) => [e.step, e]));
  const rows: TimelineRow[] = stepsFor(method).map((step) => ({
    step,
    label: stepLabel(step, method),
    entry: byStep.get(step) ?? null,
  }));
  for (const end of ['CANCELLED', 'REFUSED'] as const) {
    const entry = byStep.get(end);
    if (entry) rows.push({ step: end, label: stepLabel(end, method), entry });
  }
  return rows;
}

export type Settlement = { kind: 'due' | 'owed'; amount: number } | { kind: 'even' };

/** Who owes whom, from the server's `restaurantDue` (positive: Dokoon owes the restaurant). Display only. */
export function settlement(m: Pick<Money, 'restaurantDue'>): Settlement {
  if (m.restaurantDue > 0) return { kind: 'due', amount: m.restaurantDue };
  if (m.restaurantDue < 0) return { kind: 'owed', amount: -m.restaurantDue };
  return { kind: 'even' };
}

export const SETTLEMENT_TEXT = {
  due: `${BRAND.name} به رستوران بدهکار است`,
  owed: `رستوران به ${BRAND.name} بدهکار است`,
  even: 'تسویه‌ای باقی نیست',
} as const;

export const CALL_PARTY_LABEL = { CUSTOMER: 'مشتری', RESTAURANT: 'رستوران', COURIER: 'پیک' } as const;
export const CALL_OUTCOME_LABEL = {
  ANSWERED: 'پاسخ داد',
  NO_ANSWER: 'پاسخ نداد',
  BUSY: 'مشغول بود',
  WRONG_NUMBER: 'شماره اشتباه',
  CALL_LATER: 'بعداً تماس بگیرید',
} as const;
