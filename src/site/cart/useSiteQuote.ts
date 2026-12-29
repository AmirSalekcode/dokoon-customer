import { useEffect, useState } from 'react';
import type { FulfillmentType, OrderDraft, Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import { PRICE_CHANGED_TEXT, effectiveFulfillment, repricedLines, toDraft } from '@/features/checkoutModel';
import { toast } from '@/ui/toast';
import { siteApi } from '../auth/session';

interface Settled {
  key: string;
  quote: Quote | null;
  error: unknown;
}

/**
 * The customer app's `useQuote` on the site's cookie-session client: POST /checkout/quote of the shared
 * cart, again whenever the cart, promo, address or delivery method changes; the last quote stays while the next loads.
 * `enabled` is false while it is not known yet whether the visitor is signed in; a guest is quoted without an address.
 */
export function useSiteQuote({
  addressId = '',
  enabled = true,
  fulfillmentType,
}: { addressId?: string; enabled?: boolean; fulfillmentType?: FulfillmentType } = {}) {
  const cart = useCart();
  const [settled, setSettled] = useState<Settled | null>(null);
  // A restaurant without a courier answers DELIVERY_UNAVAILABLE: ask again (and show) pickup (D-222 ②).
  // Only a successful quote changes this, so a failing request cannot flip the method back and forth.
  const [pickupOnly, setPickupOnly] = useState(false);
  const type = fulfillmentType && (pickupOnly && fulfillmentType === 'DELIVERY' ? 'PICKUP' : fulfillmentType);
  const draft = toDraft(cart, { addressId, fulfillmentType: type });
  const key = enabled && cart.lines.length ? JSON.stringify(draft) : '';
  const [tick, setTick] = useState(0);
  const fullKey = `${key}#${tick}`;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    siteApi()
      .POST('/checkout/quote', { body: JSON.parse(key) as OrderDraft })
      .then(({ data, error }) => {
        if (!alive) return;
        if (data) setPickupOnly(effectiveFulfillment('DELIVERY', data) === 'PICKUP');
        setSettled(
          error !== undefined
            ? { key: fullKey, quote: null, error }
            : { key: fullKey, quote: data ?? null, error: null },
        );
      })
      .catch((error: unknown) => alive && setSettled({ key: fullKey, quote: null, error }));
    return () => {
      alive = false;
    };
  }, [key, fullKey]);

  // The server price won (D-66, D-131): take it and say so, as the app does.
  useEffect(() => {
    const changes = repricedLines(useCart.getState().lines, settled?.quote);
    if (!changes.length) return;
    useCart.getState().reprice(changes);
    toast(PRICE_CHANGED_TEXT, 'error');
  }, [settled]);

  const loading = !!key && settled?.key !== fullKey;
  return {
    quote: key ? (settled?.quote ?? null) : null,
    error: !loading && key && settled?.error ? settled.error : null,
    loading,
    retry: () => setTick((t) => t + 1),
    /** The method actually quoted (the choice, or pickup when the restaurant has no courier). */
    fulfillmentType: type ?? 'DELIVERY',
  };
}
