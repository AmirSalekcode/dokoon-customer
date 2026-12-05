import type { Order } from '@/api/types';

export type PaymentOutcome = 'paid' | 'failed' | 'pending' | 'cash';

/** What the server's order says about its payment (never the gateway's query string). */
export function paymentOutcome(o: Pick<Order, 'payMethod' | 'status' | 'paymentStatus'>): PaymentOutcome {
  if (o.payMethod === 'cash') return 'cash';
  if (o.paymentStatus === 'paid') return 'paid';
  if (o.paymentStatus === 'failed' || o.status === 'PAYMENT_FAILED' || o.status === 'EXPIRED')
    return 'failed';
  return 'pending';
}
