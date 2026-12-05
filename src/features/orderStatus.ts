import type { Order } from '@/api/types';

/**
 * Pure order-status helpers shared by the customer app and the public site (KAN-155): live status is
 * polled from GET /orders/{id} every 15s (SSE `/orders/{id}/events` comes later); polling stops once the
 * order is final.
 */
export const POLL_MS = 15_000;
const FINAL = new Set(['DELIVERED', 'CANCELED_BY_CUSTOMER', 'REJECTED', 'EXPIRED', 'PAYMENT_FAILED']);
export const isFinal = (o: Order | null | undefined) => !!o && FINAL.has(o.status ?? '');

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

export function statusText(o: Order): string {
  switch (o.status) {
    case 'CANCELED_BY_CUSTOMER':
      return 'سفارش لغو شد';
    case 'REJECTED':
      return 'رستوران سفارش را نپذیرفت';
    case 'EXPIRED':
    case 'PAYMENT_FAILED':
      return 'مهلت پرداخت سفارش تمام شد';
    case 'PENDING_PAYMENT':
      return 'در انتظار پرداخت';
    default: {
      const step = o.step ?? 0;
      return step === 0 ? 'سفارش ثبت شد' : (STEP_LABELS[step] ?? '');
    }
  }
}

/** How the order is paid, as the track screen shows it. */
export function payText(method?: string, status?: string) {
  if (method === 'cash') return status === 'cash_collected' ? 'نقدی (پرداخت شد)' : 'نقدی هنگام تحویل';
  if (status === 'refunded') return 'آنلاین (بازگشت وجه)';
  return status === 'paid' ? 'آنلاین (پرداخت شده)' : 'آنلاین';
}

/** Contract gap (docs/contract-notes.md #2): Order.lines items are untyped. */
export interface OrderLineVM {
  foodId?: string;
  title?: string;
  qty?: number;
  unitPrice?: number;
  total?: number;
}
