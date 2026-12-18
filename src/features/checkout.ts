import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { api } from '@/api/client';
import type { FulfillmentType, OrderDraft, Quote } from '@/api/types';
import { useCart } from '@/cart/cart';
import {
  PRICE_CHANGED_TEXT,
  effectiveFulfillment,
  repricedLines,
  toDraft,
  type PayMethod,
} from './checkoutModel';
import { toast } from '@/ui/toast';

export * from './checkoutModel';

interface Settled {
  key: string;
  quote: Quote | null;
  error: unknown;
}

/**
 * Server-side price check (POST /checkout/quote) of the shared cart. Re-quotes whenever the cart,
 * promo, address or delivery method changes (D-207: switching method re-quotes at once); keeps showing the
 * last quote while the next one loads (no flicker). Without a method the draft is the legacy delivery one.
 */
export function useQuote(addressId = '', fulfillmentType?: FulfillmentType) {
  const cart = useCart();
  const [settled, setSettled] = useState<Settled | null>(null);
  // A restaurant without a courier answers DELIVERY_UNAVAILABLE: ask again (and show) pickup (D-222 ②).
  // Only a successful quote changes this, so a failing request cannot flip the method back and forth.
  const [pickupOnly, setPickupOnly] = useState(false);
  const type = fulfillmentType && (pickupOnly && fulfillmentType === 'DELIVERY' ? 'PICKUP' : fulfillmentType);
  const draft = toDraft(cart, { addressId, fulfillmentType: type });
  const key = cart.lines.length ? JSON.stringify(draft) : '';
  const [tick, setTick] = useState(0);
  const fullKey = `${key}#${tick}`;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    api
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

  // A food discount that ended (or any server price change) while the food sat in the cart: take the
  // server price and say so with the same message as a 409 on POST /orders (D-66, D-131).
  useEffect(() => {
    const changes = repricedLines(useCart.getState().lines, settled?.quote);
    if (!changes.length) return;
    useCart.getState().reprice(changes);
    toast(PRICE_CHANGED_TEXT, 'error');
  }, [settled]);

  const loading = !!key && settled?.key !== fullKey;
  const lastGood = settled?.quote ?? null;
  return {
    quote: lastGood,
    error: !loading && settled?.error ? settled.error : null,
    loading,
    retry: () => setTick((t) => t + 1),
    /** The method actually quoted (the choice, or pickup when the restaurant has no courier). */
    fulfillmentType: type ?? 'DELIVERY',
  };
}

/** Chosen payment method; kept across checkout ↔ gateway ↔ payfail («انتخاب پرداخت نقدی»). */
export const usePayMethod = create<{ method: PayMethod; set: (m: PayMethod) => void }>((set) => ({
  method: 'online',
  set: (method) => set({ method }),
}));
