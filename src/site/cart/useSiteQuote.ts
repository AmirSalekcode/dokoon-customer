import { useEffect, useRef, useState } from 'react';
import type { FulfillmentType, OrderDraft, Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import {
  PRICE_CHANGED_TEXT,
  effectiveFulfillment,
  quoteNeed,
  repricedLines,
  toDraft,
  withRecipient,
} from '@/features/checkoutModel';
import { toast } from '@/ui/toast';
import { siteApi, useSiteSession } from '../auth/session';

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
  recipient,
}: {
  addressId?: string;
  enabled?: boolean;
  fulfillmentType?: FulfillmentType;
  recipient?: OrderDraft['recipient'] | null;
} = {}) {
  const cart = useCart();
  const signedIn = useSiteSession((st) => st.customer === 'in');
  const [settled, setSettled] = useState<Settled | null>(null);
  // A restaurant without a courier answers DELIVERY_UNAVAILABLE: ask again (and show) pickup (D-222 ②).
  // Only a successful quote changes this, so a failing request cannot flip the method back and forth.
  const [pickupOnly, setPickupOnly] = useState(false);
  const type = fulfillmentType && (pickupOnly && fulfillmentType === 'DELIVERY' ? 'PICKUP' : fulfillmentType);
  const need = quoteNeed({ signedIn, type, addressId, recipient });
  const draft = toDraft(cart, { addressId, fulfillmentType: type });
  const key = enabled && cart.lines.length && !need ? JSON.stringify(draft) : '';
  const [tick, setTick] = useState(0);
  const fullKey = `${key}#${tick}`;

  // The pickup recipient is sent but does not change the price, so typing a name does not ask again.
  const contact = useRef(recipient);
  useEffect(() => {
    contact.current = recipient;
  });

  useEffect(() => {
    if (!key) return;
    let alive = true;
    siteApi()
      .POST('/checkout/quote', { body: withRecipient(JSON.parse(key) as OrderDraft, contact.current) })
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
    /** What is missing before a price can be asked for. */
    need,
    /** The last answer, also while something is missing: it still says which methods this restaurant has. */
    last: settled?.quote ?? null,
    retry: () => setTick((t) => t + 1),
    /** The method actually quoted (the choice, or pickup when the restaurant has no courier). */
    fulfillmentType: type ?? 'DELIVERY',
  };
}
