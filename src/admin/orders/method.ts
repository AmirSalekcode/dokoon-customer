import { pathOf } from '../router/router';
import type { components } from '../api/schema';
import { BRAND } from '@/brand';

type Order = Pick<components['schemas']['LiveOrder'], 'fulfillmentType' | 'deliveryProvider'>;

/** «روش تحویل» of an order (D-203/D-207): read from the order itself, never from the restaurant's current setting. */
export type DeliveryMethod = 'LOGHMECHI' | 'RESTAURANT' | 'PICKUP';
export const DELIVERY_METHODS: readonly DeliveryMethod[] = ['LOGHMECHI', 'RESTAURANT', 'PICKUP'];

export function deliveryMethod(o: Order): DeliveryMethod {
  if (o.fulfillmentType === 'PICKUP') return 'PICKUP';
  return o.deliveryProvider ?? 'LOGHMECHI';
}

export const METHOD_LABEL: Record<DeliveryMethod, string> = {
  LOGHMECHI: `پیک ${BRAND.name}`,
  RESTAURANT: 'پیک رستوران',
  PICKUP: 'حضوری',
};

/** Where an order's detail opens (KAN-219). */
export const orderHref = (id: string) => pathOf('order', { id });
